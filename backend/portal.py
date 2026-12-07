"""Endpoints of the commercial portal: what visitors and customers see and send.

Public (no login):
- GET  /api/portal/faq                 general entries of base_conocimiento (KB-01..KB-19)
- GET  /api/portal/campanas/{codigo}   checks a ?c= campaign code from campanas_enlaces
- POST /api/portal/solicitudes         quote or cart: one row in solicitudes per reference

Customers (roles cliente_taller and cliente_particular):
- GET  /api/portal/cuenta              their user and their row in clientes (clientes.correo = email)
- GET  /api/portal/pedidos             their web requests with the price sent, and their purchases

KB-02: when every unit is in stock, the system answers at once with the price and its
validity (an 'automatica' row in respuestas, KPI 2) and, if the contact is an email, sends
the quote by email in the background (correo.py). Otherwise the request waits in the
advisors' bandeja. The price follows precios.py: gerencia's rule, the customer's RFM segment
or the launch offer, whichever is highest, never below the 25 % minimum margin.
"""

import os
import secrets
import threading
from contextlib import closing
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from auth import CurrentUser
from chat import _LimitePorIp, _usuario_opcional
import db
from db import get_connection
import correo
from precios import calcular, hoy, reglas_activas, segmento_rfm, vigencia
from users import User

router = APIRouter(prefix="/api/portal", tags=["portal"])

# Customer role -> segment in clientes, solicitudes and reglas.
CLIENT_SEGMENT = {"cliente_taller": "Taller", "cliente_particular": "Particular"}
# Requests per IP per minute; past the limit the API answers 429.
_limite_ip = _LimitePorIp(int(os.environ.get("PORTAL_LIMITE_MINUTO", "5")))


def require_client(user: CurrentUser) -> User:
    if user.rol not in CLIENT_SEGMENT:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Solo para cuentas de cliente")
    return user


ClientUser = Annotated[User, Depends(require_client)]


def _cliente_de(conn, user: User):
    """The clientes row linked to a customer account (by email), or None."""
    return conn.execute("SELECT * FROM clientes WHERE lower(correo) = lower(?)", (user.email,)).fetchone()


# --- Public -------------------------------------------------------------------------


class Faq(BaseModel):
    id: str
    tema: str
    pregunta: str
    respuesta: str


@router.get("/faq", response_model=list[Faq], summary="Preguntas frecuentes (base de conocimiento)")
def faq():
    # Product sheets (KB-20..31) answer through the assistant; SEG-* are its safety rules.
    with closing(get_connection()) as conn:
        rows = conn.execute(
            "SELECT id, tema, pregunta, respuesta FROM base_conocimiento WHERE id LIKE 'KB-%' AND sku IS NULL ORDER BY id"
        ).fetchall()
    return [dict(r) for r in rows]


class Campana(BaseModel):
    codigo_campana: str
    nombre: str
    segmento: str | None


@router.get("/campanas/{codigo}", response_model=Campana, summary="Valida un código de campaña (?c=)")
def campana(codigo: str):
    with closing(get_connection()) as conn:
        row = conn.execute(
            "SELECT codigo_campana, nombre, segmento FROM campanas_enlaces WHERE upper(codigo_campana) = upper(?)",
            (codigo.strip(),),
        ).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Código de campaña no encontrado")
    return dict(row)


class Linea(BaseModel):
    sku: str = Field(min_length=1, max_length=20)
    cantidad: int = Field(ge=1, le=1000)


class SolicitudIn(BaseModel):
    lineas: list[Linea] = Field(min_length=1, max_length=20)
    acepta_ley1581: bool
    # Required without a customer session; with one they come from the account.
    nombre: str | None = Field(default=None, max_length=120)
    tipo_cliente: Literal["Taller", "Particular"] | None = None
    contacto: str | None = Field(default=None, max_length=120)
    vehiculo: str | None = Field(default=None, max_length=120)
    codigo_campana: str | None = Field(default=None, max_length=40)


class LineaCreada(BaseModel):
    solicitud_id: int
    sku: str
    producto: str
    cantidad: int
    estado: str
    precio_total: int | None  # automatic quote; None: an advisor answers
    vigencia_hasta: str | None


class SolicitudCreada(BaseModel):
    pedido: str
    lineas: list[LineaCreada]
    # Email with the automatic quote: 'enviando', 'pendiente' (email not configured on the
    # server), 'sin_correo' (the contact is a phone) or 'no_aplica' (nothing was quoted).
    correo: str = "no_aplica"


def _en_segundo_plano(funcion, *args) -> None:
    """The email never delays the answer to the customer (tests replace this to wait for it)."""
    threading.Thread(target=funcion, args=args, daemon=True).start()


