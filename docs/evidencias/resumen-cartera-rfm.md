# Cartera segmentada RFM y regla de precio · resumen

**Confidencial: la cartera RFM solo la ve gerencia (guía nivel alto, sec. 4).** Casos ficticios del expediente: no se contacta a nadie real.
Hoja de cálculo: `cartera-rfm-carsystem.xlsx` (todo con fórmulas; los supuestos en azul sobre amarillo, hoja *Parametros*).

## Método
- Datos: ventas.csv (44 ventas, 3 jul a 29 sep 2026, 12 clientes), clientes.csv, productos.csv (precio), inventario.csv (costo promedio, INV-01) y cotizaciones.csv (96, cierre 45,8 %, COT-01).
- R = días sin comprar hasta el 30 sep 2026 · F = n.º de ventas · M = ingresos. Cada eje puntúa 3-2-1 por terciles de posición.
- Segmentos: **Campeones** (F=3 y R≥2) · **Leales** (R≥2 y F≥2) · **Por recuperar** (R=1 y F≥2) · **Nuevos u ocasionales** (F=1).

## Valor por segmento (observación)
| Segmento | Clientes | Ingresos | % ingresos | Margen | Conversión | Descuento decidido |
|---|---|---|---|---|---|---|
| Campeones | 4 (C003, C009, C004, C007) | 15.557.000 | 56,5 % | 31,9 % | 57,1 % | 5 % |
| Leales | 3 (C001, C008, C002) | 4.154.000 | 15,1 % | 35,2 % | 41,7 % | 3 % |
| Por recuperar | 2 (C011, C005) | 5.496.000 | 20,0 % | 30,6 % | 40,0 % | 5 % |
| Nuevos u ocasionales | 3 (C010, C012, C006) | 2.308.000 | 8,4 % | 34,7 % | 26,7 % | 0 % |
| **Total** | 12 | 27.515.000 | 100 % | 32,4 % | 45,8 % | |

- Un tercio de los clientes trae el 56,5 % del ingreso y convierte 57,1 %, frente al 45,8 % general.
- Dos particulares (C009 y C007) son Campeones con 6 y 5 compras. Eso choca con el recorrido de la guía («particular de una compra»).
- C009, el cliente más reciente y el segundo en ingresos, **no tiene autorización registrada**: recibe la regla de precio cuando cotiza, pero no se le escribe por iniciativa propia. Solo 8 de 12 clientes autorizan contacto.

## Hipótesis (sin verificar)
- C009 y C007 podrían ser mecánicos independientes o dueños de flota registrados como particulares. Hay que confirmarlo antes de tratarlos como talleres.
- La baja conversión de Nuevos u ocasionales (26,7 %) puede deberse a la demora para dar el precio (mediana de 4 h), no al precio.

## Regla de precio que aplica la API
```
precio_piso     = redondear_arriba(costo_promedio / (1 - margen_minimo), 100)
precio_unitario = min(precio_lista, max(redondear_arriba(precio_lista * (1 - descuento[segmento]), 100), precio_piso))
descuento = {"Campeones": 0.05, "Leales": 0.03, "Por recuperar": 0.05, "Nuevos u ocasionales": 0.00}  # otro segmento: 0
margen_minimo = 0.25  # decidido por la usuaria (gerencia), 6 dic 2026
```
- El precio nunca baja del piso ni sube sobre la lista. Margen más bajo de toda la matriz: 25,00 % (EL-402). Cumple.
- En batería (EL-401) y alternador (EL-402) el piso recorta el descuento: 369.400 y 662.700 en lugar del 5 % completo.
- Simulación **estimada**: con las mismas ventas del trimestre, la regla habría costado 1.087.700 COP de margen (32,4 % → 29,6 %).

## Pruebas de precio
Las pruebas vigentes son los **8 casos** de `backend/data/ecommerce/casos-precio.csv`. Reemplazan a las 6 de la primera versión de este resumen e incluyen la oferta de inauguración. Están en `backend/tests/test_precios.py` y pasan en verde. Detalle: `docs/ecommerce.md`, sección 3.

## Supuestos
- Fecha de corte 30 sep 2026. Terciles por posición (con 12 clientes cada grupo es muy pequeño).
- Margen mínimo de 25 %: lo decidió la usuaria (gerencia) el 6 dic 2026.
- Descuentos de 5, 3, 5 y 0 %: los propuso Marketing y los decidió la usuaria (gerencia) el 6 dic 2026.
- La simulación supone que el volumen de ventas no cambia con el descuento.

## Estado
- Oferta de inauguración: definida por E-Commerce (10 %, del 7 al 31 de diciembre de 2026). Es una regla aparte y no se suma al descuento RFM: se aplica el mayor.
- Punto de reorden (INV-01): `backend/data/ecommerce/punto-reorden.csv`.
- La API carga el segmento por cliente en la tabla `rfm_clientes`, que solo ve gerencia, y aplica la regla en `backend/precios.py`.

## Qué debe revisar otra persona
- E-Commerce: que la regla encaje con la oferta de inauguración. Seguridad: que la cartera solo se vea con rol de gerencia.

*Nota de IA: Claude apoyó el cálculo y la redacción con datos solo del expediente. La IA no fija precios: la regla la decide el equipo.*
