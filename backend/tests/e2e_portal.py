"""Prueba de punta a punta: API real + Chrome sin ventana manejado por CDP, como lo usaría el jurado.

Crea una base desechable y una contraseña temporal para el asesor de prueba: no toca data/carsystem.db.
Sin --correo-real no envía correos (SMTP vacío). Con --correo-real envía UNA cotización a la propia
cuenta del equipo (SMTP_USER de backend/.env), para comprobar el correo de verdad.
Necesita Google Chrome. Desde la raíz del repositorio (Windows):

  backend/.venv/Scripts/python -I backend/tests/e2e_portal.py backend docs/evidencias/solicitud-automatica <carpeta temporal> [--correo-real]
"""

import asyncio
import base64
import json
import os
import secrets
import socket
import sqlite3
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import websockets
from dotenv import dotenv_values

sys.stdout.reconfigure(encoding="utf-8")
BACKEND, SALIDA, TRABAJO = (Path(a).resolve() for a in sys.argv[1:4])
CORREO_REAL = "--correo-real" in sys.argv[4:]
SALIDA.mkdir(parents=True, exist_ok=True)
TRABAJO.mkdir(parents=True, exist_ok=True)
DB = TRABAJO / "e2e.db"


def puerto_libre() -> int:
    # Cada corrida usa puertos nuevos: Chrome y la API de una corrida anterior pueden tardar en soltarlos.
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


PUERTO, CDP = puerto_libre(), puerto_libre()
BASE = f"http://127.0.0.1:{PUERTO}"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
PY = str(BACKEND / ".venv" / "Scripts" / "python.exe")
log = []


def anotar(texto):
    print(texto)
    log.append(texto)


dotenv = dotenv_values(BACKEND / ".env")
cuenta_equipo = (dotenv.get("SMTP_USER") or "").strip()
if CORREO_REAL and not cuenta_equipo:
    sys.exit("--correo-real necesita SMTP_* en backend/.env")
env = {**os.environ, "DB_PATH": str(DB), "SECRET_KEY": secrets.token_urlsafe(32),
       "MAKE_WEBHOOK_SEGUIMIENTO_URL": "", "MAKE_WEBHOOK_ROAS_URL": "", "GEMINI_API_KEY": "",
       "MAKE_LOG": str(TRABAJO / "make.jsonl"), "ASISTENTE_LOG": str(TRABAJO / "asistente.jsonl")}
if not CORREO_REAL:
    env.update({"SMTP_HOST": "", "SMTP_USER": "", "SMTP_PASSWORD": ""})
for f in TRABAJO.glob("e2e.db*"):
    f.unlink()

clave = secrets.token_urlsafe(12)  # contraseña temporal del asesor, solo en esta base desechable
subprocess.run([PY, "-c", "import init_db; init_db.create_database()"], cwd=BACKEND, env=env, check=True, capture_output=True)
subprocess.run([PY, "-c", f"from security import hash_password; from users import set_password_hash; set_password_hash('asesor1@carsystem.co', hash_password({clave!r}))"],
               cwd=BACKEND, env=env, check=True)
# El registro de la API va a un archivo: con una tubería sin leer, el servidor se bloquea al llenarla.
registro_api = open(TRABAJO / "api.log", "w", encoding="utf-8")
api = subprocess.Popen([PY, "-m", "uvicorn", "main:app", "--port", str(PUERTO)], cwd=BACKEND, env=env,
                       stdout=registro_api, stderr=subprocess.STDOUT)
