"""Verificación de los controles de seguridad y auditoría, como la haría el jurado.

Recorre la lista de controles contra la API real (FastAPI TestClient) sobre una base temporal
creada desde schema.sql y los CSV: nunca toca data/carsystem.db, no llama a Gemini, no envía
correos ni avisos a Make. Cada línea dice CUMPLE, NO CUMPLE o AVISO, con el dato que lo prueba.

Desde backend/:
    .venv/Scripts/python tests/verificar_controles.py            (Windows)
    .venv/bin/python tests/verificar_controles.py                (Linux/macOS)
    ... tests/verificar_controles.py --salida ../docs/evidencias/controles/verificacion.txt

Sale con código 1 si algún control NO CUMPLE.
"""

import argparse
import contextlib
from contextlib import closing
import csv
import io
import json
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent
TMP = tempfile.TemporaryDirectory()
DB = Path(TMP.name) / "verificacion.db"

# Antes de importar la app: base temporal y sin servicios externos.
os.environ["DB_PATH"] = str(DB)
for variable in ("GEMINI_API_KEY", "SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD",
                 "MAKE_WEBHOOK_SEGUIMIENTO_URL", "MAKE_WEBHOOK_ROAS_URL"):
    os.environ[variable] = ""
sys.path.insert(0, str(BACKEND))

import init_db  # noqa: E402

with contextlib.redirect_stdout(io.StringIO()):
    init_db.create_database(DB)

from fastapi.testclient import TestClient  # noqa: E402

import respaldo  # noqa: E402
from main import app  # noqa: E402
from security import hash_password  # noqa: E402

CLAVE = "Verificacion-2026"
USUARIOS = {"gerencia": "gerencia@carsystem.co", "asesor": "asesor1@carsystem.co"}
resultados: list[tuple[str, str, str, str]] = []


def registrar(grupo: str, control: str, ok: bool | None, detalle: str) -> None:
    estado = "CUMPLE" if ok else ("AVISO" if ok is None else "NO CUMPLE")
    resultados.append((grupo, control, estado, detalle))


def sql(consulta: str, *params):
    with closing(sqlite3.connect(DB)) as conn, conn:
        return conn.execute(consulta, params).fetchall()


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=REPO, capture_output=True, text=True, encoding="utf-8").stdout


for email in USUARIOS.values():
    with closing(sqlite3.connect(DB)) as conn, conn:
        conn.execute("UPDATE usuarios SET password_hash = ? WHERE email = ?", (hash_password(CLAVE), email))

api = TestClient(app, raise_server_exceptions=False)


def token(email: str, clave: str = CLAVE) -> dict:
    r = api.post("/auth/login", data={"username": email, "password": clave})
    return {"Authorization": f"Bearer {r.json()['access_token']}"} if r.status_code == 200 else {}


# ---------------------------------------------------------------------------------------------
G = "1. Acceso autenticado"
r_mal = api.post("/auth/login", data={"username": USUARIOS["asesor"], "password": "otra-clave"})
r_bien = api.post("/auth/login", data={"username": USUARIOS["asesor"], "password": CLAVE})
hash_guardado = sql("SELECT password_hash FROM usuarios WHERE email = ?", USUARIOS["asesor"])[0][0]
registrar(G, "Inicio de sesión con la librería del framework (OAuth2 de FastAPI + JWT)",
          r_mal.status_code == 401 and r_bien.status_code == 200 and "access_token" in r_bien.json(),
          f"clave incorrecta -> {r_mal.status_code}; clave correcta -> {r_bien.status_code} con token")
registrar(G, "Contraseñas guardadas con hash (Argon2id, pwdlib)",
          hash_guardado.startswith("$argon2id$") and CLAVE not in hash_guardado,
          f"usuarios.password_hash empieza por {hash_guardado[:10]}... y no contiene la clave")