def _audit_insert(conn, table: str, row_id, usuario_id: int | None, after: dict) -> None:
    import json

    conn.execute(
        "INSERT INTO auditoria (tabla, registro_id, accion, usuario_id, valor_nuevo) VALUES (?, ?, 'INSERT', ?, ?)",
        (table, str(row_id), usuario_id, json.dumps(after, ensure_ascii=False)),
    )


@router.post(
    "/solicitudes",
    response_model=SolicitudCreada,
    status_code=status.HTTP_201_CREATED,
    summary="Solicitud de cotización o pedido web (una fila por referencia)",
)
def crear_solicitud(datos: SolicitudIn, request: Request, user: Annotated[User | None, Depends(_usuario_opcional)]):
    if not datos.acepta_ley1581:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Debe autorizar el tratamiento de datos (Ley 1581)")
    ip = request.client.host if request.client else "desconocida"
    if not _limite_ip.permitir(ip):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Demasiadas solicitudes seguidas. Intente en un minuto.")

    # The same reference twice in one cart becomes one line.
    cantidades: dict[str, int] = {}
    for linea in datos.lineas:
        sku = linea.sku.strip().upper()
        cantidades[sku] = cantidades.get(sku, 0) + linea.cantidad

    with closing(get_connection()) as conn, conn:
        cliente = _cliente_de(conn, user) if user and user.rol in CLIENT_SEGMENT else None
        if user and user.rol in CLIENT_SEGMENT:
            nombre = cliente["nombre"] if cliente else user.nombre
            tipo = cliente["segmento"] if cliente else CLIENT_SEGMENT[user.rol]
            contacto = (datos.contacto or "").strip() or (cliente["correo"] if cliente else None) or user.email
            usuario_id = int(user.usuario_id)
        else:
            nombre, tipo, contacto = (datos.nombre or "").strip(), datos.tipo_cliente, (datos.contacto or "").strip()
            if not (nombre and tipo and contacto):
                raise HTTPException(
                    status.HTTP_422_UNPROCESSABLE_CONTENT, "Indique su nombre, si es taller o particular y un celular o correo"
                )
            usuario_id = None

        productos = {
            r["sku"]: r
            for r in conn.execute(
                f"SELECT p.sku, p.producto, p.precio_cop, i.stock_fisico, i.costo_promedio_cop "
                f"FROM productos p LEFT JOIN inventario i ON i.sku = p.sku WHERE p.sku IN ({','.join('?' * len(cantidades))})",
                list(cantidades),
            )
        }
        faltan = [s for s in cantidades if s not in productos]
        if faltan:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Referencia no encontrada: {', '.join(faltan)}")

        codigo = None
        if datos.codigo_campana:
            row = conn.execute(
                "SELECT codigo_campana FROM campanas_enlaces WHERE upper(codigo_campana) = upper(?)",
                (datos.codigo_campana.strip(),),
            ).fetchone()
            codigo = row["codigo_campana"] if row else None  # an unknown code is not attributed

        fecha = hoy()
        regla = reglas_activas(conn, fecha).get(tipo)
        rfm = segmento_rfm(conn, cliente["cliente_id"]) if cliente else None
        por_correo = correo.es_correo(contacto)
        pedido = "P-" + secrets.token_hex(3).upper()
        vehiculo = (datos.vehiculo or "").strip() or None
        creadas, respuesta_ids, cotizadas = [], [], []
        for sku, cantidad in cantidades.items():
            p = productos[sku]
            fila = {
                "cliente_nombre": nombre, "tipo_cliente": tipo, "canal": "Web", "codigo_campana": codigo, "sku": sku,
                "cantidad": cantidad, "acepta_ley1581": 1, "usuario_id": usuario_id, "contacto": contacto,
                "vehiculo": vehiculo, "pedido": pedido,
            }
            cur = conn.execute(
                f"INSERT INTO solicitudes ({', '.join(fila)}) VALUES ({', '.join('?' * len(fila))})", list(fila.values())
            )
            sid = cur.lastrowid
            _audit_insert(conn, "solicitudes", sid, usuario_id, fila)

            precio = vence = None
            if p["stock_fisico"] is not None and p["stock_fisico"] >= cantidad:
                calc = calcular(p["precio_cop"], p["costo_promedio_cop"], rfm, fecha, regla)
                precio, vence = calc.precio_unitario * cantidad, vigencia(fecha, calc.motivo)
                resp = {"solicitud_id": sid, "tipo": "automatica", "precio_calculado": precio,
                        "vigencia_hasta": vence.isoformat(), "segundos_respuesta": 0,
                        "correo_estado": "no_configurado" if por_correo else "sin_correo"}
                rcur = conn.execute(
                    "INSERT INTO respuestas (solicitud_id, tipo, precio_calculado, vigencia_hasta, segundos_respuesta, correo_estado) "
                    "VALUES (:solicitud_id, :tipo, :precio_calculado, :vigencia_hasta, :segundos_respuesta, :correo_estado)",
                    resp,
                )
                _audit_insert(conn, "respuestas", rcur.lastrowid, usuario_id, resp)
                conn.execute("UPDATE solicitudes SET estado = 'cotizada' WHERE solicitud_id = ?", (sid,))
                respuesta_ids.append(rcur.lastrowid)
                cotizadas.append({"producto": p["producto"], "sku": sku, "cantidad": cantidad,
                                  "precio_total": precio, "vigencia_hasta": vence})
            creadas.append(LineaCreada(
                solicitud_id=sid, sku=sku, producto=p["producto"], cantidad=cantidad,
                estado="cotizada" if precio is not None else "abierta",
                precio_total=precio, vigencia_hasta=vence.isoformat() if vence else None,
            ))
    estado_correo = "no_aplica"
    if cotizadas:
        if not por_correo:
            estado_correo = "sin_correo"
        else:
            estado_correo = "enviando" if correo.smtp_configurado() else "pendiente"
            _en_segundo_plano(correo.enviar_cotizacion, respuesta_ids, contacto, nombre, pedido, cotizadas, db.DB_PATH)
    return SolicitudCreada(pedido=pedido, lineas=creadas, correo=estado_correo)