chrome = subprocess.Popen([CHROME, "--headless=new", f"--remote-debugging-port={CDP}", f"--user-data-dir={TRABAJO / 'chrome'}",
                           "--no-first-run", "--window-size=1280,900", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def esperar(url, segundos=40):
    fin = time.time() + segundos
    while time.time() < fin:
        try:
            return urllib.request.urlopen(url, timeout=2).read()
        except Exception:
            time.sleep(0.3)
    raise RuntimeError(f"no responde {url}")


def consulta(sql, *args):
    with sqlite3.connect(DB) as c:
        return c.execute(sql, args).fetchall()


def llamar(metodo, ruta, token=None, cuerpo=None):
    req = urllib.request.Request(BASE + ruta, method=metodo, data=json.dumps(cuerpo).encode() if cuerpo is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null")


class Pagina:
    def __init__(self, ws):
        self.ws, self.n, self.errores = ws, 0, []

    async def cmd(self, metodo, **params):
        self.n += 1
        mi = self.n
        await self.ws.send(json.dumps({"id": mi, "method": metodo, "params": params}))
        while True:
            m = json.loads(await self.ws.recv())
            if m.get("method") == "Runtime.exceptionThrown":
                self.errores.append(m["params"]["exceptionDetails"].get("exception", {}).get("description", "excepción"))
            elif m.get("method") == "Runtime.consoleAPICalled" and m["params"]["type"] == "error":
                self.errores.append(" ".join(str(a.get("value", a.get("description", ""))) for a in m["params"]["args"]))
            if m.get("id") == mi:
                if "error" in m:
                    raise RuntimeError(m["error"])
                return m["result"]

    async def js(self, expr):
        r = await self.cmd("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True)
        if "exceptionDetails" in r:
            raise RuntimeError(r["exceptionDetails"])
        return r["result"].get("value")

    async def ir(self, url, espera=3.0):
        await self.cmd("Page.navigate", url=url)
        await asyncio.sleep(espera)

    async def foto(self, nombre):
        r = await self.cmd("Page.captureScreenshot", format="png")
        (SALIDA / nombre).write_bytes(base64.b64decode(r["data"]))
        anotar(f"  captura: {nombre}")


LLENAR = """(async () => {
  const f = document.querySelector('#modal:not([hidden]) form.form'); if (!f) return 'sin formulario';
  const set = (n, v) => { n.value = v; n.dispatchEvent(new Event('input', {bubbles: true})); n.dispatchEvent(new Event('change', {bubbles: true})); };
  set(f.querySelector('select[aria-label=Repuesto]'), %(sku)s);
  set(f.querySelector('input[aria-label=Cantidad]'), %(cant)s);
  set(f.querySelector('input[placeholder="Marca, modelo y año"]'), 'Mazda 3 2018');
  set(f.querySelector('input[autocomplete=name]'), %(nombre)s);
  set([...f.querySelectorAll('select')].find((s) => !s.getAttribute('aria-label')), %(tipo)s);
  set(f.querySelector('input[placeholder="Celular o correo"]'), %(contacto)s);
  f.querySelector('input[type=checkbox]').checked = %(ok)s;
  f.requestSubmit(); await new Promise((r) => setTimeout(r, 2500));
  return document.querySelector('#modal').innerText;
})()"""


def llenar(**k):
    return LLENAR % {c: json.dumps(v) for c, v in k.items()}


def una_linea(texto):
    return " | ".join(l.strip() for l in texto.splitlines() if l.strip())


async def main():
    esperar(f"{BASE}/api/catalogo")
    esperar(f"http://127.0.0.1:{CDP}/json/version")
    pestana = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{CDP}/json/list").read())[0]
    async with websockets.connect(pestana["webSocketDebuggerUrl"], max_size=50_000_000) as ws:
        p = Pagina(ws)
        await p.cmd("Runtime.enable")
        await p.cmd("Page.enable")
        await p.cmd("Emulation.setDeviceMetricsOverride", width=1280, height=900, deviceScaleFactor=1, mobile=False)

        anotar("1. Portal sin campaña: carga el catálogo desde la API")
        await p.ir(BASE + "/")
        anotar(f"  referencias en el catálogo: {await p.js('state.products.length')}")

        anotar("2. Enlace ?c=IG-CMP06: el formulario se abre solo y muestra la campaña (prueba 1 del jurado)")
        await p.ir(BASE + "/?c=IG-CMP06", 4)
        texto = await p.js("document.querySelector('#modal:not([hidden]) form.form') ? document.querySelector('#modal').innerText : ''")
        anotar(f"  muestra 'Campaña: IG-CMP06': {'Campaña: IG-CMP06' in texto}")
        await p.foto("E2E-01-formulario-campana-IG-CMP06.png")

        contacto = cuenta_equipo if CORREO_REAL else "cliente@prueba.local"
        anotar("3. Con existencias (FI-601 × 2): respuesta automática con precio y vigencia"
               + (" y correo real a la cuenta del equipo" if CORREO_REAL else " (SMTP desactivado en esta corrida)"))
        r = await p.js(llenar(nombre="Cliente Prueba Jurado", tipo="Particular", sku="FI-601", cant=2, contacto=contacto, ok=True))
        anotar("  modal: " + una_linea(r).replace(contacto, "<correo>"))
        await p.foto("E2E-02-respuesta-automatica.png")

        anotar("4. Sin existencias (EL-402 × 50): va a la bandeja del asesor")
        await p.js("closeModal(); requestQuote(); 1")
        r = await p.js(llenar(nombre="Taller Prueba", tipo="Taller", sku="EL-402", cant=50, contacto="300 000 0000", ok=True))
        anotar("  modal: " + una_linea(r))
        await p.foto("E2E-03-sin-existencias-bandeja.png")

        anotar("5. Sin autorizar la Ley 1581: el navegador no envía el formulario")
        await p.js("closeModal(); requestQuote(); 1")
        antes = consulta("SELECT COUNT(*) FROM solicitudes")[0][0]
        await p.js(llenar(nombre="Sin Autorizar", tipo="Particular", sku="FI-601", cant=1, contacto="300 000 0000", ok=False))
        despues = consulta("SELECT COUNT(*) FROM solicitudes")[0][0]
        anotar(f"  solicitudes antes {antes}, después {despues}: {'no se guardó' if antes == despues else 'SE GUARDÓ'}")

        anotar("6. Código inventado (?c=XX-CMP99): no se atribuye")
        await p.js("sessionStorage.clear(); 1")
        await p.ir(BASE + "/?c=XX-CMP99")
        anotar(f"  abre el formulario de campaña: {await p.js('!!document.querySelector(\"#modal:not([hidden]) form.form\")')} (esperado: false)")

        anotar("7. Bandeja del asesor en el portal administrativo")
        await p.ir(BASE + "/carsystem-admin.html", 2)
        await p.js(f"CarsystemSession.login('asesor1@carsystem.co', {json.dumps(clave)}).then(() => 1)")
        token = await p.js("CarsystemSession.token()")
        await p.js("location.reload(); 1")
        bandeja = ""
        for _ in range(40):  # la bandeja carga sus tablas desde la API: esperar a que aparezcan las solicitudes
            await asyncio.sleep(0.5)
            bandeja = await p.js("document.querySelector('#inbox') ? document.querySelector('#inbox').innerText : ''") or ""
            if "Taller Prueba" in bandeja:
                break
        anotar("  bandeja: " + una_linea(bandeja)[:400])
        await p.foto("E2E-04-bandeja-asesor.png")
        anotar(f"Errores de JavaScript en la consola: {len(p.errores)}")
        for e in p.errores:
            anotar("  " + e[:300])
        await p.ir("about:blank", 1)  # la bandeja sigue consultando la API en segundo plano: cerrarla antes del paso 8

    anotar("8. Cierre por la API con el usuario asesor (componente 5)")
    sol = {estado: sid for sid, estado in consulta("SELECT solicitud_id, estado FROM solicitudes")}
    stock_antes = consulta("SELECT stock_fisico FROM inventario WHERE sku = 'FI-601'")[0][0]
    c, d = llamar("PATCH", f"/api/solicitudes/{sol['abierta']}", token, {"estado": "perdida"})
    anotar(f"  perdida sin motivo -> HTTP {c}: {d.get('detail') if isinstance(d, dict) else d}")
    c, _ = llamar("PATCH", f"/api/solicitudes/{sol['abierta']}", token, {"estado": "perdida", "motivo": "Sin existencias"})
    anotar(f"  perdida con motivo -> HTTP {c}")
    c, _ = llamar("PATCH", f"/api/solicitudes/{sol['cotizada']}", token, {"estado": "ganada", "motivo": "Compró en mostrador"})
    stock_despues = consulta("SELECT stock_fisico FROM inventario WHERE sku = 'FI-601'")[0][0]
    anotar(f"  ganada -> HTTP {c}; conteo físico de FI-601: {stock_antes} -> {stock_despues}")

    anotar("9. Tablero: embudo por campaña y tiempo de respuesta (por la API)")
    c, embudo = llamar("GET", "/api/views/v_embudo_campana", token)
    anotar(f"  v_embudo_campana -> HTTP {c} (el asesor no ve el tablero de marketing)")
    with sqlite3.connect(DB) as conn:
        for fila in conn.execute("SELECT * FROM v_embudo_campana"):
            anotar(f"  embudo {fila}  (codigo, solicitudes, cotizadas, ventas, perdidas, ingresos)")
        for fila in conn.execute("SELECT * FROM v_tiempo_respuesta WHERE cotizacion_id LIKE 'S-%'"):
            anotar(f"  tiempo de respuesta del MVP {fila}")
        anotar(f"  filas en v_tiempo_respuesta: {conn.execute('SELECT COUNT(*) FROM v_tiempo_respuesta').fetchone()[0]} (96 históricas + las del MVP)")

    if CORREO_REAL:
        time.sleep(6)
    anotar("10. Lo que quedó en la base")
    for fila in consulta("SELECT solicitud_id, cliente_nombre, tipo_cliente, canal, codigo_campana, sku, cantidad, estado, motivo FROM solicitudes"):
        anotar(f"  solicitud {fila}")
    for fila in consulta("SELECT solicitud_id, tipo, precio_calculado, vigencia_hasta, enviada_en, segundos_respuesta, correo_estado FROM respuestas"):
        anotar(f"  respuesta {fila}")


try:
    asyncio.run(main())
finally:
    chrome.terminate()
    api.terminate()
    api.wait(timeout=10)
    registro_api.close()
    salida_api = (TRABAJO / "api.log").read_text(encoding="utf-8", errors="replace")
    errores_api = [l for l in salida_api.splitlines() if "Traceback" in l or " 500 " in l or "ERROR" in l]
    anotar(f"Errores en el registro de la API: {len(errores_api)}")
    for l in errores_api:
        anotar("  " + l)
    nombre = "e2e_portal_resultado" + ("_correo_real" if CORREO_REAL else "") + ".txt"
    (SALIDA / nombre).write_text("\n".join(log) + "\n", encoding="utf-8")