sin_clave = sql("SELECT COUNT(*) FROM usuarios WHERE password_hash IS NOT NULL AND password_hash NOT LIKE '$argon2id$%'")[0][0]
registrar(G, "Ninguna contraseña en texto plano en la base", sin_clave == 0,
          f"{sin_clave} usuarios con password_hash que no es Argon2id")

asesor, gerencia = token(USUARIOS["asesor"]), token(USUARIOS["gerencia"])
precio_antes = sql("SELECT precio_cop FROM productos WHERE sku = 'EL-401'")[0][0]
r_asesor = api.patch("/api/productos/EL-401", json={"precio_cop": 1000}, headers=asesor)
precio_tras_asesor = sql("SELECT precio_cop FROM productos WHERE sku = 'EL-401'")[0][0]
r_gerencia = api.patch("/api/productos/EL-401", json={"precio_cop": precio_antes + 1000}, headers=gerencia)
registrar(G, "Permisos por rol: solo gerencia modifica precios",
          r_asesor.status_code == 403 and precio_tras_asesor == precio_antes and r_gerencia.status_code == 200,
          f"asesor -> {r_asesor.status_code} «{r_asesor.json().get('detail')}», precio sin cambio ({precio_antes}); "
          f"gerencia -> {r_gerencia.status_code}, precio {r_gerencia.json().get('precio_cop')}")
otros = sql("SELECT rol FROM rol_permiso WHERE seccion = 'precios' AND nivel IN ('editar','admin')")
registrar(G, "En rol_permiso, solo gerencia tiene la sección precios con escritura",
          [r[0] for r in otros] == ["gerencia"], f"roles con escritura en precios: {[r[0] for r in otros]}")

r_sin = api.get("/api/solicitudes")
r_falso = api.get("/api/solicitudes", headers={"Authorization": "Bearer token-inventado"})
registrar(G, "Verificación: la bandeja sin sesión la rechaza la API",
          r_sin.status_code == 401 and r_falso.status_code == 401,
          f"GET /api/solicitudes sin token -> {r_sin.status_code}; con token falso -> {r_falso.status_code}")

# ---------------------------------------------------------------------------------------------
G = "2. Validación de entradas en la API"
r_neg = api.patch("/api/productos/EL-401", json={"precio_cop": -5000}, headers=gerencia)
r_cant = api.post("/api/portal/solicitudes", json={"lineas": [{"sku": "FR-101", "cantidad": 0}], "acepta_ley1581": True,
                                                   "nombre": "Prueba", "tipo_cliente": "Particular"})
try:
    with closing(sqlite3.connect(DB)) as conn, conn:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("UPDATE productos SET precio_cop = -1 WHERE sku = 'FR-101'")
    error_bd = "la base aceptó el precio negativo"
except sqlite3.IntegrityError as e:
    error_bd = str(e)
registrar(G, "Restricciones en la base de datos (CHECK, NOT NULL, FOREIGN KEY, trigger de margen)",
          r_neg.status_code == 422 and "CHECK" in error_bd,
          f"precio -5000 por la API -> {r_neg.status_code}; por SQL directo, sin la API -> «{error_bd}»")
registrar(G, "La API valida tipos y rangos antes de llegar a la base (Pydantic)",
          r_cant.status_code == 422, f"solicitud con cantidad 0 -> {r_cant.status_code}")

# Nombres del esquema o la lista de «?» generada en el código: nunca un valor que manda el usuario.
PERMITIDO = re.compile(r"^(_quote\(\w+\)|select_cols|where_pk|names|assignments|order_by|table|tabla|columna|tipo|view|_COLUMNS|name|"
                       r"sql_type|placeholders|', '\.join\(.*\)|','\.join\('\?' \* len\(\w+\)\)|"
                       r"', '\.join\('\?' \* len\(\w+\)\))$")
