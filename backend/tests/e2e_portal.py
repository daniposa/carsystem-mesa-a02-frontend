"""Prueba de punta a punta del portal: API real + Chrome sin ventana manejado por CDP.

Base desechable y contraseña temporal del asesor solo para la prueba; no toca data/carsystem.db.
Necesita Google Chrome instalado. Desde la raíz del repositorio (Windows):
  backend/.venv/Scripts/python -I backend/tests/e2e_portal.py backend docs/evidencias/solicitud-automatica <carpeta temporal>
"""

import asyncio
import base64
import json
import os
import secrets
import sqlite3
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import websockets

sys.stdout.reconfigure(encoding="utf-8")

BACKEND, SALIDA, TRABAJO = (Path(a) for a in sys.argv[1:4])
SALIDA.mkdir(parents=True, exist_ok=True)
TRABAJO.mkdir(parents=True, exist_ok=True)
DB = TRABAJO / "e2e.db"
PUERTO, CDP = 8765, 9333
BASE = f"http://127.0.0.1:{PUERTO}"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
PY = str(BACKEND / ".venv" / "Scripts" / "python.exe")
log = []


def anotar(texto):
    print(texto)
    log.append(texto)


env = {**os.environ, "DB_PATH": str(DB), "SECRET_KEY": secrets.token_urlsafe(32),
       "SMTP_HOST": "", "SMTP_USER": "", "SMTP_PASSWORD": "", "MAKE_WEBHOOK_SEGUIMIENTO_URL": "",
       "MAKE_WEBHOOK_ROAS_URL": "", "GEMINI_API_KEY": "", "MAKE_LOG": str(TRABAJO / "make.jsonl"),
       "ASISTENTE_LOG": str(TRABAJO / "asistente.jsonl")}
for f in TRABAJO.glob("e2e.db*"):
    f.unlink()

# Contraseña temporal para el asesor de prueba, solo en esta base desechable.
clave = secrets.token_urlsafe(12)
subprocess.run([PY, "-c", "import init_db; init_db.create_database()"], cwd=BACKEND, env=env, check=True, capture_output=True)
subprocess.run([PY, "-c", f"from security import hash_password; from users import set_password_hash; set_password_hash('asesor1@carsystem.co', hash_password({clave!r}))"],
               cwd=BACKEND, env=env, check=True)

