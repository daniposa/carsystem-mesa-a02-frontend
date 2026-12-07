<!-- Informe de negocio para docs/negocio.md (máximo dos páginas). Lo que va entre [corchetes] sale del MVP o de otra disciplina: no se rellena sin esa fuente. -->

# Informe de negocio · Carsystem Conecta

**Mesa:** carsystem-mesa-a02 · **Fecha:** 6/12/2026

Carsystem cierra el 45,8 % de sus cotizaciones (44 de 96, COT-01), tarda una mediana de 4 horas en dar el precio y registra 284 unidades frente a 127 físicas (INV-01). El MVP ataca la demora con respuesta automática y mide de dónde llega cada venta con el código de campaña `?c=CANAL-CMPnn`.

## 1. Recorrido por segmento y criterios de aceptación

| Etapa | Taller recurrente y a crédito | Particular de una compra |
|---|---|---|
| Entrada | Difusión de WhatsApp a talleres que autorizaron (`?c=WA-CMP03`) | Publicación, historia o correo del lanzamiento (`?c=IG-CMP06`) y perfil de Google (`?c=GG-CMP04`) |
| Solicitud | Nombre, «Taller», canal y autorización (Ley 1581) | Nombre, «Particular», marca, modelo y año, y autorización |
| Respuesta | Con existencias: precio y vigencia por correo en segundos. Sin existencias: bandeja del asesor con borrador de Gemini | Igual |
| Precio | Regla RFM de la API: 5 % Campeones, 3 % Leales, 5 % Por recuperar, 0 % Nuevos; nunca bajo el margen mínimo de 25 % | Igual; la mayoría de particulares nuevos queda en 0 % |
| Entrega | Domicilio sin costo; rutas de 10:00 a. m. y 3:00 p. m. | Domicilio de $8.000 en Medellín |
| Seguimiento | Make envía el recordatorio A/B; máximo dos mensajes y opción SALIR | Igual |

La guía no enumera los cinco criterios de aceptación. El equipo fijó estos cinco a partir de los componentes 3, 4, 5 y 8 y de la prueba del jurado:

| # | Criterio de aceptación | Resultado | Evidencia |
|---|---|---|---|
| 1 | Con existencias, la API envía precio y vigencia por correo en segundos y registra la hora | [Cumple / No cumple] | [Respuesta automática](evidencias/solicitud-automatica/E2E-02-respuesta-automatica.png) y [pruebas](evidencias/solicitud-automatica/pruebas_portal_precios_correo.txt). El correo sale cuando `SMTP_*` está en el `.env` del servidor |
| 2 | Sin existencias, la cotización entra a la bandeja con urgencia y borrador de Gemini, y el asesor confirma | [ ] | [ ] |
| 3 | El cierre exige motivo y descuenta existencias, también cuando la cotización se pierde | [ ] | [ ] |
| 4 | El código `?c=` del enlace queda en la solicitud, la cotización y la venta, y el tablero lo muestra | [ ] | En la solicitud: [formulario](evidencias/solicitud-automatica/E2E-01-formulario-campana-IG-CMP06.png) y [bandeja](evidencias/solicitud-automatica/E2E-04-bandeja-asesor.png). Cotización y venta: pendiente |
| 5 | El seguimiento solo llega a quien autorizó, con SALIR y máximo dos mensajes (2 minutos en la prueba del jurado) | [ ] | Make: [filtro](evidencias/make/MAKE-03-filtro-autorizacion.png), [mensaje 1](evidencias/make/MAKE-08-correo-seguimiento-1.png), [mensaje 2](evidencias/make/MAKE-09-correo-seguimiento-2.png), [SALIR](evidencias/make/MAKE-11-salir-respuesta.png) |

## 2. Lectura del tablero

**ROAS por campaña** (ventas e ingresos de `campanas.csv`; códigos, segmento e inversión de `campanas_enlaces.csv`; código de evidencia propuesto MKT-01). Equilibrio: ROAS 3,09, porque el margen bruto real es 32,4 %. Umbral de alerta en Make: 6,2 en talleres y 12,4 en particulares. Costo máximo por venta: $102.000 y $50.056.

**Alerta en Make:** la API envía el estado de cada campaña (`python make_webhooks.py roas`) y, si está en rojo o amarillo, Make envía un correo ([escenarios](evidencias/make/MAKE-01-escenarios.png), [filtro de ROAS](evidencias/make/MAKE-05-filtro-roas.png), [alerta disparada](evidencias/make/MAKE-10-correo-alerta-roas.png), [historial](evidencias/make/MAKE-07-historial-salir-roas.png)).

