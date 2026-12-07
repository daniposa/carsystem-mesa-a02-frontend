"""Respaldo y restauración de la base SQLite (control de respaldo y restauración).

Desde backend/:
    python respaldo.py crear                    # copia en data/respaldos/carsystem-AAAAMMDD-HHMMSS.db
    python respaldo.py listar                   # respaldos disponibles, del más reciente al más antiguo
    python respaldo.py restaurar <archivo.db>   # reemplaza la base por ese respaldo

«crear» usa la copia en línea de SQLite: se puede correr con la API en marcha.
«restaurar» se corre con la API detenida. Antes de reemplazar, comprueba que el respaldo
sea una base SQLite íntegra y guarda la base actual (si existe) como
data/respaldos/antes-de-restaurar-AAAAMMDD-HHMMSS.db, para poder deshacer.

La ruta de la base sale de DB_PATH (config.py). Los respaldos no se suben al repositorio.
"""

import argparse
import shutil
import sqlite3
import sys
from contextlib import closing
from datetime import datetime
from pathlib import Path

from config import DB_PATH

RESPALDOS_DIR = DB_PATH.parent / "respaldos"


def _marca() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S")


def crear(destino_dir: Path = RESPALDOS_DIR, db_path: Path = DB_PATH) -> Path:
    if not db_path.exists():
        raise FileNotFoundError(f"No existe la base {db_path}")
    destino_dir.mkdir(parents=True, exist_ok=True)
    destino = destino_dir / f"carsystem-{_marca()}.db"
    with closing(sqlite3.connect(db_path)) as origen, closing(sqlite3.connect(destino)) as copia:
        origen.backup(copia)
    return destino


def verificar(archivo: Path) -> None:
    """Falla si el archivo no es una base SQLite íntegra con las tablas del sistema."""
    with closing(sqlite3.connect(f"file:{archivo.as_posix()}?mode=ro", uri=True)) as conn:
        if conn.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise ValueError(f"{archivo} no pasa la revisión de integridad")
        tablas = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    faltan = {"productos", "usuarios", "auditoria"} - tablas
    if faltan:
        raise ValueError(f"{archivo} no es una base de Carsystem: faltan {', '.join(sorted(faltan))}")


def restaurar(archivo: Path, db_path: Path = DB_PATH, destino_dir: Path = RESPALDOS_DIR) -> Path | None:
    archivo = Path(archivo)
    if not archivo.exists():
        raise FileNotFoundError(f"No existe el respaldo {archivo}")
    verificar(archivo)
    anterior = None
    if db_path.exists():
        destino_dir.mkdir(parents=True, exist_ok=True)
        anterior = destino_dir / f"antes-de-restaurar-{_marca()}.db"
        shutil.copy2(db_path, anterior)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(archivo, db_path)
    return anterior


def listar(destino_dir: Path = RESPALDOS_DIR) -> list[Path]:
    return sorted(destino_dir.glob("*.db"), key=lambda p: p.stat().st_mtime, reverse=True) if destino_dir.exists() else []


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="accion", required=True)
    sub.add_parser("crear", help="copia la base en data/respaldos/")
    sub.add_parser("listar", help="muestra los respaldos disponibles")
    r = sub.add_parser("restaurar", help="reemplaza la base por un respaldo (con la API detenida)")
    r.add_argument("archivo", type=Path)
    args = parser.parse_args()
    try:
        if args.accion == "crear":
            print(f"Respaldo creado: {crear()}")
        elif args.accion == "listar":
            for p in listar():
                print(f"{datetime.fromtimestamp(p.stat().st_mtime):%Y-%m-%d %H:%M}  {p.stat().st_size:>9} bytes  {p}")
        else:
            anterior = restaurar(args.archivo)
            print(f"Base restaurada desde {args.archivo} en {DB_PATH}.")
            if anterior:
                print(f"La base anterior quedó en {anterior}.")
    except (FileNotFoundError, ValueError, sqlite3.DatabaseError) as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
