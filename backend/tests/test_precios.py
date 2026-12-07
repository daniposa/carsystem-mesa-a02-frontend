"""Pruebas de la regla de precio de E-Commerce (data/ecommerce/casos-precio.csv).

Los precios esperados van como valor fijo, copiados del CSV que firmó E-Commerce.
Desde backend/:  .venv/Scripts/python -m unittest tests.test_precios -v
"""

import csv
import sqlite3
import tempfile
import unittest
from contextlib import closing, redirect_stdout
from datetime import date, timedelta
from io import StringIO
from pathlib import Path

from init_db import DATA_DIR, create_database
from precios import DESC_SEGMENTO, MARGEN_MIN, OFERTA, calcular, precio_cliente, precio_unitario as _precio

OFERTA_VIGENTE = date(2026, 12, 10)
SIN_OFERTA = date(2027, 1, 15)


def precio_unitario(lista, costo, segmento, fecha):
    """La regla de E-Commerce sin regla de gerencia: segmento RFM y fecha."""
    return _precio(lista, costo, segmento_rfm=segmento, fecha=fecha)


def margen(precio: int, costo: float) -> float:
    return (precio - costo) / precio


class CasosDePrecio(unittest.TestCase):
    """Los 8 casos de casos-precio.csv, con lista y costo del expediente."""

    def test_p1_descuento_de_segmento_margen_alto(self):
        # FI-601 Filtro de aire: lista 59.000, costo 34.000. 5 % de Campeones.
        self.assertEqual(precio_unitario(59000, 34000, "Campeones", SIN_OFERTA), 56100)

    def test_p2_el_piso_corta_el_descuento_del_alternador(self):
        # EL-402 Alternador: lista 690.000, costo 497.000. 5 % daría 655.500; el piso es 662.700.
        self.assertEqual(precio_unitario(690000, 497000, "Por recuperar", SIN_OFERTA), 662700)

    def test_p3_descuento_intermedio(self):
        # RE-501 Radiador: lista 475.000, costo 314.000. 3 % de Leales.
        self.assertEqual(precio_unitario(475000, 314000, "Leales", SIN_OFERTA), 460800)

    def test_p4_segmento_no_reconocido_paga_lista(self):
        # FR-101 Pastillas: lista 128.000. La API no inventa descuentos.
        self.assertEqual(precio_unitario(128000, 82000, "Desconocido", SIN_OFERTA), 128000)
        self.assertEqual(precio_unitario(128000, 82000, None, SIN_OFERTA), 128000)

    def test_p5_oferta_de_inauguracion_vigente(self):
        self.assertEqual(precio_unitario(59000, 34000, "Nuevos u ocasionales", OFERTA_VIGENTE), 53100)

    def test_p6_oferta_no_baja_del_margen_minimo(self):
        # EL-401 Batería: lista 385.000, costo 277.000. 10 % daría 346.500 (margen 20,1 %).
        p = calcular(385000, 277000, "Campeones", OFERTA_VIGENTE)
        self.assertEqual(p.precio_unitario, 369400)
        self.assertTrue(p.piso_aplicado)
        self.assertEqual(p.motivo, "oferta")
        self.assertGreaterEqual(margen(p.precio_unitario, 277000), MARGEN_MIN)

    def test_p7_ultimo_dia_de_la_oferta_todavia_aplica(self):
        self.assertEqual(precio_unitario(475000, 314000, "Leales", date(2026, 12, 31)), 427500)

    def test_p8_oferta_vencida_vuelve_a_lista(self):
        # MO-202 Kit de distribución: lista 420.000, costo 281.000.
        self.assertEqual(precio_unitario(420000, 281000, "Nuevos u ocasionales", date(2027, 1, 1)), 420000)

    def test_los_descuentos_no_se_suman(self):
        # Campeones (5 %) durante la oferta (10 %): se aplica el 10 %, no el 15 %.
        p = calcular(59000, 34000, "Campeones", OFERTA_VIGENTE)
        self.assertEqual((p.descuento, p.precio_unitario), (0.10, 53100))

    def test_la_oferta_empieza_el_7_de_diciembre(self):
        self.assertEqual(precio_unitario(59000, 34000, None, date(2026, 12, 6)), 59000)
        self.assertEqual(precio_unitario(59000, 34000, None, date(2026, 12, 7)), 53100)


class ConLaBase(unittest.TestCase):
    """La regla aplicada sobre una base nueva, creada con init_db desde los CSV."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        db = Path(cls.tmp.name) / "carsystem.db"
        with redirect_stdout(StringIO()):
            create_database(db)
        cls.conn = sqlite3.connect(db)

    @classmethod
    def tearDownClass(cls):
        cls.conn.close()
        cls.tmp.cleanup()

    def test_los_8_casos_del_csv_con_lista_y_costo_de_la_base(self):
        # Cliente de cada segmento en rfm_clientes.csv; 'Desconocido' = sin cliente.
        cliente = {"Campeones": "C003", "Leales": "C001", "Por recuperar": "C005",
                   "Nuevos u ocasionales": "C006", "Desconocido": None}
        with (DATA_DIR / "ecommerce" / "casos-precio.csv").open(encoding="utf-8-sig", newline="") as f:
            casos = list(csv.DictReader(f))
        self.assertEqual(len(casos), 8)
        for c in casos:
            with self.subTest(caso=c["caso"]):
                p = precio_cliente(self.conn, c["sku"], cliente[c["segmento"]], date.fromisoformat(c["fecha"]))
                self.assertEqual(p.precio_lista, int(c["precio_lista"]))
                self.assertEqual(p.precio_piso, int(c["precio_piso"]))
                self.assertEqual(p.precio_unitario, int(c["precio_unitario_esperado"]))

    def test_cartera_rfm_cargada(self):
        n, = self.conn.execute("SELECT COUNT(*) FROM rfm_clientes").fetchone()
        self.assertEqual(n, 12)
        for segmento, descuento in self.conn.execute("SELECT segmento, descuento FROM rfm_clientes"):
            self.assertEqual(descuento, DESC_SEGMENTO[segmento])

    def test_ningun_precio_baja_del_margen_minimo(self):
        # Las 12 referencias × todos los segmentos × antes, durante y después de la oferta.
        fechas = [OFERTA["inicio"] - timedelta(days=1), OFERTA["inicio"], OFERTA["fin"], OFERTA["fin"] + timedelta(days=1)]
        filas = self.conn.execute(
            "SELECT p.sku, p.precio_cop, i.costo_promedio_cop FROM productos p JOIN inventario i USING (sku)"
        ).fetchall()
        self.assertEqual(len(filas), 12)
        for sku, lista, costo in filas:
            for segmento in [*DESC_SEGMENTO, None]:
                for fecha in fechas:
                    precio = precio_unitario(lista, costo, segmento, fecha)
                    with self.subTest(sku=sku, segmento=segmento, fecha=fecha):
                        self.assertLessEqual(precio, lista)
                        self.assertGreaterEqual(margen(precio, costo), MARGEN_MIN)

    def test_sku_inexistente(self):
        self.assertIsNone(precio_cliente(self.conn, "XX-999", "C003", SIN_OFERTA))


if __name__ == "__main__":
    unittest.main()
