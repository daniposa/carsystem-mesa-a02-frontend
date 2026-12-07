# E-Commerce · reglas de precio, oferta de inauguración, pruebas y punto de reorden

Fuentes del expediente: ventas.csv, clientes.csv, cotizaciones.csv, productos.csv e inventario.csv (INV-01). Lo decidido por el equipo: margen mínimo 25 %, descuentos RFM 5/3/5/0 % y oferta de inauguración del 10 %, vigente del 7 al 31 de diciembre de 2026.

## 1. Reglas de venta
| Regla | Valor |
|---|---|
| Margen mínimo (piso) | 25 % sobre el precio de venta: `piso = redondear_arriba(costo_promedio / 0,75, 100)` |
| Descuento por segmento RFM | Campeones 5 % · Leales 3 % · Por recuperar 5 % · Nuevos u ocasionales 0 % · segmento desconocido 0 % |
| Oferta de inauguración | 10 % en todas las referencias, del **7 dic 2026 al 31 dic 2026** (fechas incluidas) |
| ¿Se suman? | No. Se aplica el **mayor** de los dos descuentos |
| Precio final | `precio = min(lista, max(redondear_arriba(lista × (1 − descuento), 100), piso))` |
| Quién cambia precios | Solo gerencia (control 2). Gemini no fija precios |

**Valor por segmento:** está en la hoja `Valor_segmento` de la cartera RFM (`docs/evidencias/cartera-rfm-carsystem.xlsx`; resumen en `docs/evidencias/resumen-cartera-rfm.md`). Campeones trae el 56,5 % de los ingresos, Leales el 15,1 %, Por recuperar el 20,0 % y Nuevos u ocasionales el 8,4 %.

## 2. Regla en la API
Está en `backend/precios.py`. El segmento de cada cliente sale de la tabla `rfm_clientes`, cargada desde `backend/data/rfm_clientes.csv`, que solo ve gerencia. El asesor consulta el precio en `GET /api/precios/{sku}?cliente_id=`: recibe el precio, el descuento y si se aplicó el piso, pero no el segmento ni el costo. Este es el núcleo de la regla:
```python
import math
from datetime import date

MARGEN_MIN = 0.25
DESC_SEGMENTO = {"Campeones": 0.05, "Leales": 0.03, "Por recuperar": 0.05, "Nuevos u ocasionales": 0.0}
OFERTA = {"descuento": 0.10, "inicio": date(2026, 12, 7), "fin": date(2026, 12, 31)}

def _arriba(x, paso=100):
    return math.ceil(round(x, 6) / paso) * paso

def precio_unitario(lista: int, costo: float, segmento: str, fecha: date) -> int:
    piso = _arriba(costo / (1 - MARGEN_MIN))
    d_seg = DESC_SEGMENTO.get(segmento, 0.0)
    d_of = OFERTA["descuento"] if OFERTA["inicio"] <= fecha <= OFERTA["fin"] else 0.0
    d = max(d_seg, d_of)
    return int(min(lista, max(_arriba(lista * (1 - d)), piso)))
```
La fecha la pone el servidor, nunca el navegador. En las pruebas se pasa una fecha fija.

## 3. Casos de precio → pruebas automáticas
Archivo: `backend/data/ecommerce/casos-precio.csv`. Las pruebas están en `backend/tests/test_precios.py`, con el **precio esperado** como valor fijo. También comprueban los 8 casos contra la lista y el costo de la base, y que ninguna de las 12 referencias baje del margen en ningún segmento ni fecha. Para correrlas, desde `backend/`: `.venv/Scripts/python -m unittest tests.test_precios -v` (en Linux, `.venv/bin/python`). Resultado: 14 pruebas en verde ([evidencia](evidencias/ecommerce/pruebas_precios.txt)). La respuesta automática del portal usa esta misma regla ([evidencia](evidencias/solicitud-automatica/README.md)).

