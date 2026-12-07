"""Integración de E-Commerce y Marketing con el portal: precio, correo, atribución, cierre y tablero.

Cada prueba usa una base temporal creada desde schema.sql y los CSV (nunca data/carsystem.db).
El correo usa un servidor SMTP falso: ninguna prueba envía correos reales (ver tests/__init__.py).
Desde backend/:  .venv/Scripts/python -m unittest tests.test_integracion_ecommerce -v
"""

import contextlib
import io
import os
import sqlite3
import tempfile
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import correo
import db
import init_db
import portal
import precios
from users import get_user_by_email

REQUEST = SimpleNamespace(client=SimpleNamespace(host="127.0.0.1"))
OFERTA_VIGENTE, SIN_OFERTA = date(2026, 12, 10), date(2027, 1, 15)
SMTP_PRUEBA = {"SMTP_HOST": "smtp.prueba.local", "SMTP_PORT": "587", "SMTP_USER": "equipo@prueba.local",
               "SMTP_PASSWORD": "abcd efgh ijkl mnop", "SMTP_FROM": "Carsystem <equipo@prueba.local>"}


class SMTPFalso:
    """Reemplaza smtplib.SMTP: guarda los mensajes en vez de enviarlos."""
    enviados: list = []
    falla = False
    clave_recibida = None

    def __init__(self, host, port, timeout):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def starttls(self):
        pass

    def login(self, usuario, clave):
        SMTPFalso.clave_recibida = clave
        if SMTPFalso.falla:
            raise OSError("sin conexión")

    def send_message(self, msg):
        SMTPFalso.enviados.append(msg)


def solicitud(**kw):
    datos = {"lineas": [{"sku": "FI-601", "cantidad": 1}], "acepta_ley1581": True,
             "nombre": "Cliente Prueba", "tipo_cliente": "Particular", "contacto": "cliente@prueba.local"}
    datos.update(kw)
    return portal.SolicitudIn(**datos)


class Base(unittest.TestCase):
    fecha = SIN_OFERTA

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "test.db"
        with contextlib.redirect_stdout(io.StringIO()):
            init_db.create_database(self.path)
        SMTPFalso.enviados, SMTPFalso.falla, SMTPFalso.clave_recibida = [], False, None
        parches = [
            mock.patch.object(db, "DB_PATH", self.path),
            mock.patch.object(portal, "_limite_ip", mock.Mock(permitir=lambda ip: True)),
            mock.patch.object(precios, "hoy", side_effect=lambda: self.fecha),
            mock.patch.object(portal, "hoy", side_effect=lambda: self.fecha),
            # El correo corre en el mismo hilo para poder revisar el resultado.
            mock.patch.object(portal, "_en_segundo_plano", lambda f, *a: f(*a)),
            mock.patch.object(correo.smtplib, "SMTP", SMTPFalso),
        ]
        for p in parches:
            p.start()
            self.addCleanup(p.stop)

    def sql(self, query, args=()):
        with contextlib.closing(sqlite3.connect(self.path)) as conn, conn:
            conn.row_factory = sqlite3.Row
            return conn.execute(query, args).fetchall()

    def crear(self, user=None, **kw):
        return portal.crear_solicitud(solicitud(**kw), REQUEST, user)


