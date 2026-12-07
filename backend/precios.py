"""Precio al cliente: la lista con el mayor descuento que le corresponda, nunca bajo el margen mínimo.

Tres fuentes de descuento. No se suman: se aplica la mayor.
1. Regla de gerencia en la tabla `reglas` (tipo 'segmento', Taller o Particular, % en `valor`).
   KB-17: «El sistema aplica el precio que gerencia fijó para su tipo de cliente.»
2. Segmento RFM del cliente (tabla `rfm_clientes`, E-Commerce): Campeones 5 %, Leales 3 %,
   Por recuperar 5 %, Nuevos u ocasionales 0 %. Un cliente sin segmento no recibe este descuento.
3. Oferta de inauguración (E-Commerce): 10 % del 7 al 31 de diciembre de 2026, fechas incluidas.

Piso: margen mínimo de 25 % sobre el precio de venta, piso = redondear_arriba(costo / 0,75, 100).
Si la regla de gerencia trae su propio `margen_minimo` (% sobre el costo), se usa el piso más alto.
El precio nunca sube de la lista. Sin descuento, el cliente paga la lista.

La fecha la pone el servidor, nunca el navegador. Gemini no fija precios.
Pruebas: tests/test_precios.py (los 8 casos de data/ecommerce/casos-precio.csv) y tests/test_portal.py.
"""

import math
import os
import sqlite3
from contextlib import closing
from dataclasses import asdict, dataclass
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from db import get_connection
from permissions import require_section

SEGMENTOS = ("Taller", "Particular")
MARGEN_MIN = 0.25
DESC_SEGMENTO = {"Campeones": 0.05, "Leales": 0.03, "Por recuperar": 0.05, "Nuevos u ocasionales": 0.0}
OFERTA = {"descuento": 0.10, "inicio": date(2026, 12, 7), "fin": date(2026, 12, 31)}
VIGENCIA_DIAS = int(os.environ.get("COTIZACION_VIGENCIA_DIAS", "3"))  # validez de una cotización (KB-05)
COLOMBIA = timezone(timedelta(hours=-5))  # Colombia no tiene horario de verano


def hoy() -> date:
    """Fecha del servidor en Colombia."""
    return datetime.now(COLOMBIA).date()


def _arriba(x: float, paso: int = 100) -> int:
    # round(x, 6) evita que un error de coma flotante (p. ej. 427500.00000001) suba 100 pesos.
    return math.ceil(round(x, 6) / paso) * paso


def reglas_activas(conn: sqlite3.Connection, fecha: date | None = None) -> dict[str, sqlite3.Row]:
    """La regla de porcentaje activa de cada segmento (la más nueva si hay varias)."""
    dia = (fecha or hoy()).isoformat()
    rows = conn.execute(
        """
        SELECT * FROM reglas
        WHERE activa = 1 AND tipo = 'segmento' AND segmento IS NOT NULL AND valor IS NOT NULL
          AND (vigencia_inicio IS NULL OR vigencia_inicio <= ?)
          AND (vigencia_fin IS NULL OR vigencia_fin >= ?)
        ORDER BY regla_id
        """,
        (dia, dia),
    ).fetchall()
    return {r["segmento"]: r for r in rows}  # las filas posteriores (más nuevas) ganan


@dataclass
class Precio:
    precio_lista: int
    precio_piso: int
    descuento: float  # el que se intentó aplicar: el mayor de regla, segmento RFM y oferta
    motivo: str  # 'regla', 'segmento', 'oferta' o 'ninguno'
    precio_unitario: int
    piso_aplicado: bool  # True si el margen mínimo recortó el descuento


def calcular(lista: int, costo: float | None, segmento_rfm: str | None = None, fecha: date | None = None,
             regla: sqlite3.Row | dict | None = None) -> Precio:
    fecha = fecha or hoy()
    piso = _arriba(costo / (1 - MARGEN_MIN)) if costo else 0
    d_regla = 0.0
    if regla is not None and regla["valor"]:
        d_regla = regla["valor"] / 100
        if costo and regla["margen_minimo"]:
            piso = max(piso, math.ceil(costo * (1 + regla["margen_minimo"] / 100)))
    candidatos = {
        "regla": d_regla,
        "segmento": DESC_SEGMENTO.get(segmento_rfm or "", 0.0),
        "oferta": OFERTA["descuento"] if OFERTA["inicio"] <= fecha <= OFERTA["fin"] else 0.0,
    }
    motivo, d = max(candidatos.items(), key=lambda kv: kv[1])
    if d == 0:
        return Precio(lista, piso, 0.0, "ninguno", lista, False)
    con_descuento = _arriba(lista * (1 - d))
    precio = int(min(lista, max(con_descuento, piso)))
    return Precio(lista, piso, d, motivo, precio, piso_aplicado=con_descuento < piso)


def precio_unitario(precio_lista: int, costo: float | None, regla: sqlite3.Row | dict | None = None, *,
                    segmento_rfm: str | None = None, fecha: date | None = None) -> int:
    """Precio unitario. Firma compatible con catalog.py y portal.py: (lista, costo, regla de gerencia)."""
    return calcular(precio_lista, costo, segmento_rfm, fecha, regla).precio_unitario


def vigencia(fecha: date, motivo: str) -> date:
    """Hasta cuándo vale la cotización. Con el precio de la oferta, nunca después del último día de la oferta."""
    fin = fecha + timedelta(days=VIGENCIA_DIAS)
    return min(fin, OFERTA["fin"]) if motivo == "oferta" else fin


def segmento_rfm(conn: sqlite3.Connection, cliente_id: str | None) -> str | None:
    if not cliente_id:
        return None
    row = conn.execute("SELECT segmento FROM rfm_clientes WHERE cliente_id = ?", (cliente_id,)).fetchone()
    return row[0] if row else None


def precio_cliente(conn: sqlite3.Connection, sku: str, cliente_id: str | None, fecha: date) -> Precio | None:
    """Precio de un SKU para un cliente: su segmento RFM y la regla de gerencia de su tipo. None si el SKU no existe."""
    fila = conn.execute(
        "SELECT p.precio_cop, i.costo_promedio_cop FROM productos p LEFT JOIN inventario i ON i.sku = p.sku WHERE p.sku = ?",
        (sku,),
    ).fetchone()
    if fila is None:
        return None
    tipo = None
    if cliente_id:
        c = conn.execute("SELECT segmento FROM clientes WHERE cliente_id = ?", (cliente_id,)).fetchone()
        tipo = c[0] if c else None
    regla = reglas_activas(conn, fecha).get(tipo) if tipo else None
    return calcular(fila[0], fila[1], segmento_rfm(conn, cliente_id), fecha, regla)


# --- Consulta para la bandeja del asesor -------------------------------------------------
# No devuelve el segmento ni el costo: la cartera RFM y los costos solo los ve gerencia.

router = APIRouter(prefix="/api/precios", tags=["precios"])


class PrecioOut(BaseModel):
    sku: str
    fecha: date
    precio_lista: int
    precio_unitario: int
    descuento: float
    motivo: str
    piso_aplicado: bool


@router.get("/{sku}", response_model=PrecioOut, dependencies=[Depends(require_section("bandeja"))])
def consultar_precio(sku: str, cliente_id: str | None = Query(default=None, max_length=20)):
    fecha = hoy()
    with closing(get_connection()) as conn:
        p = precio_cliente(conn, sku, cliente_id, fecha)
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "SKU no encontrado")
    datos = asdict(p)
    datos.pop("precio_piso")
    return PrecioOut(sku=sku, fecha=fecha, **datos)