| Caso | Qué prueba | Segmento | SKU | Fecha | Descuento aplicado | Precio esperado | Margen |
|---|---|---|---|---|---|---|---|
| P1 | Descuento de segmento, margen alto | Campeones | FI-601 | 15 ene 2027 | 5 % | 56.100 | 39,39 % |
| P2 | El piso corta el descuento (alternador, el de menor margen) | Por recuperar | EL-402 | 15 ene 2027 | 5 % → piso | 662.700 | 25,00 % |
| P3 | Descuento intermedio | Leales | RE-501 | 15 ene 2027 | 3 % | 460.800 | 31,86 % |
| P4 | Segmento no reconocido paga lista | Desconocido | FR-101 | 15 ene 2027 | 0 % | 128.000 | 35,94 % |
| P5 | Oferta de inauguración vigente | Nuevos u ocasionales | FI-601 | 10 dic 2026 | 10 % | 53.100 | 35,97 % |
| **P6** | **La oferta de inauguración no baja del margen mínimo** | Campeones | EL-401 | 10 dic 2026 | 10 % → piso | **369.400** | **25,01 %** |
| P7 | Último día de la oferta, todavía aplica | Leales | RE-501 | 31 dic 2026 | 10 % | 427.500 | 26,55 % |
| P8 | Oferta vencida: vuelve a lista | Nuevos u ocasionales | MO-202 | 1 ene 2027 | 0 % | 420.000 | 33,10 % |

```python
# backend/tests/test_precios.py (extracto)
from datetime import date
from precios import precio_unitario

def test_p6_oferta_no_baja_del_margen_minimo():
    # EL-401 Batería: lista 385.000, costo 277.000. 10 % daría 346.500 (margen 20,1 %).
    assert precio_unitario(385000, 277000, "Campeones", date(2026, 12, 10)) == 369400
```

### Pregunta del jurado: «¿Qué caso de precio prueba que la oferta de inauguración no vende por debajo del margen mínimo?»
**El caso P6.** La batería EL-401 cuesta $277.000 y tiene precio de lista de $385.000, con un margen de lista del 28,1 %. El 10 % de la oferta la dejaría en $346.500, con un margen del 20,1 %, por debajo del mínimo. La API aplica el piso de $369.400, así que el margen queda en 25,01 %. P2 prueba lo mismo con el descuento de segmento en el alternador.

## 4. Punto de reorden (INV-01)
Fórmula: `punto de reorden = redondear_arriba(demanda diaria × días de reposición + stock mínimo)`.
- **Demanda diaria:** unidades vendidas de julio a septiembre ÷ 92 días.
- **Stock mínimo:** es el stock de seguridad que ya define inventario.csv.
- **Contra qué se compara:** con el **stock físico**, no con el registrado. INV-01 muestra 284 unidades registradas frente a 127 físicas.

| SKU | Producto | Punto de reorden | Stock registrado | Stock físico | ¿Pedir ya? |
|---|---|---|---|---|---|
| FR-101 | Pastillas de freno | 16 | 28 | 12 | **Sí** (con el registrado no se habría pedido) |
| MO-201 | Filtro de aceite | 21 | 65 | 18 | **Sí** (con el registrado no se habría pedido) |
| EL-401 | Batería 12V | 11 | 9 | 7 | **Sí** |
| RE-501 | Radiador | 6 | 8 | 6 | **Sí** |
| FI-601 | Filtro de aire | 17 | 45 | 15 | **Sí** (con el registrado no se habría pedido) |
| Resto (7 SKU) | | 3 a 11 | | sobre el punto | No |

El detalle de las 12 referencias está en `backend/data/ecommerce/punto-reorden.csv`. **Lectura:** con el stock de la hoja, 3 de las 5 referencias a pedir no habrían disparado la alerta. Por eso el punto de reorden se compara con el conteo físico.

## 5. Recomendación de segmento (para la firma de E-Commerce)
- **Priorizar el segmento Por recuperar** (C011 y C005, talleres que autorizaron contacto). Trae el 20,0 % de los ingresos y su ticket es el más alto, $916.000, pero lleva más tiempo sin comprar.
- **Regla:** 5 % de descuento por segmento o 10 % de la oferta de inauguración mientras esté vigente, siempre con el piso de 25 %.
- **Margen:** el resultante queda entre 25,0 % y 30,6 %.

## 6. Piezas en Canva (hechas a mano por Cristina Tamayo)
- Plantillas, entre ellas la de la tarjeta de producto: [carpeta de Drive del equipo](https://drive.google.com/drive/folders/1b1o2_-y9fJzN7xRlUtL34tCEoczjVmni?usp=sharing).
- En el MVP, la tarjeta de producto la dibuja `SKIN.productCard` (`backend/frontend/src/comercial.js`) y se ve en Inicio (4 destacados), Catálogo y Particulares (2 destacados).
- Diagrama del embudo: https://canva.link/rlwcm1b3cr30q0c
- Diagrama del recorrido del cliente por segmento (taller y particular, de la entrada a Make): [diagrama](evidencias/canva/REFERENCIA-diagrama-recorrido-cliente.pdf).