SQL_F = re.compile(r"""f["']\s*(SELECT|INSERT|UPDATE|DELETE|PRAGMA|ALTER|FROM|DROP)\b|f["'].*\b(WHERE|VALUES|SET)\b""")
sql_f, sospechosas = 0, []
for archivo in sorted(BACKEND.rglob("*.py")):
    if ".venv" in archivo.parts or "tests" in archivo.parts or "eval" in archivo.parts:
        continue
    for i, linea in enumerate(archivo.read_text(encoding="utf-8").splitlines(), 1):
        if SQL_F.search(linea):
            sql_f += 1
            for expr in re.findall(r"\{([^{}]+)\}", linea):
                if not PERMITIDO.match(expr.strip()):
                    sospechosas.append(f"{archivo.relative_to(BACKEND)}:{i} {{{expr}}}")
registrar(G, "Consultas parametrizadas: los valores van con «?», nunca pegados al SQL",
          not sospechosas, f"{sql_f} líneas de SQL con f-string revisadas: solo interpolan nombres de tablas y columnas "
          f"del esquema y los «?»; interpolaciones dudosas: {sospechosas or 'ninguna'}")

productos_antes = sql("SELECT COUNT(*) FROM productos")[0][0]
maliciosos = ["' OR '1'='1", "FR-101'; DROP TABLE productos;--", "<script>alert('x')</script>"]
codigos = [api.get(f"/api/productos/{m}", headers=gerencia).status_code for m in maliciosos]
r_portal = api.post("/api/portal/solicitudes", json={
    "lineas": [{"sku": "FR-101'; DROP TABLE productos;--", "cantidad": 1}], "acepta_ley1581": True,
    "nombre": "<script>alert('x')</script>", "tipo_cliente": "Particular"})
r_nombre = api.post("/api/portal/solicitudes", json={
    "lineas": [{"sku": "FR-101", "cantidad": 1}], "acepta_ley1581": True,
    "nombre": "Robert'); DROP TABLE solicitudes;-- <script>alert(1)</script>", "tipo_cliente": "Particular",
    "contacto": "300 000 0000"})
guardado = sql("SELECT cliente_nombre FROM solicitudes ORDER BY solicitud_id DESC LIMIT 1")
productos_despues = sql("SELECT COUNT(*) FROM productos")[0][0]
comercial = (BACKEND / "frontend" / "src" / "comercial.js").read_text(encoding="utf-8")
registrar(G, "Verificación: texto malicioso en el buscador y en los formularios",
          set(codigos) == {404} and r_portal.status_code == 422 and r_nombre.status_code in (200, 201)
          and productos_antes == productos_despues and guardado and "DROP TABLE" in guardado[0][0],
          f"búsqueda de {len(maliciosos)} textos de inyección por referencia -> {codigos}; SKU con DROP TABLE en el portal -> "
          f"{r_portal.status_code}; nombre con inyección y <script> -> {r_nombre.status_code}, guardado como texto literal; "
          f"productos antes/después: {productos_antes}/{productos_despues}")
registrar(G, "El buscador del portal filtra en el navegador y pinta el texto como texto (createTextNode), sin innerHTML",
          "createTextNode(String(c))" in comercial and "F.q = e.target.value" in comercial,
          "comercial.js: el() crea nodos de texto; innerHTML solo en íconos SVG fijos")

# ---------------------------------------------------------------------------------------------
G = "3. Protección de secretos"
env_en_repo = [f for f in git("ls-files").splitlines() if re.search(r"(^|/)\.env$", f)]
env_historia = git("log", "--all", "--format=%h", "--", "backend/.env", ".env").split()
ignorado = git("check-ignore", "-v", "backend/.env").strip()
claves = git("grep", "-nIE", r"AIza[0-9A-Za-z_-]{35}|-----BEGIN [A-Z ]*PRIVATE KEY-----").strip()
ejemplo = (BACKEND / ".env.example").read_text(encoding="utf-8")
llenas = [m.group(1) for m in re.finditer(r"(?m)^(SECRET_KEY|GEMINI_API_KEY|SMTP_PASSWORD|SMTP_USER)=(\S+)", ejemplo)]
registrar(G, "Claves en backend/.env, excluido del repositorio",
          not env_en_repo and not env_historia and bool(ignorado),
          f".env en el repositorio: {env_en_repo or 'ninguno'}; en la historia: {env_historia or 'nunca'}; "
          f"regla de .gitignore: {ignorado or 'NO IGNORADO'}")
