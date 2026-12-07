"""Portal comercial: catálogo, preguntas frecuentes, solicitudes web y cuenta del cliente.

Cada prueba usa una base temporal creada desde schema.sql y los CSV (nunca data/carsystem.db).
"""

import contextlib
import io
import sqlite3
import tempfile
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from fastapi import HTTPException

import catalog
import db
import init_db
import portal
import precios
from users import get_user_by_email


def solicitud(**kw):
    datos = {"lineas": [{"sku": "FR-101", "cantidad": 1}], "acepta_ley1581": True,
             "nombre": "Prueba Portal", "tipo_cliente": "Particular", "contacto": "300 000 0000"}
    datos.update(kw)
    return portal.SolicitudIn(**datos)


REQUEST = SimpleNamespace(client=SimpleNamespace(host="127.0.0.1"))


class PortalTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "test.db"
        with contextlib.redirect_stdout(io.StringIO()):
            init_db.create_database(self.path)
        # Fecha fija fuera de la oferta de inauguración (7 al 31 dic 2026): estas pruebas miden la
        # lista y las reglas de gerencia; la oferta y el RFM se prueban en test_integracion_ecommerce.py.
        fuera_de_oferta = date(2027, 1, 15)
        for p in (mock.patch.object(db, "DB_PATH", self.path), mock.patch.object(portal, "_limite_ip", mock.Mock(permitir=lambda ip: True)),
                  mock.patch.object(precios, "hoy", return_value=fuera_de_oferta), mock.patch.object(portal, "hoy", return_value=fuera_de_oferta)):
            p.start()
            self.addCleanup(p.stop)

    def sql(self, query, args=()):
        with contextlib.closing(sqlite3.connect(self.path)) as conn, conn:
            conn.row_factory = sqlite3.Row
            return conn.execute(query, args).fetchall()

    def crear(self, user=None, **kw):
        return portal.crear_solicitud(solicitud(**kw), REQUEST, user)


class TestCatalogo(PortalTest):
    def test_catalogo_completo_con_compatibilidad(self):
        items = {i["sku"]: i for i in catalog.list_catalog()}
        self.assertEqual(len(items), 12)
        self.assertEqual(items["FR-101"]["categoria"], "Frenos")
        self.assertEqual([(v["marca"], v["modelo"]) for v in items["FR-101"]["vehiculos"]], [("Mazda", "2"), ("Mazda", "3"), ("Mazda", "CX-30")])
        self.assertEqual(items["EL-401"]["vehiculos"], [])  # la batería la confirma un asesor
        self.assertEqual(sum(i["destacado"] for i in items.values()), catalog.DESTACADOS)
        self.assertNotIn("costo", items["FR-101"])

    def test_producto_nuevo_aparece_sin_cambiar_el_frontend(self):
        self.sql("INSERT INTO productos (sku, producto, categoria, precio_cop) VALUES ('ZZ-900', 'Nuevo', 'Motor', 1000)")
        self.assertIn("ZZ-900", [i["sku"] for i in catalog.list_catalog()])

    def test_precio_por_segmento_sale_de_reglas(self):
        self.assertEqual(catalog.list_catalog()[0]["precios_segmento"], {})
        self.sql("INSERT INTO reglas (tipo, segmento, descripcion, valor, margen_minimo) VALUES ('segmento', 'Taller', 'Talleres 5 %', 5, 0)")
        fr = next(i for i in catalog.list_catalog() if i["sku"] == "FR-101")
        self.assertEqual(fr["precios_segmento"], {"Taller": round(fr["precio_cop"] * 0.95)})

    def test_la_regla_respeta_el_margen_minimo(self):
        costo = self.sql("SELECT costo_promedio_cop FROM inventario WHERE sku = 'FR-101'")[0][0]
        self.sql("INSERT INTO reglas (tipo, segmento, descripcion, valor, margen_minimo) VALUES ('segmento', 'Taller', 'x', 90, 10)")
        fr = next(i for i in catalog.list_catalog() if i["sku"] == "FR-101")
        self.assertGreaterEqual(fr["precios_segmento"]["Taller"], costo * 1.1)


