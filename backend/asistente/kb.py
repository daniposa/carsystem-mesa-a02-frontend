"""Base de conocimiento: la única fuente de datos que ve el asistente.

El asistente no abre la base de datos. Recibe las entradas de quien lo usa:
- dentro de la API, el endpoint lee base_conocimiento con el permiso del usuario
  y se las pasa (AsistentePQR(base=...));
- fuera de la API (evaluación), desde el CSV de Contenidos o desde
  GET /api/base_conocimiento con un token.
"""

import csv
import json
import urllib.request
from dataclasses import dataclass
from pathlib import Path

# Archivo de Contenidos. init_db lo carga en la tabla base_conocimiento, que es de
# donde lee el endpoint; el CSV queda para la evaluación y para una base sin la tabla.
CSV_BASE = Path(__file__).parent.parent / "data" / "base_conocimiento.csv"


@dataclass(frozen=True)
class Entrada:
    id: str
    tema: str
    pregunta: str
    respuesta: str
    escalar: bool = False  # columna escalar_a_asesor: el caso siempre pasa al asesor

    @property
    def es_regla_seguridad(self) -> bool:
        """Las entradas SEG-xx son respuestas fijas ante intentos de manipulación."""
        return self.id.upper().startswith("SEG-")


def _es_si(valor) -> bool:
    return str(valor or "").strip().lower() in {"sí", "si", "1", "true", "yes"}


def desde_filas(filas) -> list[Entrada]:
    """Convierte filas con las columnas de Contenidos (id, tema, pregunta, respuesta, escalar_a_asesor)."""
    entradas = [
        Entrada(
            id=str(f["id"]).strip(),
            tema=str(f["tema"]).strip(),
            pregunta=str(f["pregunta"]).strip(),
            respuesta=str(f["respuesta"]).strip(),
            escalar=_es_si(f.get("escalar_a_asesor")),
        )
        for f in filas
    ]
    ids = [e.id for e in entradas]
    repetidos = sorted({i for i in ids if ids.count(i) > 1})
    if repetidos:
        raise ValueError(f"ids repetidos en la base de conocimiento: {repetidos}")
    return entradas


def desde_csv(path: Path = CSV_BASE) -> list[Entrada]:
    with open(path, newline="", encoding="utf-8-sig") as f:
        return desde_filas(csv.DictReader(f))


def desde_api(url_base: str, token: str, timeout: float = 10) -> list[Entrada]:
    """Lee GET /api/base_conocimiento: pasa por los permisos y la auditoría de la API."""
    req = urllib.request.Request(
        f"{url_base.rstrip('/')}/api/base_conocimiento?limit=1000",
        headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return desde_filas(json.load(r))