api = subprocess.Popen([PY, "-m", "uvicorn", "main:app", "--port", str(PUERTO)], cwd=BACKEND, env=env,
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
chrome = subprocess.Popen([CHROME, "--headless=new", f"--remote-debugging-port={CDP}", f"--user-data-dir={TRABAJO / 'chrome'}",
                           "--no-first-run", "--window-size=1280,900", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def esperar(url, segundos=30):
    fin = time.time() + segundos
    while time.time() < fin:
        try:
            return urllib.request.urlopen(url, timeout=2).read()
        except Exception:
            time.sleep(0.3)
    raise RuntimeError(f"no responde {url}")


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

    async def ir(self, url, espera=2.5):
        await self.cmd("Page.navigate", url=url)
        await asyncio.sleep(espera)

    async def foto(self, nombre):
        r = await self.cmd("Page.captureScreenshot", format="png")
        (SALIDA / nombre).write_bytes(base64.b64decode(r["data"]))
        anotar(f"  captura: {nombre}")


LLENAR = """(async () => {
  const f = document.querySelector('#modal:not([hidden]) form.form'); if (!f) return 'sin formulario';
  const [nombre, vehiculo] = f.querySelectorAll('input:not([type])');
  const [tipo, repuesto] = f.querySelectorAll('select');
  const cant = f.querySelector('input[type=number]'), correo = f.querySelector('input[type=email]'), ok = f.querySelector('input[type=checkbox]');
  nombre.value = %(nombre)s; tipo.value = %(tipo)s; vehiculo.value = 'Mazda 3 2018'; repuesto.value = %(sku)s;
  cant.value = %(cant)s; correo.value = %(correo)s; ok.checked = %(ok)s;
  f.requestSubmit(); await new Promise((r) => setTimeout(r, 2000));
  return document.querySelector('#modal').innerText;
})()"""


def llenar(**k):
    return LLENAR % {c: json.dumps(v) for c, v in k.items()}


async def main():
    esperar(f"{BASE}/api/catalogo")
    esperar(f"http://127.0.0.1:{CDP}/json/version")
    pestana = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{CDP}/json/list").read())[0]
    async with websockets.connect(pestana["webSocketDebuggerUrl"], max_size=50_000_000) as ws:
        p = Pagina(ws)
        await p.cmd("Runtime.enable")
        await p.cmd("Page.enable")
        await p.cmd("Emulation.setDeviceMetricsOverride", width=1280, height=900, deviceScaleFactor=1, mobile=False)

        anotar("1. Portal sin campaña: carga sin errores de JavaScript")
        await p.ir(BASE + "/")
        anotar(f"  título: {await p.js('document.title')} · productos en catálogo: {await p.js('PRODUCTS.length')}")

        anotar("2. Enlace ?c=IG-CMP06: el formulario se abre solo y muestra la campaña")
        await p.ir(BASE + "/?c=IG-CMP06")
        texto = await p.js("document.querySelector('#modal:not([hidden]) form.form') ? document.querySelector('#modal').innerText : ''")
        anotar(f"  muestra 'Campaña: IG-CMP06': {'Campaña: IG-CMP06' in texto}")
        await p.foto("E2E-01-formulario-campana-IG-CMP06.png")

        anotar("3. Con existencias (FI-601 × 2): respuesta automática con precio y vigencia")
        r = await p.js(llenar(nombre="Cliente Prueba Jurado", tipo="Particular", sku="FI-601", cant=2, correo="cliente@prueba.local", ok=True))
        anotar("  modal: " + " | ".join(l for l in r.splitlines() if l.strip()))
        await p.foto("E2E-02-respuesta-automatica.png")

        anotar("4. Sin existencias (EL-402 × 50): va a la bandeja del asesor")
        await p.js("closeModal(); requestQuote(); 1")
        r = await p.js(llenar(nombre="Taller Prueba", tipo="Taller", sku="EL-402", cant=50, correo="", ok=True))
        anotar("  modal: " + " | ".join(l for l in r.splitlines() if l.strip()))
        await p.foto("E2E-03-sin-existencias-bandeja.png")

        anotar("5. Sin autorizar la Ley 1581: el navegador no envía el formulario")
        await p.js("closeModal(); requestQuote(); 1")
        antes = sqlite3.connect(DB).execute("SELECT COUNT(*) FROM solicitudes").fetchone()[0]
        await p.js(llenar(nombre="Sin Autorizar", tipo="Particular", sku="FI-601", cant=1, correo="", ok=False))
        despues = sqlite3.connect(DB).execute("SELECT COUNT(*) FROM solicitudes").fetchone()[0]
        anotar(f"  solicitudes antes {antes}, después {despues}: {'no se guardó' if antes == despues else 'SE GUARDÓ'}")

        anotar("6. Código inventado (?c=XX-CMP99) y en minúsculas (?c=wa-cmp03)")
        await p.ir(BASE + "/?c=XX-CMP99")
        anotar(f"  ?c=XX-CMP99 abre el formulario: {await p.js('!!document.querySelector(\"#modal:not([hidden]) form.form\")')} (esperado: false)")
        await p.ir(BASE + "/?c=wa-cmp03")
        anotar(f"  ?c=wa-cmp03 reconocido: {await p.js('activeCampaign')}")

        anotar("7. Bandeja del asesor en el portal administrativo")
        await p.ir(BASE + "/carsystem-admin.html", 2)
        await p.js(f"CarsystemSession.login('asesor1@carsystem.co', {json.dumps(clave)}).then(() => 1)")
        await p.js("location.hash = '#inbox'; location.reload(); 1")
        await asyncio.sleep(4)
        bandeja = await p.js("document.querySelector('#inbox') ? document.querySelector('#inbox').innerText : document.body.innerText")
        anotar("  bandeja: " + " | ".join(l for l in bandeja.splitlines()[:14] if l.strip()))
        await p.foto("E2E-04-bandeja-asesor.png")

        anotar(f"Errores de JavaScript en la consola: {len(p.errores)}")
        for e in p.errores:
            anotar("  " + e[:300])

    anotar("8. Lo que quedó en la base")
    with sqlite3.connect(DB) as c:
        for fila in c.execute("SELECT solicitud_id, cliente_nombre, tipo_cliente, canal, codigo_campana, sku, cantidad, estado FROM solicitudes"):
            anotar(f"  solicitud {fila}")
        for fila in c.execute("SELECT solicitud_id, tipo, precio_calculado, vigencia_hasta, enviada_en, segundos_respuesta, correo_estado FROM respuestas"):
            anotar(f"  respuesta {fila}")
        n = c.execute("SELECT COUNT(*) FROM solicitudes WHERE codigo_campana = 'IG-CMP06'").fetchone()[0]
        anotar(f"  solicitudes del lanzamiento IG-CMP06: {n}")
        anotar(f"  respuestas automáticas (KPI 2): {c.execute('SELECT valor_actual FROM v_respuestas_automaticas').fetchone()[0]} %")


try:
    asyncio.run(main())
finally:
    chrome.terminate()
    api.terminate()
    salida_api = api.communicate(timeout=10)[0].decode("utf-8", "replace")
    errores_api = [l for l in salida_api.splitlines() if "Traceback" in l or " 500 " in l or "ERROR" in l]
    anotar(f"Errores en el registro de la API: {len(errores_api)}")
    for l in errores_api:
        anotar("  " + l)
    (SALIDA / "e2e_portal_resultado.txt").write_text("\n".join(log) + "\n", encoding="utf-8")
