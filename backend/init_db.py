"""Create the SQLite database from data/schema.sql and load the CSVs in data/.

Usage:
    python init_db.py            # creates data/carsystem.db (fails if it exists)
    python init_db.py --force    # deletes and recreates it
    python init_db.py --prepare  # creates it if missing, or loads the CSVs into empty tables

The server also runs this automatically at startup when the database is missing.

The database path comes from DB_PATH (see config.py), default data/carsystem.db.
WARNING: --force reloads usuarios from usuarios.csv, so passwords set since the
last rebuild are lost unless they are also in the CSV.
"""

import argparse
import csv
import re
import sqlite3
import sys
from pathlib import Path

from config import BACKEND_DIR, DB_PATH

DATA_DIR = BACKEND_DIR / "data"
SCHEMA_FILE = DATA_DIR / "schema.sql"

# Product photos, named <sku>.<ext>. main.py serves this folder at IMAGES_URL.
IMAGES_DIR = DATA_DIR / "imagenes_productos"
IMAGES_URL = "/imagenes"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}

# Load order matters: each table comes after the tables its foreign keys point to.
CSV_TABLES = [
    "clientes",
    "rfm_clientes",
    "productos",
    "compatibilidad",
    "base_conocimiento",
    "inventario",
    "campanas",
    "campanas_enlaces",
    "cotizaciones",
    "ventas",
    "interacciones",
    "publicaciones",
    "pqr",
    "usuarios",
]


def table_columns(conn: sqlite3.Connection, table: str) -> set[str]:
    return {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}


def load_csv(conn: sqlite3.Connection, table: str) -> int:
    path = DATA_DIR / f"{table}.csv"
    with path.open(newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        header = reader.fieldnames or []
        unknown = set(header) - table_columns(conn, table)
        if unknown:
            raise ValueError(f"{path.name}: columns not in table '{table}': {sorted(unknown)}")

        placeholders = ", ".join("?" for _ in header)
        sql = f"INSERT INTO {table} ({', '.join(header)}) VALUES ({placeholders})"
        count = 0
        for line_no, row in enumerate(reader, start=2):
            # Empty cells become NULL; SQLite's column types convert numeric text.
            values = [(row[col].strip() or None) if row[col] is not None else None for col in header]
            try:
                conn.execute(sql, values)
            except sqlite3.Error as e:
                raise ValueError(f"{path.name} line {line_no}: {e}\n  row: {row}") from e
            count += 1
    return count


def sync_product_images(conn: sqlite3.Connection) -> int:
    """Set inventario.imagen to IMAGES_URL/<file> for each sku with a file in IMAGES_DIR.

    Only fills empty values or ones that already point at IMAGES_URL, so a URL set
    by hand is kept. Returns the number of rows changed.
    """
    if not IMAGES_DIR.is_dir():
        return 0
    changed = 0
    for path in sorted(IMAGES_DIR.iterdir()):
        if path.suffix.lower() not in IMAGE_EXTENSIONS:
            continue
        cur = conn.execute(
            """
            UPDATE inventario SET imagen = ?
            WHERE sku = ? AND imagen IS NOT ?
              AND (imagen IS NULL OR TRIM(imagen) = '' OR imagen LIKE ? || '/%')
            """,
            (f"{IMAGES_URL}/{path.name}", path.stem, f"{IMAGES_URL}/{path.name}", IMAGES_URL),
        )
        changed += cur.rowcount
    return changed


# Objects added to schema.sql after databases were already deployed. The server
# creates the missing ones at startup (create_missing_objects), so those databases
# need no --force rebuild. Order matters: a table before its index and views.
ADDED_OBJECTS = [
    "consultas_chat", "idx_consultas_chat_conversacion", "v_chat_revision", "compatibilidad",
    "campanas_enlaces", "base_conocimiento", "rfm_clientes", "v_embudo_campana",
    "trg_solicitud_perdida_motivo", "trg_solicitud_ganada_stock", "trg_solicitud_ganada_descuenta",
    "trg_solicitud_reabierta_devuelve",
]
# Views whose definition changed after deployment: dropped and created again from schema.sql on
# every start (a view holds no data). v_tiempo_respuesta now adds the MVP's answers (KPI 1).
REFRESHED_VIEWS = ["v_tiempo_respuesta"]
# Of those, the tables that start with their CSV in data/ when they are created.
SEEDED_OBJECTS = {"compatibilidad", "campanas_enlaces", "base_conocimiento", "rfm_clientes"}
# Columns added to existing tables after deployment: table -> [(column, SQL type)].
# SQLite only adds nullable columns without a default here, which is what these are.
ADDED_COLUMNS: dict[str, list[tuple[str, str]]] = {
    # Make follow-up email (migrar_make.py fills it from clientes.csv) and product photos.
    "clientes": [("correo", "TEXT")],
    "inventario": [("imagen", "TEXT")],
    "solicitudes": [
        ("usuario_id", "INTEGER REFERENCES usuarios(usuario_id)"),
        ("contacto", "TEXT"),
        ("vehiculo", "TEXT"),
        ("pedido", "TEXT"),
    ],
    # Email of the automatic quote (correo.py).
    "respuestas": [
        ("correo_estado", "TEXT CHECK (correo_estado IN ('enviado','no_configurado','error','sin_correo'))"),
    ],
}


def _schema_statement(script: str, name: str) -> str:
    """The full CREATE statement for `name` in schema.sql."""
    lines = script.splitlines(keepends=True)
    start = re.compile(rf"\s*CREATE\s+(?:TABLE|VIEW|INDEX|TRIGGER)\s+{re.escape(name)}\b", re.IGNORECASE)
    for i, line in enumerate(lines):
        if start.match(line):
            statement = ""
            for part in lines[i:]:
                statement += part
                if sqlite3.complete_statement(statement):
                    return statement
    raise ValueError(f"schema.sql has no CREATE statement for '{name}'")


def create_missing_objects(conn: sqlite3.Connection, names: list[str] = ADDED_OBJECTS) -> list[str]:
    """Create each object in `names` that the database lacks, copying it from schema.sql."""
    existing = {r[0] for r in conn.execute("SELECT name FROM sqlite_master")}
    missing = [n for n in names if n not in existing]
    if missing:
        script = SCHEMA_FILE.read_text(encoding="utf-8")
        for name in missing:
            conn.execute(_schema_statement(script, name))
    return missing


def refresh_views(conn: sqlite3.Connection, names: list[str] = REFRESHED_VIEWS) -> None:
    """Recreate each view in `names` from schema.sql, so a changed definition reaches old databases."""
    script = SCHEMA_FILE.read_text(encoding="utf-8")
    for name in names:
        conn.execute(f"DROP VIEW IF EXISTS {name}")
        conn.execute(_schema_statement(script, name))


def add_missing_columns(conn: sqlite3.Connection, columns: dict = ADDED_COLUMNS) -> list[str]:
    """Add each column in `columns` that its table lacks. Returns 'table.column' for each one added."""
    added = []
    for table, cols in columns.items():
        existing = table_columns(conn, table)
        for name, sql_type in cols:
            if name not in existing:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {sql_type}")
                added.append(f"{table}.{name}")
    return added


def upgrade_database(conn: sqlite3.Connection) -> list[str]:
    """Bring a database built from an older schema.sql up to date, without losing data.

    Creates the missing objects (loading the CSV of the seeded ones) and adds the missing
    columns. Safe to run on every start. Returns what it changed.
    """
    changes = []
    for name in create_missing_objects(conn):
        changes.append(name)
        if name in SEEDED_OBJECTS:
            changes.append(f"{name}: {load_csv(conn, name)} rows")
    changes += add_missing_columns(conn)
    refresh_views(conn)  # last: the views may read the columns just added
    return changes


def create_database(db_path: Path = DB_PATH) -> None:
    """Build the database at db_path from schema.sql and the CSVs.

    db_path must not exist. On any error nothing is left behind and the error is raised.
    """
    if not SCHEMA_FILE.exists():
        raise FileNotFoundError(f"{SCHEMA_FILE} not found. Copy schema.sql and the CSVs into {DATA_DIR}")
    conn = sqlite3.connect(db_path)
    try:
        conn.executescript(SCHEMA_FILE.read_text(encoding="utf-8"))
        conn.execute("PRAGMA foreign_keys = ON")
        with conn:  # one transaction: either every CSV loads or nothing does
            for table in CSV_TABLES:
                print(f"{table:15} {load_csv(conn, table):5} rows")
            print(f"{'imagenes':15} {sync_product_images(conn):5} rows")
        problems = conn.execute("PRAGMA foreign_key_check").fetchall()
        if problems:
            raise ValueError(f"foreign key problems: {problems}")
    except BaseException:
        conn.close()
        db_path.unlink(missing_ok=True)
        raise
    conn.close()
    print(f"Created {db_path}")


def _row_count(conn: sqlite3.Connection, table: str) -> int:
    return conn.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]


