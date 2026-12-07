#!/usr/bin/env sh
# Arranque de CarSystem en macOS y Linux: ./iniciar.sh [opciones]
# Requiere Python 3.10+ (python3 en el PATH).
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null 2>&1; then
    exec python3 iniciar.py "$@"
elif command -v python >/dev/null 2>&1; then
    exec python iniciar.py "$@"
else
    echo "No se encontró Python 3. Instálelo desde https://www.python.org/downloads/" >&2
    exit 1
fi
