"""Arranque de CarSystem en local, en un solo paso (Windows, macOS y Linux).

1. Crea el entorno virtual .venv si no existe.
2. Instala las dependencias de requirements.txt (solo cuando cambian).
3. Crea backend/.env desde .env.example, con una SECRET_KEY nueva, si no existe.
4. Crea la base SQLite y carga los CSV si falta o está vacía (nunca borra datos).
5. Levanta la API en http://127.0.0.1:8000

Requiere Python 3.10 o superior instalado con la opción "Add python.exe to PATH".
Usa solo la librería estándar: corre con el Python del sistema, antes de que exista .venv.

Uso, desde cualquier carpeta:
    python iniciar.py                  # Windows también: py iniciar.py, o doble clic en iniciar.bat
    python iniciar.py --puerto 8001
    python iniciar.py --recargar       # reinicia la API al guardar cambios en el código
    python iniciar.py --abrir          # abre el portal en el navegador
    python iniciar.py --reinstalar     # vuelve a instalar las dependencias
"""

import argparse
import hashlib
import os
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import venv
import webbrowser
from pathlib import Path

BACKEND = Path(__file__).resolve().parent
VENV = BACKEND / ".venv"
REQUIREMENTS = BACKEND / "requirements.txt"
ENV_FILE, ENV_EXAMPLE = BACKEND / ".env", BACKEND / ".env.example"
MARCA_DEPENDENCIAS = VENV / ".requirements.sha256"  # huella de la última instalación
VERSION_MINIMA = (3, 10)
WINDOWS = os.name == "nt"


def paso(texto: str) -> None:
    print(f"\n==> {texto}", flush=True)


def salir(texto: str) -> None:
    print(f"\nERROR: {texto}", file=sys.stderr)
    sys.exit(1)


def python_venv() -> Path:
    return VENV / ("Scripts/python.exe" if WINDOWS else "bin/python")


def correr(*args, **kwargs) -> None:
    resultado = subprocess.run([str(a) for a in args], cwd=BACKEND, **kwargs)
    if resultado.returncode != 0:
        salir(f"falló: {' '.join(str(a) for a in args)}")


def revisar_python() -> None:
    if sys.version_info < VERSION_MINIMA:
        salir(
            f"se necesita Python {VERSION_MINIMA[0]}.{VERSION_MINIMA[1]} o superior y este es {sys.version.split()[0]}.\n"
            "Instálalo desde https://www.python.org/downloads/ y marca \"Add python.exe to PATH\"."
        )
    print(f"Python {sys.version.split()[0]} ({sys.executable})")


def crear_entorno() -> None:
    if python_venv().exists():
        print(f"Ya existe: {VENV}")
        return
    if VENV.exists():  # carpeta incompleta (por ejemplo, de otro sistema operativo)
        print("El entorno virtual está incompleto: se crea de nuevo.")
        shutil.rmtree(VENV)
    print(f"Creando {VENV} ...")
    try:
        venv.create(VENV, with_pip=True)
    except Exception as e:
        salir(
            f"no se pudo crear el entorno virtual ({e}).\n"
            "En Ubuntu o Debian instala el paquete: sudo apt install python3-venv"
        )


def instalar_dependencias(forzar: bool) -> None:
    huella = hashlib.sha256(REQUIREMENTS.read_bytes()).hexdigest()
    if not forzar and MARCA_DEPENDENCIAS.exists() and MARCA_DEPENDENCIAS.read_text().strip() == huella:
        print("Las dependencias ya están al día (use --reinstalar para forzar).")
        return
    correr(python_venv(), "-m", "pip", "install", "--upgrade", "pip", "--quiet")
    correr(python_venv(), "-m", "pip", "install", "-r", REQUIREMENTS)
    MARCA_DEPENDENCIAS.write_text(huella)


def preparar_env() -> None:
    if not ENV_FILE.exists():
        if not ENV_EXAMPLE.exists():
            salir(f"no existe {ENV_EXAMPLE}")
        shutil.copyfile(ENV_EXAMPLE, ENV_FILE)
        print(f"Creado {ENV_FILE} desde .env.example")
    lineas = ENV_FILE.read_text(encoding="utf-8").splitlines()
    valores = dict(l.split("=", 1) for l in lineas if "=" in l and not l.lstrip().startswith("#"))
    if not valores.get("SECRET_KEY", "").strip():
        clave = f"SECRET_KEY={secrets.token_urlsafe(32)}"
        lineas = [clave if l.startswith("SECRET_KEY=") else l for l in lineas]
        if clave not in lineas:
            lineas.append(clave)
        ENV_FILE.write_text("\n".join(lineas) + "\n", encoding="utf-8")
        print("SECRET_KEY generada en .env (es solo suya: no la comparta).")
    else:
        print("El archivo .env ya tiene SECRET_KEY.")
    if not valores.get("GEMINI_API_KEY", "").strip():
        print("Aviso: GEMINI_API_KEY está vacía en .env. Todo funciona, pero sin sugerencias de Gemini.")


def preparar_base() -> None:
    correr(python_venv(), "init_db.py", "--prepare")


def puerto_libre(puerto: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(("127.0.0.1", puerto)) != 0


def abrir_cuando_responda(url: str) -> None:
    def esperar():
        for _ in range(60):
            if not puerto_libre(int(url.rsplit(":", 1)[1].split("/")[0])):
                webbrowser.open(url)
                return
            time.sleep(0.5)

    threading.Thread(target=esperar, daemon=True).start()


def levantar_api(puerto: int, recargar: bool, abrir: bool) -> None:
    if not puerto_libre(puerto):
        salir(f"el puerto {puerto} ya está en uso (¿la API ya está corriendo?). Use --puerto 8001")
    url = f"http://127.0.0.1:{puerto}"
    print(f"Portal de clientes:     {url}/")
    print(f"Portal administrativo:  {url}/carsystem-admin.html")
    print(f"Documentación de la API: {url}/docs")
    print("Detener: Ctrl+C\n", flush=True)
    if abrir:
        abrir_cuando_responda(url + "/")
    comando = [str(python_venv()), "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(puerto)]
    if recargar:
        comando.append("--reload")
    try:
        sys.exit(subprocess.run(comando, cwd=BACKEND).returncode)
    except KeyboardInterrupt:
        print("\nAPI detenida.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--puerto", type=int, default=8000, help="puerto de la API (por defecto 8000)")
    parser.add_argument("--recargar", action="store_true", help="reinicia la API al guardar cambios (desarrollo)")
    parser.add_argument("--abrir", action="store_true", help="abre el portal en el navegador")
    parser.add_argument("--reinstalar", action="store_true", help="vuelve a instalar las dependencias")
    args = parser.parse_args()

    paso("1/5 Python")
    revisar_python()
    paso("2/5 Entorno virtual")
    crear_entorno()
    paso("3/5 Dependencias")
    instalar_dependencias(args.reinstalar)
    paso("4/5 Configuración (.env)")
    preparar_env()
    paso("5/5 Base de datos")
    preparar_base()
    paso("API")
    levantar_api(args.puerto, args.recargar, args.abrir)


if __name__ == "__main__":
    main()