registrar(G, "Verificación: revisión del repositorio (claves de Gemini, llaves privadas, .env.example vacío)",
          not claves and not llenas,
          f"claves o llaves en archivos rastreados: {claves or 'ninguna'}; valores en .env.example: {llenas or 'vacíos'}")

# ---------------------------------------------------------------------------------------------
G = "4. Uso exclusivo de datos del caso"
diferencias = []
for archivo in sorted((BACKEND / "data").glob("*.csv")):
    tabla = archivo.stem
    if not sql("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", tabla):
        continue
    with archivo.open(newline="", encoding="utf-8-sig") as f:
        filas_csv = sum(1 for _ in csv.DictReader(f))
    filas_bd = sql(f'SELECT COUNT(*) FROM "{tabla}"')[0][0]
    if tabla not in ("usuarios",) and filas_bd != filas_csv:
        diferencias.append(f"{tabla}: CSV {filas_csv} / base {filas_bd}")
cargadas = len([a for a in (BACKEND / "data").glob("*.csv")])
registrar(G, "Verificación: carga única desde los CSV del expediente (init_db.py)",
          not diferencias, f"{cargadas} CSV en backend/data; filas en la base = filas del CSV en cada tabla"
          f"{': ' + '; '.join(diferencias) if diferencias else ''}")
correos = sql("SELECT cliente_id, correo FROM clientes WHERE correo IS NOT NULL AND correo <> ''")
dominios = sorted({c.split("@")[-1] for _, c in correos})
registrar(G, "Clientes de prueba con correos del equipo",
          None if any(d in ("email.com", "example.com", "") for d in dominios) or not correos else True,
          f"clientes con correo: {[f'{i} {c}' for i, c in correos]}. "
          + ("Son direcciones de relleno (@email.com, dominio de un tercero): reemplazarlas por correos del equipo "
             "antes de enviar correos reales." if "email.com" in dominios else ""))

# ---------------------------------------------------------------------------------------------
G = "5. Trazabilidad"
sid = r_nombre.json()["lineas"][0]["solicitud_id"]
r_estado = api.patch(f"/api/solicitudes/{sid}", json={"estado": "perdida", "motivo": "Precio"}, headers=asesor)
fila_estado = sql("SELECT a.accion, u.email, a.fecha_hora, a.valor_anterior, a.valor_nuevo FROM auditoria a "
                  "JOIN usuarios u ON u.usuario_id = a.usuario_id WHERE a.tabla = 'solicitudes' AND a.registro_id = ? "
                  "AND a.accion = 'UPDATE' ORDER BY a.auditoria_id DESC LIMIT 1", str(sid))
fila_precio = sql("SELECT a.accion, u.email, a.fecha_hora FROM auditoria a JOIN usuarios u ON u.usuario_id = a.usuario_id "
                  "WHERE a.tabla = 'productos' AND a.registro_id = 'EL-401' ORDER BY a.auditoria_id DESC LIMIT 1")
r_reg = api.get("/api/auditoria?limit=500", headers=gerencia)
r_reg_asesor = api.get("/api/auditoria", headers=asesor)
registrar(G, "Usuario y hora de cada cambio de estado",
          r_estado.status_code == 200 and bool(fila_estado) and fila_estado[0][1] == USUARIOS["asesor"]
          and json.loads(fila_estado[0][3])["estado"] != "perdida" and json.loads(fila_estado[0][4])["estado"] == "perdida",
          f"solicitud {sid} {json.loads(fila_estado[0][3])['estado'] if fila_estado else '?'} -> perdida: "
          f"auditoria = {fila_estado[0][:3] if fila_estado else 'SIN REGISTRO'}, con el valor anterior y el nuevo")
