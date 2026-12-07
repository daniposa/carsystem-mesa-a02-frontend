"""Solicitud pública con respuesta automática (componentes 2 y 3), sobre una base nueva creada con init_db.

El correo nunca sale a internet: smtplib.SMTP se reemplaza por un doble que guarda el mensaje.
Desde backend/:  .venv/Scripts/python -m unittest tests.test_solicitud_publica -v
"""

import os
import sqlite3
import tempfile
import unittest
from contextlib import closing, redirect_stdout
from datetime import date
from io import StringIO
from pathlib import Path
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

import db
import solicitud_publica as sp
from init_db import create_database

OFERTA_VIGENTE = date(2026, 12, 10)
SIN_OFERTA = date(2027, 1, 15)
SMTP_ENV = {"SMTP_HOST": "smtp.prueba.local", "SMTP_PORT": "587", "SMTP_USER": "equipo@prueba.local",
            "SMTP_PASSWORD": "clave-de-prueba", "SMTP_FROM": "Carsystem <equipo@prueba.local>"}
SIN_SMTP = {k: "" for k in SMTP_ENV}


class SMTPFalso:
    enviados: list = []
    falla = False

    def __init__(self, host, port, timeout):
        self.host, self.port = host, port

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def starttls(self):
        pass

    def login(self, usuario, clave):
        if SMTPFalso.falla:
            raise OSError("sin conexión")

    def send_message(self, msg):
        SMTPFalso.enviados.append(msg)


def solicitud(**cambios):
    datos = {"cliente_nombre": "Cliente Prueba", "tipo_cliente": "Particular", "sku": "FI-601", "cantidad": 2,
             "vehiculo": "Mazda 3 2018", "correo": "cliente@prueba.local", "codigo_campana": "IG-CMP06",
             "acepta_ley1581": True}
    datos.update(cambios)
    return datos