def prepare_database(db_path: Path = DB_PATH) -> None:
    """Leave a usable database at db_path without losing data. Used by iniciar.py.

    - Missing, zero-byte or without tables: builds it from schema.sql and the CSVs.
    - Otherwise: brings it up to date (upgrade_database) and loads the CSV of each table
      that is empty, so a table with rows (users with passwords, for example) is never touched.
    """
    if db_path.exists() and db_path.stat().st_size > 0:
        conn = sqlite3.connect(db_path)
        has_tables = conn.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' LIMIT 1").fetchone()
        if has_tables:
            try:
                conn.execute("PRAGMA foreign_keys = ON")
                with conn:  # one transaction: either every empty table loads or none does
                    for change in upgrade_database(conn):
                        print(f"updated         {change}")
                    for table in CSV_TABLES:
                        if _row_count(conn, table) == 0:
                            print(f"{table:15} {load_csv(conn, table):5} rows (was empty)")
                    sync_product_images(conn)
                problems = conn.execute("PRAGMA foreign_key_check").fetchall()
                if problems:
                    raise ValueError(f"foreign key problems: {problems}")
            finally:
                conn.close()
            print(f"Database ready: {db_path}")
            return
        conn.close()
        print(f"{db_path} has no tables: building it again")
    db_path.unlink(missing_ok=True)
    create_database(db_path)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--force", action="store_true", help="delete the database first if it exists")
    parser.add_argument(
        "--prepare", action="store_true",
        help="create the database if missing, or load the CSVs into its empty tables (never deletes data)",
    )
    args = parser.parse_args()

    if args.prepare and not args.force:
        try:
            prepare_database(DB_PATH)
        except (sqlite3.Error, ValueError, OSError) as e:
            print(f"Error: {e}", file=sys.stderr)
            return 1
        return 0

    if DB_PATH.exists():
        if not args.force:
            print(f"{DB_PATH} already exists. Use --force to recreate it.", file=sys.stderr)
            return 1
        DB_PATH.unlink()
    try:
        create_database(DB_PATH)
    except (sqlite3.Error, ValueError, OSError) as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
