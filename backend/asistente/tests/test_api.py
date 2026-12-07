"""Endpoint POST /api/asistente/borrador, sin red ni Gemini."""

import unittest
from unittest import mock

from fastapi import HTTPException

from asistente import api
from permissions import require_section
from users import User


def usuario(rol):
    return User("1", "Prueba", "p@x.co", "", rol, "", True)


class AsistenteFalso:
    def responder(self, pregunta):
        if not pregunta.strip():
            raise ValueError("vacía")
        return {"respuesta": "ok", "fuentes": ["KB-09"], "requiere_asesor": False,
                "en_contexto": True, "urgencia": "baja", "motivo": None, "version_prompt": "v3"}


class TestEndpointBorrador(unittest.TestCase):
    def setUp(self):
        api._asistente = None

    def test_devuelve_el_borrador(self):
        r = api.borrador(api.PreguntaIn(pregunta="¿Cuándo llega?"), usuario("asesor"), AsistenteFalso())
        self.assertEqual(r["fuentes"], ["KB-09"])

    def test_pregunta_solo_espacios_es_422(self):
        with self.assertRaises(HTTPException) as e:
            api.borrador(api.PreguntaIn(pregunta="   "), usuario("asesor"), AsistenteFalso())
        self.assertEqual(e.exception.status_code, 422)

    def test_sin_clave_responde_503_sin_tumbar_la_api(self):
        with mock.patch("asistente.asistente_pqr.AsistentePQR", side_effect=RuntimeError("Falta GEMINI_API_KEY")):
            with self.assertRaises(HTTPException) as e:
                api.obtener_asistente()
        self.assertEqual(e.exception.status_code, 503)

    def test_solo_roles_que_editan_la_bandeja(self):
        niveles = {"asesor": "editar", "lider_comercial": "editar", "gerencia": "ver", "cliente_particular": None}
        with mock.patch("permissions.role_level", side_effect=lambda rol, seccion: niveles.get(rol)):
            chequeo = require_section("bandeja", write=True)
            for rol in ("asesor", "lider_comercial"):
                self.assertEqual(chequeo(usuario(rol)).rol, rol)
            for rol in ("gerencia", "cliente_particular"):
                with self.assertRaises(HTTPException) as e:
                    chequeo(usuario(rol))
                self.assertEqual(e.exception.status_code, 403)


class TestLeerBase(unittest.TestCase):
    def conexion(self, con_tabla):
        def abrir():
            import sqlite3
            conn = sqlite3.connect(":memory:"); conn.row_factory = sqlite3.Row
            if con_tabla:
                conn.execute("CREATE TABLE base_conocimiento (id, tema, pregunta, respuesta, escalar_a_asesor)")
                conn.execute("INSERT INTO base_conocimiento VALUES ('KB-99', 'Prueba', '¿Algo?', 'Sí.', 'Sí')")
            return conn
        return abrir

    def test_lee_la_tabla_de_la_base_de_datos(self):
        with mock.patch.object(api, "get_connection", self.conexion(True)):
            base, origen = api.leer_base()
        self.assertEqual((origen, [e.id for e in base], base[0].escalar), ("tabla base_conocimiento", ["KB-99"], True))

    def test_sin_tabla_usa_el_csv_de_contenidos(self):
        with mock.patch.object(api, "get_connection", self.conexion(False)):
            base, origen = api.leer_base()
        self.assertEqual((origen, len(base)), ("csv de Contenidos", 34))


if __name__ == "__main__":
    unittest.main()