class TestPublico(PortalTest):
    def test_faq_solo_entradas_generales(self):
        ids = [f["id"] for f in portal.faq()]
        self.assertEqual(ids[0], "KB-01")
        self.assertTrue(all(i.startswith("KB-") for i in ids))
        self.assertNotIn("KB-20", ids)  # fichas de producto

    def test_campana(self):
        self.assertEqual(portal.campana("ig-cmp01")["codigo_campana"], "IG-CMP01")
        with self.assertRaises(HTTPException) as e:
            portal.campana("NO-EXISTE")
        self.assertEqual(e.exception.status_code, 404)


class TestSolicitudes(PortalTest):
    def test_con_existencias_responde_automaticamente(self):
        r = self.crear()
        self.assertTrue(r.pedido.startswith("P-"))
        linea = r.lineas[0]
        self.assertEqual((linea.estado, linea.sku), ("cotizada", "FR-101"))
        precio = self.sql("SELECT precio_cop FROM productos WHERE sku = 'FR-101'")[0][0]
        self.assertEqual(linea.precio_total, precio)
        resp = self.sql("SELECT * FROM respuestas WHERE solicitud_id = ?", (linea.solicitud_id,))
        self.assertEqual((resp[0]["tipo"], resp[0]["segundos_respuesta"]), ("automatica", 0))
        fila = self.sql("SELECT * FROM solicitudes WHERE solicitud_id = ?", (linea.solicitud_id,))[0]
        self.assertEqual((fila["canal"], fila["contacto"], fila["estado"], fila["usuario_id"]), ("Web", "300 000 0000", "cotizada", None))
        auditadas = {r["tabla"] for r in self.sql("SELECT tabla FROM auditoria")}
        self.assertEqual(auditadas, {"solicitudes", "respuestas"})

    def test_sin_existencias_queda_para_el_asesor(self):
        r = self.crear(lineas=[{"sku": "FR-101", "cantidad": 999}])
        self.assertEqual((r.lineas[0].estado, r.lineas[0].precio_total), ("abierta", None))
        self.assertEqual(self.sql("SELECT COUNT(*) FROM respuestas")[0][0], 0)

    def test_carrito_agrupa_y_une_referencias_repetidas(self):
        r = self.crear(lineas=[{"sku": "fr-101", "cantidad": 1}, {"sku": "FR-101", "cantidad": 2}, {"sku": "MO-201", "cantidad": 1}])
        self.assertEqual([(l.sku, l.cantidad) for l in r.lineas], [("FR-101", 3), ("MO-201", 1)])
        self.assertEqual({row[0] for row in self.sql("SELECT pedido FROM solicitudes")}, {r.pedido})

    def test_codigo_de_campana(self):
        r = self.crear(codigo_campana="ig-cmp01")
        self.assertEqual(self.sql("SELECT codigo_campana FROM solicitudes WHERE solicitud_id = ?", (r.lineas[0].solicitud_id,))[0][0], "IG-CMP01")
        r = self.crear(codigo_campana="INVENTADO")
        self.assertIsNone(self.sql("SELECT codigo_campana FROM solicitudes WHERE solicitud_id = ?", (r.lineas[0].solicitud_id,))[0][0])

    def test_validaciones(self):
        casos = [{"acepta_ley1581": False}, {"nombre": ""}, {"contacto": None}, {"tipo_cliente": None},
                 {"lineas": [{"sku": "ZX-999", "cantidad": 1}]}]
        for kw in casos:
            with self.subTest(kw=kw), self.assertRaises(HTTPException) as e:
                self.crear(**kw)
            self.assertEqual(e.exception.status_code, 422)
        self.assertEqual(self.sql("SELECT COUNT(*) FROM solicitudes")[0][0], 0)

    def test_limite_por_ip(self):
        with mock.patch.object(portal, "_limite_ip", mock.Mock(permitir=lambda ip: False)), self.assertRaises(HTTPException) as e:
            self.crear()
        self.assertEqual(e.exception.status_code, 429)