class SolicitudPublica(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls.tmp.name) / "carsystem.db"
        with redirect_stdout(StringIO()):
            create_database(cls.db_path)
        cls.parche_db = mock.patch.object(db, "DB_PATH", cls.db_path)
        cls.parche_db.start()
        app = FastAPI()
        app.include_router(sp.router)
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        cls.parche_db.stop()
        cls.tmp.cleanup()

    def setUp(self):
        sp._intentos.clear()
        SMTPFalso.enviados, SMTPFalso.falla = [], False
        self.fecha = mock.patch.object(sp, "hoy", return_value=OFERTA_VIGENTE)
        self.fecha.start()
        self.smtp = mock.patch.object(sp.smtplib, "SMTP", SMTPFalso)
        self.smtp.start()
        self.env = mock.patch.dict(os.environ, SIN_SMTP)
        self.env.start()

    def tearDown(self):
        for parche in (self.env, self.smtp, self.fecha):
            try:
                parche.stop()
            except RuntimeError:  # la prueba ya lo detuvo para usar otra fecha
                pass

    def fila(self, sql, *args):
        with closing(sqlite3.connect(self.db_path)) as conn:
            conn.row_factory = sqlite3.Row
            return conn.execute(sql, args).fetchone()

    def contar(self, tabla):
        return self.fila(f"SELECT COUNT(*) AS n FROM {tabla}")["n"]

    # --- Con existencias: respuesta automática ---

    def test_con_existencias_responde_precio_y_vigencia_y_guarda_el_codigo(self):
        r = self.client.post("/api/publico/solicitud", json=solicitud())
        self.assertEqual(r.status_code, 201, r.text)
        d = r.json()
        # FI-601: lista 59.000, oferta de inauguración 10 % -> 53.100 por unidad.
        self.assertEqual((d["automatica"], d["precio_unitario"], d["total"]), (True, 53100, 106200))
        self.assertEqual(d["vigencia_hasta"], "2026-12-13")
        self.assertEqual(d["codigo_campana"], "IG-CMP06")
        s = self.fila("SELECT * FROM solicitudes WHERE solicitud_id = ?", d["solicitud_id"])
        self.assertEqual((s["codigo_campana"], s["estado"], s["canal"], s["acepta_ley1581"]), ("IG-CMP06", "cotizada", "Sitio web", 1))
        self.assertEqual((s["vehiculo"], s["correo"]), ("Mazda 3 2018", "cliente@prueba.local"))
        resp = self.fila("SELECT * FROM respuestas WHERE solicitud_id = ?", d["solicitud_id"])
        self.assertEqual((resp["tipo"], resp["precio_calculado"], resp["vigencia_hasta"]), ("automatica", 53100, "2026-12-13"))
        self.assertIsNotNone(resp["enviada_en"])
        self.assertLessEqual(resp["segundos_respuesta"], 5)  # «en segundos»
        self.assertEqual(resp["correo_estado"], "no_configurado")  # sin SMTP_* en .env no falla
        self.assertEqual(d["correo"], "pendiente")  # y no le dice al cliente que el correo salió

    def test_envia_el_correo_cuando_smtp_esta_configurado(self):
        with mock.patch.dict(os.environ, SMTP_ENV):
            d = self.client.post("/api/publico/solicitud", json=solicitud()).json()
        self.assertEqual(d["correo"], "enviando")
        self.assertEqual(len(SMTPFalso.enviados), 1)
        msg = SMTPFalso.enviados[0]
        self.assertEqual(msg["To"], "cliente@prueba.local")
        cuerpo = msg.get_content()
        for texto in ("$53.100", "$106.200", "13/12/2026", "Filtro de aire", "no aparta unidades"):
            self.assertIn(texto, cuerpo)
        estado = self.fila("SELECT correo_estado FROM respuestas WHERE solicitud_id = ?", d["solicitud_id"])[0]
        self.assertEqual(estado, "enviado")

    def test_si_el_correo_falla_la_solicitud_igual_queda_respondida(self):
        SMTPFalso.falla = True
        with mock.patch.dict(os.environ, SMTP_ENV):
            r = self.client.post("/api/publico/solicitud", json=solicitud())
        self.assertEqual(r.status_code, 201)
        estado = self.fila("SELECT correo_estado FROM respuestas WHERE solicitud_id = ?", r.json()["solicitud_id"])[0]
        self.assertEqual(estado, "error")

    def test_sin_correo_responde_en_pantalla(self):
        d = self.client.post("/api/publico/solicitud", json=solicitud(correo=None)).json()
        self.assertTrue(d["automatica"])
        self.assertEqual(d["correo"], "sin_correo")
        self.assertEqual(SMTPFalso.enviados, [])

    def test_fuera_de_la_oferta_cobra_lista(self):
        self.fecha.stop()
        with mock.patch.object(sp, "hoy", return_value=SIN_OFERTA):
            d = self.client.post("/api/publico/solicitud", json=solicitud(cantidad=1)).json()
        self.assertEqual((d["precio_unitario"], d["vigencia_hasta"]), (59000, "2027-01-18"))

    def test_la_vigencia_no_pasa_del_fin_de_la_oferta(self):
        self.fecha.stop()
        with mock.patch.object(sp, "hoy", return_value=date(2026, 12, 30)):
            d = self.client.post("/api/publico/solicitud", json=solicitud(cantidad=1)).json()
        self.assertEqual((d["precio_unitario"], d["vigencia_hasta"]), (53100, "2026-12-31"))

    def test_la_oferta_no_baja_del_margen_minimo(self):
        # EL-401 Batería: el 10 % daría 346.500; la API cobra el piso de 369.400 (caso P6).
        d = self.client.post("/api/publico/solicitud", json=solicitud(sku="EL-401", cantidad=1)).json()
        self.assertEqual(d["precio_unitario"], 369400)

    # --- Sin existencias: bandeja del asesor ---

    def test_sin_existencias_va_a_la_bandeja(self):
        stock = self.fila("SELECT stock_fisico FROM inventario WHERE sku = 'FI-601'")[0]
        d = self.client.post("/api/publico/solicitud", json=solicitud(cantidad=stock + 1)).json()
        self.assertFalse(d["automatica"])
        self.assertIsNone(d["precio_unitario"])
        self.assertEqual(self.fila("SELECT estado FROM solicitudes WHERE solicitud_id = ?", d["solicitud_id"])[0], "abierta")
        self.assertIsNone(self.fila("SELECT 1 FROM respuestas WHERE solicitud_id = ?", d["solicitud_id"]))
        self.assertEqual(SMTPFalso.enviados, [])

    # --- Código de campaña ---

    def test_codigo_en_minusculas_se_reconoce(self):
        d = self.client.post("/api/publico/solicitud", json=solicitud(codigo_campana="wa-cmp03")).json()
        self.assertEqual(d["codigo_campana"], "WA-CMP03")

    def test_codigo_desconocido_queda_sin_canal(self):
        d = self.client.post("/api/publico/solicitud", json=solicitud(codigo_campana="XX-CMP99")).json()
        self.assertIsNone(d["codigo_campana"])
        self.assertIsNone(self.fila("SELECT codigo_campana FROM solicitudes WHERE solicitud_id = ?", d["solicitud_id"])[0])

    def test_las_solicitudes_del_lanzamiento_se_pueden_contar(self):
        antes = self.fila("SELECT COUNT(*) FROM solicitudes WHERE codigo_campana = 'IG-CMP06'")[0]
        for _ in range(3):
            self.client.post("/api/publico/solicitud", json=solicitud())
        despues = self.fila("SELECT COUNT(*) FROM solicitudes WHERE codigo_campana = 'IG-CMP06'")[0]
        self.assertEqual(despues - antes, 3)

    # --- Validación (control 3) y Ley 1581 ---

    def test_sin_autorizacion_ley_1581_no_se_guarda(self):
        antes = self.contar("solicitudes")
        r = self.client.post("/api/publico/solicitud", json=solicitud(acepta_ley1581=False))
        self.assertEqual(r.status_code, 422)
        self.assertEqual(self.contar("solicitudes"), antes)

    def test_rechaza_datos_invalidos_sin_guardar_nada(self):
        casos = {
            "sku inexistente": solicitud(sku="ZX-999"),
            "sku con formato raro": solicitud(sku="FI-601'; DROP TABLE solicitudes;--"),
            "cantidad 0": solicitud(cantidad=0),
            "tipo de cliente inventado": solicitud(tipo_cliente="Mayorista"),
            "salto de línea en el nombre": solicitud(cliente_nombre="Ana\nBcc: otro@x.com"),
            "correo con salto de línea": solicitud(correo="a@b.co\nBcc: otro@x.com"),
            "correo sin dominio": solicitud(correo="cliente@"),
            "nombre de una letra": solicitud(cliente_nombre="A"),
        }
        antes = self.contar("solicitudes")
        for nombre, datos in casos.items():
            with self.subTest(nombre):
                self.assertEqual(self.client.post("/api/publico/solicitud", json=datos).status_code, 422)
        self.assertEqual(self.contar("solicitudes"), antes)
        self.assertEqual(SMTPFalso.enviados, [])

    def test_limite_de_solicitudes_por_direccion(self):
        maximo, _ = sp.LIMITE_POR_IP
        codigos = [self.client.post("/api/publico/solicitud", json=solicitud(correo=None)).status_code for _ in range(maximo + 1)]
        self.assertEqual(codigos[:maximo], [201] * maximo)
        self.assertEqual(codigos[-1], 429)


if __name__ == "__main__":
    unittest.main()
