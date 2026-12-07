"""Regla de precio de E-Commerce: descuento RFM u oferta de inauguración, nunca bajo el margen mínimo.

Decidido por el equipo (docs/ecommerce.md):
- Margen mínimo 25 % sobre el precio de venta: piso = redondear_arriba(costo / 0,75, 100).
- Descuento por segmento RFM: Campeones 5 %, Leales 3 %, Por recuperar 5 %, Nuevos u ocasionales 0 %.
  Un cliente sin segmento (nuevo o desconocido) paga lista.
- Oferta de inauguración: 10 %, del 7 al 31 de diciembre de 2026 (fechas incluidas).
- Los descuentos no se suman: se aplica el mayor. El precio nunca baja del piso ni sube de la lista.

La fecha la pone el servidor, nunca el navegador. Gemini no fija precios.
Pruebas: tests/test_precios.py (los 8 casos de data/ecommerce/casos-precio.csv).
"""

import math
import sqlite3
from contextlib import closing
from dataclasses import asdict, dataclass
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from db import get_connection
from permissions import require_section

MARGEN_MIN = 0.25
DESC_SEGMENTO = {"Campeones": 0.05, "Leales": 0.03, "Por recuperar": 0.05, "Nuevos u ocasionales": 0.0}
OFERTA = {"descuento": 0.10, "inicio": date(2026, 12, 7), "fin": date(2026, 12, 31)}
COLOMBIA = timezone(timedelta(hours=-5))  # Colombia no tiene horario de verano


def _arriba(x: float, paso: int = 100) -> int:
    # round(x, 6) evita que un error de coma flotante (p. ej. 427500.00000001) suba 100 pesos.
    return math.ceil(round(x, 6) / paso) * paso


def hoy() -> date:
    """Fecha del servidor en Colombia."""
    return datetime.now(COLOMBIA).date()


@dataclass
class Precio:
    precio_lista: int
    precio_piso: int
    descuento: float  # el que se intentó aplicar (el mayor de segmento y oferta)
    motivo: str  # 'segmento', 'oferta' o 'ninguno'
    precio_unitario: int
    piso_aplicado: bool  # True si el margen mínimo recortó el descuento


def calcular(lista: int, costo: float, segmento: str | None, fecha: date) -> Precio:
    piso = _arriba(costo / (1 - MARGEN_MIN))
    d_seg = DESC_SEGMENTO.get(segmento or "", 0.0)
    d_of = OFERTA["descuento"] if OFERTA["inicio"] <= fecha <= OFERTA["fin"] else 0.0
    d = max(d_seg, d_of)
    motivo = "ninguno" if d == 0 else ("oferta" if d_of >= d_seg else "segmento")
    con_descuento = _arriba(lista * (1 - d))
    precio = int(min(lista, max(con_descuento, piso)))
    return Precio(lista, piso, d, motivo, precio, piso_aplicado=d > 0 and con_descuento < piso)


def precio_unitario(lista: int, costo: float, segmento: str | None, fecha: date) -> int:
    return calcular(lista, costo, segmento, fecha).precio_unitario


def precio_cliente(conn: sqlite3.Connection, sku: str, cliente_id: str | None, fecha: date) -> Precio | None:
    """Precio de un SKU para un cliente, con lista, costo y segmento de la base. None si el SKU no existe."""
    fila = conn.execute(
        """SELECT p.precio_cop, i.costo_promedio_cop
           FROM productos p JOIN inventario i ON i.sku = p.sku
           WHERE p.sku = ?""",
        (sku,),
    ).fetchone()
    if fila is None:
        return None
    segmento = None
    if cliente_id:
        rfm = conn.execute("SELECT segmento FROM rfm_clientes WHERE cliente_id = ?", (cliente_id,)).fetchone()
        segmento = rfm[0] if rfm else None
    return calcular(fila[0], fila[1], segmento, fecha)


# --- Endpoint para la bandeja del asesor -------------------------------------------------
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
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="SKU no encontrado")
    datos = asdict(p)
    datos.pop("precio_piso")
    return PrecioOut(sku=sku, fecha=fecha, **datos)
