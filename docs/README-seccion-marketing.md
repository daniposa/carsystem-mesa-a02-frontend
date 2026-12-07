## Marketing digital: cómo comprobarlo

**Pregunta del jurado:** «Si la inversión baja 20 %, ¿qué campañas mantiene y cuántas cotizaciones trajo el lanzamiento?»

**Respuesta.**
- Con 20 % menos, la inversión baja de $3.215.540 a $2.572.432. Se pausa CMP-01 (frenos, pauta), que tiene ROAS 0,09.
- Se mantienen el lanzamiento IG-CMP06, WA-CMP03 (talleres, ROAS 12,9, la única sobre su umbral), IG-CMP02, GG-CMP04 y RS-CMP05. Estas tres últimas siguen como piloto medido.
- El ROAS estimado sube de 1,93 a 2,39.
- El lanzamiento IG-CMP06 todavía no trae cotizaciones ni ventas: en el embudo del panel v2 aparece «sin resultados aún» (— → — → —). Se mide con `?c=IG-CMP06`. Evidencia: [embudo por campaña](evidencias/canva/REFERENCIA-mkt-embudo-campanas-base.pdf).

**Pasos para verificarlo**
1. **Código desde el enlace.** Abra `https://18-214-36-199.sslip.io/?c=IG-CMP06` y envíe una solicitud con un cliente ficticio. El formulario muestra «Campaña: IG-CMP06» y la API guarda el código en la solicitud (`solicitudes.codigo_campana`). Evidencia: [formulario con la campaña](evidencias/solicitud-automatica/E2E-01-formulario-campana-IG-CMP06.png) y [bandeja con el código](evidencias/solicitud-automatica/E2E-04-bandeja-asesor.png).
   - **Pendiente en el MVP (6 dic):** `cotizaciones` y `ventas` todavía no tienen columna de código. Al cerrar una solicitud como venta, el código se lee de la solicitud.
   - Los códigos, enlaces y QR de cada campaña están en `backend/data/campanas_enlaces.csv` (tabla `campanas_enlaces`).
2. **Cotizaciones del lanzamiento.** En el tablero, filtre el código IG-CMP06. Las cotizaciones y las ventas de ese código son la respuesta a la segunda parte de la pregunta.
3. **ROAS, embudo y costo máximo por venta.** Están en `docs/evidencias/panel-campanas-v2.xlsx`, en las hojas Campanas y Parametros.
   - Umbral: 6,2 en talleres y 12,4 en particulares.
   - Costo máximo por venta: $102.000 en talleres y $50.056 en particulares.
   - Embudo: 80 interacciones, 27 cotizaciones con campaña y 11 ventas.
4. **Escenario con 20 % menos.** Está en la hoja Escenario-20 del mismo archivo.
5. **Alerta de ROAS en Make.** La API envía el estado de cada campaña al webhook con `python make_webhooks.py roas` (desde `backend/`), y Make envía un correo de alerta si el estado es rojo o amarillo. Las campañas sin resultados, como IG-CMP06, salen `sin_datos` y no generan alerta. Detalle y pruebas: `docs/evidencias/make/README.md`. Evidencia: `docs/evidencias/make/MAKE-10-correo-alerta-roas.png`. La URL del webhook va solo en `.env`.
6. **Informe.** La lectura del tablero y la recomendación de Marketing están en `docs/negocio.md`, en las secciones 2 y 4.