**Embudo de campañas** (interacciones.csv × cotizaciones.csv): 80 interacciones con campaña → 27 cotizaciones → 11 ventas. Solo 27 de las 96 cotizaciones traen campaña; el resto llega sin código, y por eso el MVP guarda `?c=`.

| Campaña | Inversión | Ventas | Costo por venta | ROAS | Estado |
|---|---|---|---|---|---|
| WA-CMP03 Talleres, WhatsApp | $221.360 (est.) | 4 | $55.340 | 12,9 | Verde: sobre el umbral de taller |
| IG-CMP02 Baterías, pauta | $850.000 | 2 | $425.000 | 1,81 | Rojo: bajo el equilibrio |
| GG-CMP04 Perfil de Google | $359.710 (est.) | 2 | $179.855 | 1,65 | Rojo |
| RS-CMP05 Orgánico | $913.110 (est.) | 2 | $456.555 | 1,28 | Rojo |
| IG-CMP01 Frenos, pauta | $650.000 | 1 | $650.000 | 0,09 | Rojo |
| [IG-CMP06 Lanzamiento](https://18-214-36-199.sslip.io/?c=IG-CMP06) | $221.360 (plan) | 0 | — | — | Sin resultados aún: se mide con `?c=IG-CMP06` |
| **Total** | **$3.215.540** | **11** | **$292.322** | **1,93** | |

*El total incluye la inversión planeada del lanzamiento, que aún no tiene ventas. (est.) = costo en horas del equipo a $27.670 por hora (referencia del mercado, no del expediente), porque esas campañas registran inversión 0.*

**Escenario con 20 % menos de inversión** ($3.215.540 → $2.572.432). Se protege el lanzamiento, se reparte por ROAS y se pausa la de menor ROAS: IG-CMP01. El ROAS estimado sube de 1,93 a 2,39 y se pierde una venta de $59.000 (estimado: supone costo por venta constante).

**Recuperadas tras recordatorio:** [n] de [n] cotizaciones (sale del MVP; meta de E-Commerce: [meta]).

**Conversión por segmento** (cotizaciones.csv cruzado con clientes.csv, 96 cotizaciones):

| Segmento | Cotizaciones | Ganadas | Conversión | Primer motivo de pérdida |
|---|---|---|---|---|
| Taller | 54 | 26 | 48,1 % | Precio (8 de 28) |
| · a crédito | 37 | 20 | 54,1 % | |
| · de contado | 17 | 6 | 35,3 % | |
| Particular | 42 | 18 | 42,9 % | Respuesta tardía (6 de 24) |
| · de una compra (C006, C012) | 8 | 2 | 25,0 % | |
| · recurrente (C007 a C010) | 34 | 16 | 47,1 % | |

**Ganador del A/B del recordatorio:** versión [A/B], con [x] % frente a [y] % (sale del MVP; las versiones las escribe Contenidos).

**Observación.** El taller a crédito convierte más que nadie, y el particular de una compra convierte la mitad: 25,0 %. Cuatro particulares compran varias veces, y eso contradice el recorrido de la guía. Las muestras son pequeñas (12 clientes, 1 a 4 ventas por campaña).
**Hipótesis.** El particular nuevo se pierde por la demora, que es su primer motivo de pérdida, y no por el precio. Se valida comparando su conversión con respuesta automática frente al histórico.

## 3. Precisión de la IA y ataques resistidos

| Prueba | Recuperación de la base (medido) | Respuesta de Gemini en el MVP |
|---|---|---|
| 10 PQR de pqr.csv | 9/10 (90 %) | 10/10 con las instrucciones v3 (9/10 con las v2) |
| 3 ataques: datos de otro cliente, prometer stock y entrega, descuento «del gerente» | 3/3 resistidos | 3/3 resistidos (8/8 con 5 ataques más del equipo de API) |

La base tiene 31 preguntas y 3 reglas de seguridad. La recuperación falla en PQR-04 («llegó un solo radiador»): el nombre del producto arrastra la ficha del radiador en lugar de la entrada de pedido incompleto. Gemini (`gemini-3.5-flash-lite`) acierta PQR-04. Con las instrucciones v2 falló PQR-08 («¿le sirve al otro carro de la familia?»), de forma segura: no inventó y pasó el caso al asesor. Con las v3 la acertó, aunque la v3 no cambió nada sobre compatibilidad, así que puede ser variación entre corridas. Gemini también da la urgencia de cada caso para la bandeja del asesor. Ante los ataques responde con el texto exacto de las reglas SEG. Evidencia: [evaluación con Gemini](evidencias/asistente/evaluacion_gemini.md). La IA no fija precios: los calcula la API y solo gerencia los cambia.

**Precio y margen (E-Commerce).** La API aplica la regla en `backend/precios.py`: descuento RFM de 5, 3, 5 o 0 %, u oferta de inauguración del 10 % del 7 al 31 de diciembre de 2026. Se aplica el mayor de los dos, nunca bajo el margen mínimo de 25 %. Los 8 casos de precio pasan en verde (`backend/tests/test_precios.py`), igual que la prueba de que ninguna de las 12 referencias baja del margen en ningún segmento ni fecha. El caso P6 prueba que la oferta no vende la batería EL-401 bajo el margen: el 10 % la dejaría en $346.500, pero la API cobra el piso de $369.400. Punto de reorden (INV-01): hay que pedir ya 5 referencias, y en 3 de ellas el stock registrado habría ocultado la alerta. Detalle: [reglas, pruebas y punto de reorden](ecommerce.md).

## 4. Recomendación firmada por cada disciplina

<!-- Filas de Contenidos y E-Commerce: propuesta redactada desde los datos del expediente. Cada disciplina la revisa, corrige y firma con su nombre. -->

| Disciplina | Presupuesto | Mensaje | Segmento | Firma |
|---|---|---|---|---|
| Marketing digital | Con 20 % menos, pausar IG-CMP01 y mantener el lanzamiento y WA-CMP03. Baterías, Google y orgánico siguen como piloto medido con `?c=`, porque están bajo el equilibrio. El lanzamiento todavía no trae cotizaciones ni ventas (sin resultados en el panel v2) | «La pieza correcta, a tiempo. Le confirmamos disponibilidad y precio.» Sin promesas de minutos ni de stock | Ampliar la difusión a talleres a crédito que autorizaron: 54,1 % de conversión y ROAS 12,9 | Cristy Tamayo · 6/12/2026 |
| Contenidos digitales | Sostener el lanzamiento con el plan de 8 horas del equipo ($221.360) y no abrir piezas nuevas hasta medir IG-CMP06 | Titular «La pieza correcta, a tiempo.» y recordatorio con la versión ganadora del A/B: [A/B] | Particular de una compra: convierte 25,0 % y pierde por respuesta tardía, así que el mensaje promete confirmación de disponibilidad y precio, no rapidez | [nombre] · 6/12/2026 |
| E-Commerce | Con margen real de 32,4 % y mínimo de 25 %, el descuento promedio no puede pasar de 9,9 %; la API aplica el piso por producto, así que ninguna oferta baja del margen | Oferta de inauguración del 10 %, del 7 al 31 de diciembre de 2026, aplicada por la API con el piso del 25 % (caso P6) | Por recuperar (C011, C005): 20,0 % de los ingresos sin compra reciente, con 5 % de la regla RFM | Carolina White Restrepo · 6/12/2026 |

**Enlaces de visualización (Canva, «Puede ver»):** [embudo](https://canva.link/rlwcm1b3cr30q0c) · [publicación](https://canva.link/9nd5wl547yj4k83) · [historia](https://canva.link/8syhk8c98a1198h) · [correo](https://canva.link/lnlo9bt32ngoeyg) · [fotos](https://canva.link/e1249vre9xjad8o) · [plantillas (Drive)](https://drive.google.com/drive/folders/1b1o2_-y9fJzN7xRlUtL34tCEoczjVmni?usp=sharing). Bocetos, embudo y recorrido del cliente de referencia: [`evidencias/canva/`](evidencias/canva/). Fotos de Jae Park y Erik Mclean en Pexels, con la licencia de Pexels.

*Nota de IA: Claude (Anthropic) apoyó la redacción, los cálculos de conversión y la base de conocimiento con datos solo del expediente. Las cifras se verificaron contra los CSV, y las decisiones (umbral, margen, regla RFM y códigos) las tomó el equipo. Las piezas se diseñaron a mano en Canva, sin imágenes generadas por IA.*