# --- Customers ----------------------------------------------------------------------


class ClienteOut(BaseModel):
    cliente_id: str
    nombre: str
    segmento: str
    ciudad: str | None
    zona: str | None
    contacto: str | None
    vehiculo_o_especialidad: str | None
    condicion_pago: str | None


class CuentaOut(BaseModel):
    nombre: str
    email: str
    segmento: str
    cliente: ClienteOut | None  # None: the account is not linked to a row in clientes yet


@router.get("/cuenta", response_model=CuentaOut, summary="Cuenta del cliente con sesión")
def cuenta(user: ClientUser):
    with closing(get_connection()) as conn:
        c = _cliente_de(conn, user)
    return CuentaOut(
        nombre=user.nombre, email=user.email,
        segmento=c["segmento"] if c else CLIENT_SEGMENT[user.rol],
        cliente=ClienteOut(**{k: c[k] for k in ClienteOut.model_fields}) if c else None,
    )


class PedidoLinea(BaseModel):
    solicitud_id: int
    pedido: str | None
    fecha_hora: str
    sku: str
    producto: str
    cantidad: int
    estado: str
    precio_total: int | None  # last price sent (automatic or by an advisor)
    vigencia_hasta: str | None
    respondida_por: Literal["automatica", "asesor"] | None


class Compra(BaseModel):
    venta_id: str
    fecha: str
    sku: str
    producto: str
    cantidad: int
    valor_cop: int


class PedidosOut(BaseModel):
    solicitudes: list[PedidoLinea]
    compras: list[Compra]


@router.get("/pedidos", response_model=PedidosOut, summary="Solicitudes web y compras del cliente con sesión")
def pedidos(user: ClientUser):
    with closing(get_connection()) as conn:
        solicitudes = conn.execute(
            """
            SELECT s.solicitud_id, s.pedido, s.fecha_hora, s.sku, p.producto, s.cantidad, s.estado,
                   r.precio_calculado AS precio_total, r.vigencia_hasta, r.tipo AS respondida_por
            FROM solicitudes s
            JOIN productos p ON p.sku = s.sku
            LEFT JOIN respuestas r ON r.respuesta_id = (
                SELECT MAX(respuesta_id) FROM respuestas WHERE solicitud_id = s.solicitud_id)
            WHERE s.usuario_id = ?
            ORDER BY s.solicitud_id DESC
            """,
            (int(user.usuario_id),),
        ).fetchall()
        c = _cliente_de(conn, user)
        compras = conn.execute(
            """
            SELECT v.venta_id, v.fecha, v.sku, p.producto, v.cantidad, v.valor_cop
            FROM ventas v JOIN productos p ON p.sku = v.sku
            WHERE v.cliente_id = ? ORDER BY v.fecha DESC, v.venta_id DESC
            """,
            (c["cliente_id"] if c else None,),
        ).fetchall()
    return PedidosOut(solicitudes=[dict(r) for r in solicitudes], compras=[dict(r) for r in compras])
