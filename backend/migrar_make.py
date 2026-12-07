"""Actualiza una base ya creada para Make y el asistente de PQR, sin borrar nada.

Agrega clientes.correo (con los correos de prueba de data/clientes.csv), inventario.imagen,
solicitudes.vehiculo, solicitudes.correo y respuestas.correo_estado, y las tablas
campanas_enlaces, base_conocimiento y rfm_clientes (desde sus CSV en data/). Se puede correr varias veces.
Hace falta en el servidor porque init_db --force recarga usuarios y borra contraseñas.

Desde backend/, con la API detenida:  .venv/bin/python migrar_make.py
"""

import csv
import re
import sqlite3
from contextlib import closing

from config import DB_PATH
from init_db import DATA_DIR, SCHEMA_FILE, load_csv, table_columns


def migrar(conn: sqlite3.Connection) -> list[str]:
    hecho = []
    if "correo" not in table_columns(conn, "clientes"):
        conn.execute("ALTER TABLE clientes ADD COLUMN correo TEXT")
        hecho.append("columna clientes.correo agregada")
    with (DATA_DIR / "clientes.csv").open(newline="", encoding="utf-8-sig") as f:
        correos = [(r["correo"], r["cliente_id"]) for r in csv.DictReader(f) if r.get("correo")]
    conn.executemany("UPDATE clientes SET correo = ? WHERE cliente_id = ? AND correo IS NULL", correos)

    # Columnas nuevas, al final de la tabla igual que en schema.sql.
    for tabla, columna, tipo in (
        ("inventario", "imagen", "TEXT"),
        ("solicitudes", "vehiculo", "TEXT"),
        ("solicitudes", "correo", "TEXT"),
        ("respuestas", "correo_estado",
         "TEXT CHECK (correo_estado IN ('enviado','no_configurado','error','sin_correo'))"),
    ):
        if columna not in table_columns(conn, tabla):
            conn.execute(f"ALTER TABLE {tabla} ADD COLUMN {columna} {tipo}")
            hecho.append(f"columna {tabla}.{columna} agregada")

    for tabla in ("campanas_enlaces", "base_conocimiento", "rfm_clientes"):
        existe = conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?", (tabla,)).fetchone()
        if not existe:
            # La definición sale de schema.sql, para no tener dos versiones de la tabla.
            ddl = re.search(rf"CREATE TABLE {tabla} \(.*?\n\);", SCHEMA_FILE.read_text(encoding="utf-8"), re.S)
            conn.execute(ddl.group(0))
            hecho.append(f"tabla {tabla} creada con {load_csv(conn, tabla)} filas")
    return hecho or ["nada que hacer: la base ya estaba actualizada"]


if __name__ == "__main__":
    with closing(sqlite3.connect(DB_PATH)) as conn, conn:
        for linea in migrar(conn):
            print(linea)