class TestCliente(PortalTest):
    def test_cliente_taller_vinculado_por_correo(self):
        self.sql("INSERT INTO reglas (tipo, segmento, descripcion, valor, margen_minimo) VALUES ('segmento', 'Taller', 'Talleres 5 %', 5, 0)")
        user = get_user_by_email("cliente_taller@email.com")
        r = self.crear(user, nombre=None, tipo_cliente=None, contacto=None, lineas=[{"sku": "FR-101", "cantidad": 2}])
        fila = self.sql("SELECT * FROM solicitudes WHERE solicitud_id = ?", (r.lineas[0].solicitud_id,))[0]
        self.assertEqual((fila["cliente_nombre"], fila["tipo_cliente"], fila["usuario_id"]), ("Taller La 80", "Taller", int(user.usuario_id)))
        precio = self.sql("SELECT precio_cop FROM productos WHERE sku = 'FR-101'")[0][0]
        self.assertEqual(r.lineas[0].precio_total, round(precio * 0.95) * 2)

        cuenta = portal.cuenta(user)
        self.assertEqual((cuenta.segmento, cuenta.cliente.cliente_id, cuenta.cliente.condicion_pago), ("Taller", "C001", "Crédito 30 días"))
        p = portal.pedidos(user)
        self.assertEqual([s.solicitud_id for s in p.solicitudes], [r.lineas[0].solicitud_id])
        self.assertEqual(p.solicitudes[0].respondida_por, "automatica")
        ventas_c001 = self.sql("SELECT COUNT(*) FROM ventas WHERE cliente_id = 'C001'")[0][0]
        self.assertEqual(len(p.compras), ventas_c001)

    def test_cada_cliente_ve_solo_lo_suyo(self):
        taller, particular = get_user_by_email("cliente_taller@email.com"), get_user_by_email("cliente_particular@email.com")
        self.crear(taller, nombre=None, tipo_cliente=None, contacto=None)
        self.crear()  # visitante
        self.assertEqual(portal.pedidos(particular).solicitudes, [])
        self.assertEqual(portal.cuenta(particular).cliente.vehiculo_o_especialidad, "Kia Picanto 2019")

    def test_personal_interno_no_usa_las_rutas_de_cliente(self):
        with self.assertRaises(HTTPException) as e:
            portal.require_client(get_user_by_email("asesor1@carsystem.co"))
        self.assertEqual(e.exception.status_code, 403)


class TestApi(PortalTest):
    def test_todas_las_tablas_tienen_permisos(self):
        from fastapi import FastAPI

        import crud

        app = FastAPI()
        app.include_router(crud.build_router())  # raises if a table has no permissions
        paths = set(app.openapi()["paths"])
        self.assertIn("/api/compatibilidad", paths)


class TestActualizarBase(PortalTest):
    def test_base_antigua_recibe_tabla_y_columnas_sin_perder_datos(self):
        self.sql("DROP TABLE compatibilidad")
        # solicitudes as it was before the portal columns (still empty in a new database).
        self.sql("DROP TABLE solicitudes")
        self.sql("""CREATE TABLE solicitudes (solicitud_id INTEGER PRIMARY KEY, fecha_hora TEXT NOT NULL DEFAULT (datetime('now')),
            cliente_nombre TEXT NOT NULL, tipo_cliente TEXT NOT NULL, canal TEXT NOT NULL, codigo_campana TEXT,
            sku TEXT NOT NULL REFERENCES productos(sku), cantidad INTEGER NOT NULL, acepta_ley1581 INTEGER NOT NULL,
            estado TEXT NOT NULL DEFAULT 'abierta', motivo TEXT)""")
        self.sql("INSERT INTO solicitudes (cliente_nombre, tipo_cliente, canal, sku, cantidad, acepta_ley1581) VALUES ('Antes', 'Taller', 'WhatsApp', 'FR-101', 1, 1)")
        with contextlib.closing(sqlite3.connect(self.path)) as conn, conn:
            cambios = init_db.upgrade_database(conn)
        self.assertIn("compatibilidad: 29 rows", cambios)
        self.assertIn("solicitudes.pedido", cambios)
        self.assertEqual(len(catalog.list_catalog()), 12)
        self.assertEqual(self.sql("SELECT cliente_nombre, pedido FROM solicitudes")[0][:], ("Antes", None))
        self.crear()  # the portal writes the new columns
        with contextlib.closing(sqlite3.connect(self.path)) as conn, conn:
            self.assertEqual(init_db.upgrade_database(conn), [])  # idempotente


if __name__ == "__main__":
    unittest.main()