class PrecioEnElPortal(Base):
    """La respuesta automática del portal aplica la regla de E-Commerce."""

    def test_visitante_paga_lista_fuera_de_la_oferta(self):
        r = self.crear()
        self.assertEqual(r.lineas[0].precio_total, 59000)
        self.assertEqual(r.lineas[0].vigencia_hasta, "2027-01-18")

    def test_oferta_de_inauguracion_en_el_portal(self):
        self.fecha = OFERTA_VIGENTE
        r = self.crear(lineas=[{"sku": "FI-601", "cantidad": 2}])
        self.assertEqual(r.lineas[0].precio_total, 53100 * 2)

    def test_p6_la_oferta_no_baja_del_margen_minimo_en_el_portal(self):
        self.fecha = OFERTA_VIGENTE
        r = self.crear(lineas=[{"sku": "EL-401", "cantidad": 1}])
        self.assertEqual(r.lineas[0].precio_total, 369400)

    def test_la_vigencia_no_pasa_del_fin_de_la_oferta(self):
        self.fecha = date(2026, 12, 30)
        r = self.crear()
        self.assertEqual((r.lineas[0].precio_total, r.lineas[0].vigencia_hasta), (53100, "2026-12-31"))

    def test_cliente_con_sesion_recibe_su_descuento_rfm(self):
        # cliente_taller@email.com es C001, segmento Leales: 3 %. FR-101 lista 128.000 -> 124.200.
        user = get_user_by_email("cliente_taller@email.com")
        r = self.crear(user, nombre=None, tipo_cliente=None, contacto="300 000 0000", lineas=[{"sku": "FR-101", "cantidad": 1}])
        self.assertEqual(r.lineas[0].precio_total, 124200)

    def test_se_aplica_el_mayor_entre_regla_de_gerencia_rfm_y_oferta(self):
        user = get_user_by_email("cliente_taller@email.com")
        kw = dict(nombre=None, tipo_cliente=None, contacto="300 000 0000", lineas=[{"sku": "FR-101", "cantidad": 1}])
        self.sql("INSERT INTO reglas (tipo, segmento, descripcion, valor, margen_minimo) VALUES ('segmento', 'Taller', 'Talleres 5 %', 5, 0)")
        self.assertEqual(self.crear(user, **kw).lineas[0].precio_total, 121600)  # 5 % de gerencia > 3 % RFM
        self.fecha = OFERTA_VIGENTE
        self.assertEqual(self.crear(user, **kw).lineas[0].precio_total, 115200)  # 10 % de la oferta > 5 %

    def test_consulta_del_asesor_usa_la_misma_regla(self):
        with contextlib.closing(sqlite3.connect(self.path)) as conn:
            p = precios.precio_cliente(conn, "FR-101", "C001", SIN_OFERTA)
        self.assertEqual((p.precio_unitario, p.motivo), (124200, "segmento"))


class CorreoDeLaCotizacion(Base):
    def correo_estado(self, r):
        ids = [l.solicitud_id for l in r.lineas]
        return [x[0] for x in self.sql(f"SELECT correo_estado FROM respuestas WHERE solicitud_id IN ({','.join('?' * len(ids))})", ids)]

    def test_envia_un_correo_con_precio_y_vigencia(self):
        with mock.patch.dict(os.environ, SMTP_PRUEBA):
            r = self.crear()
        self.assertEqual(r.correo, "enviando")
        self.assertEqual(len(SMTPFalso.enviados), 1)
        msg = SMTPFalso.enviados[0]
        self.assertEqual(msg["To"], "cliente@prueba.local")
        cuerpo = msg.get_content()
        for texto in ("Filtro de aire (FI-601)", "$59.000", "18/01/2027", r.pedido, "no aparta unidades"):
            self.assertIn(texto, cuerpo)
        self.assertEqual(self.correo_estado(r), ["enviado"])
        self.assertEqual(SMTPFalso.clave_recibida, "abcdefghijklmnop")  # sin los espacios de Google

    def test_un_solo_correo_por_carrito(self):
        with mock.patch.dict(os.environ, SMTP_PRUEBA):
            r = self.crear(lineas=[{"sku": "FI-601", "cantidad": 1}, {"sku": "FR-101", "cantidad": 2}])
        self.assertEqual(len(SMTPFalso.enviados), 1)
        self.assertIn("Total: $315.000", SMTPFalso.enviados[0].get_content())  # 59.000 + 2 × 128.000
        self.assertEqual(self.correo_estado(r), ["enviado", "enviado"])

    def test_contacto_celular_no_envia_correo(self):
        with mock.patch.dict(os.environ, SMTP_PRUEBA):
            r = self.crear(contacto="300 123 4567")
        self.assertEqual(r.correo, "sin_correo")
        self.assertEqual(SMTPFalso.enviados, [])
        self.assertEqual(self.correo_estado(r), ["sin_correo"])

    def test_sin_smtp_configurado_no_dice_que_envio(self):
        r = self.crear()
        self.assertEqual(r.correo, "pendiente")
        self.assertEqual(self.correo_estado(r), ["no_configurado"])

    def test_si_el_envio_falla_la_cotizacion_queda(self):
        SMTPFalso.falla = True
        with mock.patch.dict(os.environ, SMTP_PRUEBA):
            r = self.crear()
        self.assertEqual(r.lineas[0].estado, "cotizada")
        self.assertEqual(self.correo_estado(r), ["error"])

    def test_sin_existencias_no_hay_correo_automatico(self):
        with mock.patch.dict(os.environ, SMTP_PRUEBA):
            r = self.crear(lineas=[{"sku": "EL-402", "cantidad": 50}])
        self.assertEqual((r.lineas[0].estado, r.correo), ("abierta", "no_aplica"))
        self.assertEqual(SMTPFalso.enviados, [])

    def test_no_se_pueden_inyectar_cabeceras_en_el_correo(self):
        for malo in ("a@b.co\nBcc: otro@x.com", "a@b.co\r\nBcc: otro@x.com", "sin-arroba.com", "a@b"):
            with self.subTest(malo=malo):
                self.assertFalse(correo.es_correo(malo))
        with mock.patch.dict(os.environ, SMTP_PRUEBA):
            r = self.crear(contacto="a@b.co\nBcc: otro@x.com")
        self.assertEqual(r.correo, "sin_correo")
        self.assertEqual(SMTPFalso.enviados, [])


