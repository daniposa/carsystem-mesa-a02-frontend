"""POST /api/publico/solicitud: el cliente pide una cotización desde el portal, sin iniciar sesión.

Componentes 2 y 3 de la guía:
- Guarda la solicitud con nombre, tipo de cliente, canal, autorización de la Ley 1581 y el
  código de campaña ?c= del enlace (solo si existe en campanas_enlaces; si no, queda sin canal).
- Con existencias, la API calcula precio (precios.py) y vigencia, registra la respuesta automática
  con sus segundos y envía el correo. La solicitud queda «cotizada».
- Sin existencias, la solicitud queda «abierta» en la bandeja del asesor (Gemini sugiere, el asesor confirma).

El correo sale por SMTP con las variables SMTP_* de backend/.env. Sin ellas, la respuesta se
registra igual y respuestas.correo_estado queda en 'no_configurado'. El correo nunca bloquea la API.
"""

import logging
import os
import re
import smtplib
import threading
import time
from collections import deque
from contextlib import closing
from datetime import date, timedelta
from email.message import EmailMessage
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, status
from pydantic import BaseModel, Field, field_validator

import config  # noqa: F401  (carga backend/.env)
from db import get_connection
from precios import OFERTA, hoy, precio_cliente

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/publico", tags=["publico"])

VIGENCIA_DIAS = 3  # decisión del equipo; durante la oferta, la vigencia no pasa del último día de la oferta
CANAL_WEB = "Sitio web"
LIMITE_POR_IP = (10, 600)  # 10 solicitudes cada 10 minutos por dirección
_CONTROL = re.compile(r"[\x00-\x1f\x7f]")
_CORREO = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")


class SolicitudIn(BaseModel):
    cliente_nombre: Annotated[str, Field(min_length=2, max_length=80)]
    tipo_cliente: Literal["Taller", "Particular"]
    sku: Annotated[str, Field(pattern=r"^[A-Z]{2}-\d{3}$")]
    cantidad: Annotated[int, Field(ge=1, le=1000)]
    vehiculo: Annotated[str | None, Field(max_length=100)] = None
    correo: Annotated[str | None, Field(max_length=120)] = None
    codigo_campana: Annotated[str | None, Field(max_length=20)] = None
    acepta_ley1581: bool

    @field_validator("cliente_nombre", "vehiculo")
    @classmethod
    def _sin_controles(cls, v):
        if v is None:
            return v
        v = v.strip()
        if _CONTROL.search(v):
            raise ValueError("caracteres no permitidos")
        return v or None

    @field_validator("correo")
    @classmethod
    def _correo(cls, v):
        if v is None or not v.strip():
            return None
        v = v.strip()
        if not _CORREO.match(v):
            raise ValueError("correo no válido")
        return v

    @field_validator("acepta_ley1581")
    @classmethod
    def _autoriza(cls, v):
        if not v:
            raise ValueError("debe autorizar el tratamiento de datos (Ley 1581)")
        return v


class SolicitudOut(BaseModel):
    solicitud_id: int
    codigo_campana: str | None
    automatica: bool
    precio_unitario: int | None = None
    total: int | None = None
    vigencia_hasta: date | None = None
    correo: str  # 'enviando', 'pendiente' (correo sin configurar en el servidor), 'sin_correo' o 'bandeja'
    mensaje: str


# --- Límite simple por dirección, para que el formulario público no sirva para enviar spam ---
_intentos: dict[str, deque] = {}
_candado = threading.Lock()


def _limitar(ip: str) -> None:
    maximo, ventana = LIMITE_POR_IP
    ahora = time.monotonic()
    with _candado:
        q = _intentos.setdefault(ip, deque())
        while q and ahora - q[0] > ventana:
            q.popleft()
        if len(q) >= maximo:
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Demasiadas solicitudes. Intente en unos minutos.")
        q.append(ahora)


def vigencia(fecha: date, motivo: str) -> date:
    fin = fecha + timedelta(days=VIGENCIA_DIAS)
    return min(fin, OFERTA["fin"]) if motivo == "oferta" else fin


def _pesos(n: int) -> str:
    return "$" + f"{n:,}".replace(",", ".")


