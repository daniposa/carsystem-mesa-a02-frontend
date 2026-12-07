#!/usr/bin/env bash
# Levanta el MVP de Carsystem 360 en http://127.0.0.1:8000 (Linux y macOS).
# 1. Crea el entorno virtual backend/.venv si no existe.
# 2. Instala las dependencias de backend/requirements.txt.
# 3. Crea backend/.env desde .env.example con una SECRET_KEY nueva, si no existe.
# 4. Crea la base y carga los CSV si no existe (init_db.py); si existe, no la toca.
# 5. Levanta la API, que también sirve el portal de clientes y el administrador.
set -euo pipefail
cd "$(dirname "$0")/backend"

PY=python3
command -v "$PY" >/dev/null 2>&1 || PY=python
command -v "$PY" >/dev/null 2>&1 || { echo "Falta Python 3. Instálelo y vuelva a correr este script."; exit 1; }

if [ ! -x .venv/bin/python ]; then
  echo "Creando el entorno virtual..."
  "$PY" -m venv .venv
fi
echo "Instalando dependencias..."
.venv/bin/python -m pip install --quiet --disable-pip-version-check -r requirements.txt

if [ ! -f .env ]; then
  cp .env.example .env
  CLAVE=$(.venv/bin/python -c "import secrets; print(secrets.token_urlsafe(32))")
  sed -i.bak "s|^SECRET_KEY=.*|SECRET_KEY=${CLAVE}|" .env && rm -f .env.bak
  echo "Se creó backend/.env con una SECRET_KEY nueva. Agregue ahí GEMINI_API_KEY y SMTP_* si los necesita."
fi

if [ ! -f data/carsystem.db ]; then
  echo "Creando la base y cargando los CSV..."
  .venv/bin/python init_db.py
fi

echo "MVP en http://127.0.0.1:8000  (administrador: /carsystem-admin.html · API: /docs). Ctrl+C para detener."
exec .venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000