class AtribucionDeCampana(Base):
    """La cotización y la venta heredan el código ?c= de la solicitud (último clic)."""

    def embudo(self):
        return {r["codigo_campana"]: dict(r) for r in self.sql("SELECT * FROM v_embudo_campana")}

    def test_embudo_por_codigo_de_punta_a_punta(self):
        a = self.crear(codigo_campana="IG-CMP06")
        self.crear(codigo_campana="ig-cmp06", lineas=[{"sku": "EL-402", "cantidad": 50}])  # sin existencias
        self.crear(codigo_campana="XX-CMP99")  # código desconocido
        self.crear()  # sin código
        self.sql("UPDATE solicitudes SET estado = 'ganada', motivo = 'Compró' WHERE solicitud_id = ?", (a.lineas[0].solicitud_id,))
        e = self.embudo()
        self.assertEqual({k: e["IG-CMP06"][k] for k in ("solicitudes", "cotizadas", "ventas", "ingresos_cop")},
                         {"solicitudes": 2, "cotizadas": 1, "ventas": 1, "ingresos_cop": 59000})
        self.assertEqual(e["sin canal"]["solicitudes"], 2)
        self.assertNotIn("XX-CMP99", e)

    def test_cotizaciones_del_lanzamiento(self):
        for _ in range(3):
            self.crear(codigo_campana="IG-CMP06")
        n = self.sql("SELECT COUNT(*) FROM solicitudes WHERE codigo_campana = 'IG-CMP06'")[0][0]
        self.assertEqual(n, 3)


