"""Public catalog for the commercial portal (no login).

Joins productos with inventario and compatibilidad and returns only customer-facing
fields (catalog, talleres and particulares views): costs, locations and stock
adjustments stay behind /api/inventario.
"""

from contextlib import closing

from fastapi import APIRouter
from pydantic import BaseModel

from db import get_connection
from precios import SEGMENTOS, precio_unitario, reglas_activas

router = APIRouter(prefix="/api/catalogo", tags=["catalogo"])

# How many references the home page shows as "alta rotación".
DESTACADOS = 4


class Vehiculo(BaseModel):
    marca: str
    modelo: str
    anio_desde: int
    anio_hasta: int


class CatalogItem(BaseModel):
    sku: str
    producto: str
    categoria: str | None
    precio_cop: int
    # Price for each segment with an active rule in `reglas` (precios.py). Missing: list price.
    precios_segmento: dict[str, int] = {}
    marca: str | None
    compatibilidad: str | None
    vehiculos: list[Vehiculo] = []  # empty: compatibility is confirmed by an advisor
    especificacion: str | None
    garantia_meses: int | None
    stock: int | None  # inventario.stock_fisico (último conteo físico)
    stock_minimo: int | None
    tiempo_reposicion_dias: int | None
    imagen: str | None  # empty/NULL: the portal shows a generic image
    destacado: bool = False  # among the best sellers (inventario.unidades_vendidas_jul_sep)


@router.get("", response_model=list[CatalogItem], summary="Public product catalog")
def list_catalog():
    with closing(get_connection()) as conn:
        rows = conn.execute(
            """
            SELECT p.sku, p.producto, p.categoria, p.precio_cop, p.marca, p.compatibilidad,
                   p.especificacion, p.garantia_meses,
                   i.stock_fisico AS stock, i.stock_minimo, i.tiempo_reposicion_dias, NULLIF(TRIM(i.imagen), '') AS imagen,
                   i.costo_promedio_cop AS costo, i.unidades_vendidas_jul_sep AS vendidas
            FROM productos p LEFT JOIN inventario i ON i.sku = p.sku
            ORDER BY p.sku
            """
        ).fetchall()
        vehiculos: dict[str, list[dict]] = {}
        for v in conn.execute("SELECT * FROM compatibilidad ORDER BY sku, marca, modelo"):
            vehiculos.setdefault(v["sku"], []).append(dict(v))
        reglas = reglas_activas(conn)

    ranking = sorted((r for r in rows if r["vendidas"]), key=lambda r: r["vendidas"], reverse=True)
    destacados = {r["sku"] for r in ranking[:DESTACADOS]}
    items = []
    for r in rows:
        item = {k: r[k] for k in r.keys() if k not in ("costo", "vendidas")}
        precios = {s: precio_unitario(r["precio_cop"], r["costo"], reglas.get(s)) for s in SEGMENTOS}
        item["precios_segmento"] = {s: p for s, p in precios.items() if p != r["precio_cop"]}
        item["vehiculos"] = vehiculos.get(r["sku"], [])
        item["destacado"] = r["sku"] in destacados
        items.append(item)
    return items
