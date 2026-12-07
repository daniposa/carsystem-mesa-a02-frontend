"""Customer prices: the list price adjusted by the active rules gerencia set in `reglas`.

KB-17: "El sistema aplica el precio que gerencia fijó para su tipo de cliente." Only rules
of tipo 'segmento' with a percentage in `valor` change a price here. A rule never takes the
price below the average cost plus its margen_minimo (%), and never above the list price.
With no active rule the customer pays the list price.
"""

import math
import sqlite3
from datetime import date

SEGMENTOS = ("Taller", "Particular")


def reglas_activas(conn: sqlite3.Connection, hoy: date | None = None) -> dict[str, sqlite3.Row]:
    """The active percentage rule of each segment (the newest one if there are several)."""
    hoy = (hoy or date.today()).isoformat()
    rows = conn.execute(
        """
        SELECT * FROM reglas
        WHERE activa = 1 AND tipo = 'segmento' AND segmento IS NOT NULL AND valor IS NOT NULL
          AND (vigencia_inicio IS NULL OR vigencia_inicio <= ?)
          AND (vigencia_fin IS NULL OR vigencia_fin >= ?)
        ORDER BY regla_id
        """,
        (hoy, hoy),
    ).fetchall()
    return {r["segmento"]: r for r in rows}  # later rows (newer) win


def precio_unitario(precio_lista: int, costo: int | None, regla: sqlite3.Row | None) -> int:
    """Unit price for a customer of the rule's segment."""
    if regla is None or not regla["valor"]:
        return precio_lista
    precio = math.ceil(precio_lista * (1 - regla["valor"] / 100))
    if costo:
        piso = math.ceil(costo * (1 + (regla["margen_minimo"] or 0) / 100))
        precio = max(precio, piso)
    return min(precio, precio_lista)
