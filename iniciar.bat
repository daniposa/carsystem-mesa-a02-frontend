@echo off
rem Levanta el MVP de Carsystem 360 en http://127.0.0.1:8000 (Windows).
rem 1. Crea el entorno virtual backend\.venv si no existe.
rem 2. Instala las dependencias de backend\requirements.txt.
rem 3. Crea backend\.env desde .env.example con una SECRET_KEY nueva, si no existe.
rem 4. Crea la base y carga los CSV si no existe (init_db.py); si existe, no la toca.
rem 5. Levanta la API, que tambien sirve el portal de clientes y el administrador.
setlocal
cd /d "%~dp0backend"

where py >nul 2>nul && (set "PY=py -3") || (set "PY=python")
%PY% --version >nul 2>nul || (
  echo Falta Python 3. Instalelo con la opcion "Add python.exe to PATH" y vuelva a correr este script.
  pause & exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
  echo Creando el entorno virtual...
  %PY% -m venv .venv || (pause & exit /b 1)
)
echo Instalando dependencias...
".venv\Scripts\python.exe" -m pip install --quiet --disable-pip-version-check -r requirements.txt || (pause & exit /b 1)

if not exist ".env" (
  ".venv\Scripts\python.exe" -c "import pathlib, re, secrets; t = pathlib.Path('.env.example').read_text(encoding='utf-8'); pathlib.Path('.env').write_text(re.sub(r'(?m)^SECRET_KEY=.*$', 'SECRET_KEY=' + secrets.token_urlsafe(32), t), encoding='utf-8')"
  echo Se creo backend\.env con una SECRET_KEY nueva. Agregue ahi GEMINI_API_KEY y SMTP_* si los necesita.
)

if not exist "data\carsystem.db" (
  echo Creando la base y cargando los CSV...
  ".venv\Scripts\python.exe" init_db.py || (pause & exit /b 1)
)

echo MVP en http://127.0.0.1:8000  (administrador: /carsystem-admin.html - API: /docs). Ctrl+C para detener.
".venv\Scripts\python.exe" -m uvicorn main:app --host 127.0.0.1 --port 8000