def _smtp() -> tuple[str, str, str] | None:
    host, usuario, clave = (os.environ.get(k, "").strip() for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"))
    clave = clave.replace(" ", "")  # Google muestra la contraseña de aplicación en grupos: «abcd efgh ijkl mnop»
    return (host, usuario, clave) if host and usuario and clave else None


def enviar_correo(respuesta_id: int, para: str, datos: dict) -> str:
    """Envía el correo de la cotización y guarda el resultado en respuestas.correo_estado."""
    smtp = _smtp()
    if smtp is None:
        estado = "no_configurado"
    else:
        host, usuario, clave = smtp
        msg = EmailMessage()
        msg["Subject"] = f"Cotización {datos['solicitud_id']} · {datos['producto']}"
        msg["From"] = os.environ.get("SMTP_FROM", "").strip() or usuario
        msg["To"] = para
        msg.set_content(
            f"Hola, {datos['cliente_nombre']}:\n\n"
            f"Esta es su cotización de Carsystem Conecta.\n\n"
            f"Repuesto: {datos['producto']} ({datos['sku']})\n"
            f"Cantidad: {datos['cantidad']}\n"
            f"Precio unitario: {_pesos(datos['precio_unitario'])}\n"
            f"Total: {_pesos(datos['total'])} (sin domicilio)\n"
            f"Vigencia: hasta el {datos['vigencia_hasta']:%d/%m/%Y}\n\n"
            "La cotización no aparta unidades: las existencias se descuentan cuando usted confirma la compra.\n"
            "Antes del despacho un asesor confirma la compatibilidad con su vehículo.\n\n"
            "Carsystem Conecta · La pieza correcta, a tiempo.\n"
        )
        try:
            with smtplib.SMTP(host, int(os.environ.get("SMTP_PORT", "587")), timeout=15) as s:
                s.starttls()
                s.login(usuario, clave)
                s.send_message(msg)
            estado = "enviado"
        except Exception as e:  # el error queda en la base y en el registro, nunca en la respuesta al cliente
            log.warning("No se pudo enviar el correo de la respuesta %s: %s", respuesta_id, type(e).__name__)
            estado = "error"
    with closing(get_connection()) as conn, conn:
        conn.execute("UPDATE respuestas SET correo_estado = ? WHERE respuesta_id = ?", (estado, respuesta_id))
    return estado


@router.post("/solicitud", response_model=SolicitudOut, status_code=status.HTTP_201_CREATED)
def crear_solicitud(datos: SolicitudIn, request: Request, tareas: BackgroundTasks):
    inicio = time.monotonic()
    _limitar(request.client.host if request.client else "desconocido")
    fecha = hoy()
    with closing(get_connection()) as conn, conn:
        prod = conn.execute(
            "SELECT p.producto, i.stock_fisico FROM productos p JOIN inventario i USING (sku) WHERE p.sku = ?",
            (datos.sku,),
        ).fetchone()
        if prod is None:
            raise HTTPException(422, "Referencia no encontrada")
        codigo = None
        if datos.codigo_campana:
            fila = conn.execute(
                "SELECT codigo_campana FROM campanas_enlaces WHERE codigo_campana = ?", (datos.codigo_campana.upper(),)
            ).fetchone()
            codigo = fila[0] if fila else None  # código desconocido: la solicitud queda «sin canal»

        cur = conn.execute(
            """INSERT INTO solicitudes (cliente_nombre, tipo_cliente, canal, codigo_campana, sku, cantidad,
                                        acepta_ley1581, vehiculo, correo)
               VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)""",
            (datos.cliente_nombre, datos.tipo_cliente, CANAL_WEB, codigo, datos.sku, datos.cantidad,
             datos.vehiculo, datos.correo),
        )
        solicitud_id = cur.lastrowid

        stock = prod["stock_fisico"] or 0  # el conteo físico, no el registrado (INV-01)
        if stock < datos.cantidad:
            return SolicitudOut(
                solicitud_id=solicitud_id, codigo_campana=codigo, automatica=False, correo="bandeja",
                mensaje="No hay existencias suficientes. Un asesor le confirma disponibilidad y precio.",
            )

        p = precio_cliente(conn, datos.sku, None, fecha)  # cliente sin cartera RFM: lista u oferta
        hasta = vigencia(fecha, p.motivo)
        total = p.precio_unitario * datos.cantidad
        estado_correo = "no_configurado" if datos.correo else "sin_correo"
        cur = conn.execute(
            """INSERT INTO respuestas (solicitud_id, tipo, precio_calculado, vigencia_hasta, segundos_respuesta, correo_estado)
               VALUES (?, 'automatica', ?, ?, ?, ?)""",
            (solicitud_id, p.precio_unitario, hasta.isoformat(), int(time.monotonic() - inicio), estado_correo),
        )
        respuesta_id = cur.lastrowid
        conn.execute("UPDATE solicitudes SET estado = 'cotizada' WHERE solicitud_id = ?", (solicitud_id,))

    correo = "sin_correo" if not datos.correo else ("enviando" if _smtp() else "pendiente")
    if datos.correo:
        tareas.add_task(enviar_correo, respuesta_id, datos.correo, {
            "solicitud_id": solicitud_id, "cliente_nombre": datos.cliente_nombre, "producto": prod["producto"],
            "sku": datos.sku, "cantidad": datos.cantidad, "precio_unitario": p.precio_unitario, "total": total,
            "vigencia_hasta": hasta,
        })
    return SolicitudOut(
        solicitud_id=solicitud_id, codigo_campana=codigo, automatica=True, precio_unitario=p.precio_unitario,
        total=total, vigencia_hasta=hasta, correo=correo,
        mensaje="Precio calculado por la API." + (" Le enviamos la cotización por correo." if correo == "enviando" else ""),
    )