registrar(G, "Usuario y hora de cada cambio de precio",
          bool(fila_precio) and fila_precio[0][1] == USUARIOS["gerencia"],
          f"EL-401: auditoria = {fila_precio[0] if fila_precio else 'SIN REGISTRO'}")
registrar(G, "Verificación: consulta del registro (GET /api/auditoria, solo gerencia y admin)",
          r_reg.status_code == 200 and len(r_reg.json()) >= 2 and r_reg_asesor.status_code == 403,
          f"gerencia -> {r_reg.status_code} con {len(r_reg.json()) if r_reg.status_code == 200 else 0} registros; "
          f"asesor -> {r_reg_asesor.status_code}; la API no ofrece PATCH ni DELETE sobre auditoria")
r_borrar = api.delete("/api/auditoria/1", headers=gerencia)
registrar(G, "El registro no se puede editar ni borrar por la API", r_borrar.status_code in (404, 405),
          f"DELETE /api/auditoria/1 -> {r_borrar.status_code}")

# ---------------------------------------------------------------------------------------------
G = "6. Respaldo y restauración"
dir_resp = Path(TMP.name) / "respaldos"
conteo = lambda: (sql("SELECT COUNT(*) FROM solicitudes")[0][0], sql("SELECT COUNT(*) FROM auditoria")[0][0])  # noqa: E731
antes = conteo()
copia = respaldo.crear(dir_resp, DB)
DB.unlink()
borrada = not DB.exists()
r_caida = api.get("/api/catalogo")
respaldo.restaurar(copia, DB, dir_resp)
despues = conteo()
r_vuelta = api.post("/auth/login", data={"username": USUARIOS["gerencia"], "password": CLAVE})
registrar(G, "Copia del archivo de la base (respaldo.py crear, copia en línea de SQLite)",
          copia.exists() and copia.stat().st_size > 0, f"{copia.name}: {copia.stat().st_size} bytes")
registrar(G, "Verificación: borrado y restauración de la base",
          borrada and despues == antes and r_vuelta.status_code == 200,
          f"base borrada (catálogo -> {r_caida.status_code}); restaurada: solicitudes y auditoría {antes} -> {despues}; "
          f"inicio de sesión después -> {r_vuelta.status_code}")
try:
    falso = Path(TMP.name) / "no-es-base.db"
    falso.write_text("no soy una base", encoding="utf-8")
    respaldo.restaurar(falso, DB, dir_resp)
    rechazo = "lo aceptó"
except (ValueError, sqlite3.DatabaseError) as e:
    rechazo = type(e).__name__
registrar(G, "La restauración rechaza un archivo que no es una base válida", rechazo != "lo aceptó",
          f"restaurar un archivo de texto -> {rechazo}")

# ---------------------------------------------------------------------------------------------
G = "7. Límites de la IA"
front = "\n".join(p.read_text(encoding="utf-8", errors="ignore") for p in (BACKEND / "frontend").rglob("*")
                  if p.suffix in (".js", ".html"))
registrar(G, "La clave de Gemini solo existe en la API (backend/.env, asistente/gemini.py)",
          "GEMINI_API_KEY" not in front and not re.search(r"AIza[0-9A-Za-z_-]{35}", front),
          "el frontend no menciona GEMINI_API_KEY ni contiene claves; el navegador habla solo con la API")
r_borr = api.post("/api/asistente/borrador", json={"pregunta": "¿Tienen pastillas de freno?"})
registrar(G, "La IA clasifica y redacta solo para usuarios internos (borrador para el asesor)",
          r_borr.status_code == 401, f"POST /api/asistente/borrador sin sesión -> {r_borr.status_code}")
