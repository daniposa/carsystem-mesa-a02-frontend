# Solicitud de cotización y respuesta automática (componentes 2 y 3)

## Qué hace el MVP
1. El cliente abre el portal, con o sin enlace de campaña (`?c=IG-CMP06`), arma su pedido y pide la cotización. Puede hacerlo sin iniciar sesión; con sesión, el pedido queda en su cuenta.
2. El formulario pide nombre, tipo de cliente, vehículo, contacto (correo o celular) y la autorización de la Ley 1581. Sin la autorización, no se envía.
3. La API (`POST /api/portal/solicitudes`, en `backend/portal.py`) valida los datos y guarda una solicitud por línea del pedido, con el código de campaña. Solo acepta códigos que existen en `campanas_enlaces`; un código desconocido queda «sin canal».
4. **Con existencias** (según el conteo físico, INV-01), la API calcula el precio con la regla de E-Commerce (`backend/precios.py`): el mayor descuento entre la regla de gerencia, el segmento RFM del cliente y la oferta de inauguración, sin bajar del margen mínimo de 25 %. La vigencia es de 3 días y, con el precio de la oferta, no pasa del 31 de diciembre. Registra la respuesta automática con su hora y la solicitud queda «cotizada». Si el contacto es un correo, se lo envía en segundo plano (`backend/correo.py`): un solo correo por pedido.
5. **Sin existencias**, la solicitud queda «abierta» en la bandeja del asesor, donde Gemini sugiere y el asesor confirma.

El correo sale por SMTP con las variables `SMTP_*` de `backend/.env`. Sin ellas, la respuesta se registra igual: el cliente ve el precio en pantalla y `respuestas.correo_estado` queda en `no_configurado`. Si el envío falla, queda en `error` y la cotización no se pierde. Si el contacto es un celular, queda en `sin_correo`.

Controles:
- Validación de cada campo, con rechazo de saltos de línea en el correo para que no se puedan inyectar cabeceras.
- Consultas parametrizadas.
- Límite de solicitudes por minuto y por dirección (`PORTAL_LIMITE_MINUTO`).

El precio y la fecha los pone la API, nunca el navegador ni Gemini.

## La base de datos
La base no se sube al repositorio. La API la crea al arrancar si no existe y, si ya existe, le agrega lo que falte sin borrar datos ni contraseñas (`init_db.upgrade_database`). Lo que agrega:
- la tabla `rfm_clientes`
- la columna `respuestas.correo_estado`
- las vistas `v_tiempo_respuesta` y `v_embudo_campana`
- los triggers de cierre

`migrar_make.py` solo hace falta en el servidor para llenar `clientes.correo`.

## Evidencias
| Archivo | Qué muestra |
|---|---|
| [E2E-01-formulario-campana-IG-CMP06.png](E2E-01-formulario-campana-IG-CMP06.png) | El enlace `?c=IG-CMP06` abre el formulario con «Campaña: IG-CMP06» (prueba 1 del jurado) |
| [E2E-02-respuesta-automatica.png](E2E-02-respuesta-automatica.png) | Con existencias: precio, total y vigencia en segundos, y «Le enviamos esta cotización a su correo» |
| [E2E-03-sin-existencias-bandeja.png](E2E-03-sin-existencias-bandeja.png) | Sin existencias: la solicitud pasa al asesor |
| [E2E-04-bandeja-asesor.png](E2E-04-bandeja-asesor.png) | Las dos solicitudes en la bandeja real del asesor, con su estado y el código IG-CMP06 |
| [e2e_portal_resultado_correo_real.txt](e2e_portal_resultado_correo_real.txt) | La prueba en Chrome con correo real a la cuenta del equipo: 0 errores de JavaScript y 0 errores de la API |
| [pruebas_portal_precios_correo.txt](pruebas_portal_precios_correo.txt) | 66 pruebas automáticas del backend y 48 del asistente de PQR, todas en verde |
| [regresion_y_migracion.txt](regresion_y_migracion.txt) | La API arranca con una base nueva y con una base anterior a E-Commerce, y la completa sin borrar datos |

Qué cubren las 66 pruebas del backend:

| Tema | Qué comprueban |
|---|---|
| Precio (`test_precios`) | Los 8 casos de `casos-precio.csv`, incluido P6: la oferta del 10 % no baja del margen mínimo |
| Precio en el portal | Lista fuera de la oferta, oferta, P6, vigencia, descuento RFM y el mayor de los tres descuentos |
| Correo | Un solo correo por carrito; con celular no se envía; sin SMTP no dice que se envió; si el envío falla la cotización queda; sin existencias no hay correo; no se pueden inyectar cabeceras |
| Atribución de campaña | Embudo por código, de la solicitud a la venta |
| Cierre | `perdida` exige motivo; `ganada` descuenta el conteo físico y reabrir lo devuelve; no se vende más de lo que hay |
| Tiempo de respuesta (KPI 1) | La respuesta automática entra en `v_tiempo_respuesta` |
| Actualización de una base anterior | La base se completa y una segunda corrida no repite nada |
| Pruebas que ya existían | Portal y avisos a Make |

Las capturas son de una base desechable con datos ficticios, creada el 6 de diciembre de 2026, antes de la oferta de inauguración: por eso el precio es el de lista. Las horas de la bandeja están en UTC, el formato que guarda la base.

## Cómo repetirlo
- Pruebas automáticas, desde `backend/`: `.venv/Scripts/python -m unittest -v tests.test_precios tests.test_portal tests.test_integracion_ecommerce tests.test_make_webhooks`. Usan una base temporal y apagan el SMTP real.
- Asistente de PQR, desde `backend/`: `.venv/Scripts/python -m unittest discover -s asistente/tests -t .`
- Prueba en Chrome, desde la raíz del repositorio: `backend/.venv/Scripts/python -I backend/tests/e2e_portal.py backend docs/evidencias/solicitud-automatica <carpeta temporal>`. Con `--correo-real` envía el correo a la cuenta de `SMTP_USER`. Crea su propia base desechable.

## Cómo contar las cotizaciones del lanzamiento
En la vista `v_embudo_campana` (tablero de Marketing), o en SQL:

```sql
SELECT * FROM v_embudo_campana WHERE codigo_campana = 'IG-CMP06';
```