class CierreConMotivo(Base):
    """Componente 5: el cierre exige motivo y la venta descuenta existencias (triggers en la base)."""

    def stock(self, sku):
        return self.sql("SELECT stock_fisico FROM inventario WHERE sku = ?", (sku,))[0][0]

    def test_perdida_sin_motivo_se_rechaza(self):
        sid = self.crear().lineas[0].solicitud_id
        for motivo in (None, "", "   "):
            with self.subTest(motivo=motivo), self.assertRaises(sqlite3.IntegrityError):
                self.sql("UPDATE solicitudes SET estado = 'perdida', motivo = ? WHERE solicitud_id = ?", (motivo, sid))
        self.sql("UPDATE solicitudes SET estado = 'perdida', motivo = 'Precio' WHERE solicitud_id = ?", (sid,))
        self.assertEqual(self.sql("SELECT estado FROM solicitudes WHERE solicitud_id = ?", (sid,))[0][0], "perdida")

    def test_venta_descuenta_el_conteo_fisico_y_reabrir_lo_devuelve(self):
        antes = self.stock("FI-601")
        sid = self.crear(lineas=[{"sku": "FI-601", "cantidad": 2}]).lineas[0].solicitud_id
        self.assertEqual(self.stock("FI-601"), antes)  # cotizar no aparta unidades (KB-05)
        self.sql("UPDATE solicitudes SET estado = 'ganada' WHERE solicitud_id = ?", (sid,))
        self.assertEqual(self.stock("FI-601"), antes - 2)
        self.sql("UPDATE solicitudes SET motivo = 'nota' WHERE solicitud_id = ?", (sid,))  # editar no descuenta otra vez
        self.assertEqual(self.stock("FI-601"), antes - 2)
        self.sql("UPDATE solicitudes SET estado = 'cotizada' WHERE solicitud_id = ?", (sid,))
        self.assertEqual(self.stock("FI-601"), antes)

    def test_no_se_vende_mas_de_lo_que_hay(self):
        sid = self.crear(lineas=[{"sku": "EL-402", "cantidad": 50}]).lineas[0].solicitud_id
        antes = self.stock("EL-402")
        with self.assertRaises(sqlite3.IntegrityError):
            self.sql("UPDATE solicitudes SET estado = 'ganada' WHERE solicitud_id = ?", (sid,))
        self.assertEqual(self.stock("EL-402"), antes)


class TableroTiempoDeRespuesta(Base):
    """KPI 1: la mediana incluye las respuestas del MVP, así cambia al actualizar."""

    def test_la_respuesta_automatica_entra_al_tiempo_de_respuesta(self):
        historicas = self.sql("SELECT COUNT(*) FROM v_tiempo_respuesta")[0][0]
        r = self.crear()
        filas = self.sql("SELECT * FROM v_tiempo_respuesta WHERE cotizacion_id = ?", (f"S-{r.lineas[0].solicitud_id}",))
        self.assertEqual(len(filas), 1)
        self.assertLess(filas[0]["horas_respuesta"], 0.01)  # segundos, no horas
        self.assertEqual(self.sql("SELECT COUNT(*) FROM v_tiempo_respuesta")[0][0], historicas + 1)

    def test_sin_respuesta_no_cuenta_todavia(self):
        historicas = self.sql("SELECT COUNT(*) FROM v_tiempo_respuesta")[0][0]
        self.crear(lineas=[{"sku": "EL-402", "cantidad": 50}])
        self.assertEqual(self.sql("SELECT COUNT(*) FROM v_tiempo_respuesta")[0][0], historicas)


class ActualizacionDeUnaBaseAnterior(Base):
    """El servidor ya tiene una base: la API la pone al día al arrancar, sin perder datos."""

    def test_upgrade_crea_lo_nuevo_y_no_repite(self):
        with contextlib.closing(sqlite3.connect(self.path)) as conn, conn:
            for trg in ("trg_solicitud_perdida_motivo", "trg_solicitud_ganada_stock",
                        "trg_solicitud_ganada_descuenta", "trg_solicitud_reabierta_devuelve"):
                conn.execute(f"DROP TRIGGER {trg}")
            conn.execute("DROP VIEW v_embudo_campana")
            conn.execute("DROP TABLE rfm_clientes")
            conn.execute("DROP VIEW v_tiempo_respuesta")
            conn.execute("CREATE VIEW v_tiempo_respuesta AS SELECT cotizacion_id, fecha, horas_respuesta FROM cotizaciones")
        with contextlib.closing(sqlite3.connect(self.path)) as conn, conn:
            cambios = init_db.upgrade_database(conn)
        self.assertIn("rfm_clientes: 12 rows", cambios)
        self.assertIn("v_embudo_campana", cambios)
        self.crear()
        self.assertEqual(self.sql("SELECT COUNT(*) FROM v_tiempo_respuesta WHERE cotizacion_id LIKE 'S-%'")[0][0], 1)
        with contextlib.closing(sqlite3.connect(self.path)) as conn, conn:
            self.assertEqual(init_db.upgrade_database(conn), [])


if __name__ == "__main__":
    unittest.main()