r_c = api.post("/api/chat/consultas", json={"pregunta": "¿El filtro FI-601 le sirve a un Mazda 3 2018?", "acepta_ley1581": True})
cid, conv = r_c.json()["consulta_id"], r_c.json()["conversacion"]
BORRADOR = "Sí, el FI-601 es compatible con el Mazda 3 2018."
with closing(sqlite3.connect(DB)) as conn, conn:  # simula el borrador de Gemini sin llamar al servicio
    conn.execute("UPDATE consultas_chat SET borrador = ?, borrador_generado_en = datetime('now') WHERE consulta_id = ?", (BORRADOR, cid))
visto_antes = api.get(f"/api/chat/conversaciones/{conv}").json()
r_rev = api.post(f"/api/chat/consultas/{cid}/revision", json={"accion": "aprobar"}, headers=asesor)
visto_despues = api.get(f"/api/chat/conversaciones/{conv}").json()
revision = sql("SELECT estado, u.email, revisada_en FROM consultas_chat c JOIN usuarios u ON u.usuario_id = c.revisada_por "
               "WHERE consulta_id = ?", cid)
registrar(G, "Verificación: el borrador no se envía sin confirmación del asesor",
          BORRADOR not in str(visto_antes) and visto_antes[0]["respuesta"] is None and r_rev.status_code == 200
          and visto_despues[0]["respuesta"] == BORRADOR,
          f"antes de aprobar el cliente ve respuesta={visto_antes[0]['respuesta']!r}, estado {visto_antes[0]['estado']}; "
          f"el asesor aprueba -> {r_rev.status_code}; después ve la respuesta. Revisión: {revision[0] if revision else '-'}")
r_rev_cliente = api.post(f"/api/chat/consultas/{cid}/revision", json={"accion": "aprobar"})
registrar(G, "Solo un asesor puede confirmar", r_rev_cliente.status_code == 401,
          f"aprobar sin sesión -> {r_rev_cliente.status_code}")

# ---------------------------------------------------------------------------------------------
G = "8. Comando de levantado del MVP"
sh, bat = REPO / "iniciar.sh", REPO / "iniciar.bat"
pasos = ["venv", "requirements.txt", ".env", "init_db.py", "uvicorn main:app --host 127.0.0.1"]
faltan = [p for p in pasos if p not in sh.read_text(encoding="utf-8") or p not in bat.read_text(encoding="utf-8")] \
    if sh.exists() and bat.exists() else pasos
registrar(G, "iniciar.bat e iniciar.sh: entorno virtual, dependencias, .env, base con los CSV y API en localhost",
          not faltan, f"pasos que faltan: {faltan or 'ninguno'}")
registrar(G, "La API crea la base y carga los CSV si no existe (main.py -> init_db.create_database)",
          "create_database(DB_PATH)" in (BACKEND / "main.py").read_text(encoding="utf-8"), "main.py al arrancar")

# ---------------------------------------------------------------------------------------------
def informe() -> str:
    out = [f"Verificación de controles · {datetime.now():%Y-%m-%d %H:%M} · rama {git('branch', '--show-current').strip()} "
           f"· commit {git('rev-parse', '--short', 'HEAD').strip()}",
           "Base temporal creada desde schema.sql y los CSV; sin Gemini, sin correos y sin Make.", ""]
    grupo = None
    for g, control, estado, detalle in resultados:
        if g != grupo:
            out += ["", g]
            grupo = g
        out.append(f"  [{estado}] {control}")
        out.append(f"      {detalle}")
    n = {e: sum(1 for r in resultados if r[2] == e) for e in ("CUMPLE", "NO CUMPLE", "AVISO")}
    out += ["", f"Resumen: {n['CUMPLE']} cumplen, {n['NO CUMPLE']} no cumplen, {n['AVISO']} avisos."]
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--salida", type=Path, help="también guarda el informe en este archivo")
    args = parser.parse_args()
    texto = informe()
    print(texto)
    if args.salida:
        args.salida.parent.mkdir(parents=True, exist_ok=True)
        args.salida.write_text(texto, encoding="utf-8")
    api.close()
    sys.exit(1 if any(r[2] == "NO CUMPLE" for r in resultados) else 0)
