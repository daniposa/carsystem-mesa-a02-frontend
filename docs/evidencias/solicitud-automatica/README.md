# Solicitud de cotización y respuesta automática (componentes 2 y 3)

## Qué hace el MVP
1. El cliente abre el portal, con o sin enlace de campaña (`?c=IG-CMP06`), y pide una cotización. No necesita iniciar sesión.
2. El formulario pide nombre, tipo de cliente, vehículo, repuesto, cantidad, correo y la autorización de la Ley 1581. Sin la autorización, no se envía.
3. La API (`POST /api/publico/solicitud`, en `backend/solicitud_publica.py`) valida los datos y guarda la solicitud con el código de campaña. Solo acepta códigos que existen en `campanas_enlaces`; un código desconocido queda «sin canal».
4. **Con existencias** (según el conteo físico, INV-01), la API calcula el precio con la regla de E-Commerce (`backend/precios.py`) y una vigencia de 3 días. Durante la oferta, la vigencia no pasa del 31 de diciembre. Registra la respuesta automática con la hora y los segundos que tardó, y envía el correo. La solicitud queda «cotizada».
5. **Sin existencias**, la solicitud queda «abierta» en la bandeja del asesor, donde Gemini sugiere y el asesor confirma.

El correo sale por SMTP con las variables `SMTP_*` de `backend/.env`. Sin ellas, la respuesta se registra igual: el cliente ve el precio en pantalla y `respuestas.correo_estado` queda en `no_configurado`. Si el envío falla, queda en `error` y la solicitud no se pierde.

Controles: validación de cada campo con rechazo de saltos de línea (evita inyectar cabeceras en el correo), consultas parametrizadas y un límite de 10 solicitudes cada 10 minutos por dirección, para que el formulario no sirva para enviar spam. El precio lo calcula la API, nunca el navegador ni Gemini.

## Evidencias
| Archivo | Qué muestra |
|---|---|
| [E2E-01-formulario-campana-IG-CMP06.png](E2E-01-formulario-campana-IG-CMP06.png) | El enlace `?c=IG-CMP06` abre el formulario con «Campaña: IG-CMP06» (prueba 1 del jurado) |
| [E2E-02-respuesta-automatica.png](E2E-02-respuesta-automatica.png) | Con existencias: precio, total y vigencia en segundos |
| [E2E-03-sin-existencias-bandeja.png](E2E-03-sin-existencias-bandeja.png) | Sin existencias: la solicitud pasa al asesor |
| [E2E-04-bandeja-asesor.png](E2E-04-bandeja-asesor.png) | Las dos solicitudes en la bandeja real del asesor, con su estado y el código IG-CMP06 |
| [e2e_portal_resultado.txt](e2e_portal_resultado.txt) | La prueba completa en Chrome: 0 errores de JavaScript, 0 errores de la API y lo que quedó en la base |
| [pruebas_solicitud_publica.txt](pruebas_solicitud_publica.txt) | 14 pruebas automáticas del endpoint: precio, oferta, piso, correo enviado o fallido, código de campaña, Ley 1581, datos inválidos y límite |
| [regresion_y_migracion.txt](regresion_y_migracion.txt) | Las 89 pruebas del proyecto (incluidas las 48 del asistente de PQR) siguen en verde, y la migración de una base anterior funciona |

Las capturas son de una base desechable con datos ficticios, creada el 6 de diciembre de 2026, antes de la oferta de inauguración: por eso el precio es el de lista. Las horas de la bandeja están en UTC, el formato que guarda la base.

## Cómo repetirlo
- Pruebas automáticas, desde `backend/`: `.venv/Scripts/python -m unittest tests.test_solicitud_publica tests.test_precios -v`
- Prueba en Chrome, desde la raíz del repositorio: `backend/.venv/Scripts/python -I backend/tests/e2e_portal.py backend docs/evidencias/solicitud-automatica <carpeta temporal>`. Crea su propia base y no toca `data/carsystem.db`.
- En el servidor, con la API detenida y desde `backend/`: `python migrar_make.py`. Agrega las columnas y tablas nuevas sin borrar contraseñas.

## Cómo contar las cotizaciones del lanzamiento
Con gerencia o el asesor, en `/api/solicitudes`, filtre `codigo_campana = IG-CMP06`. En SQL:

```sql
SELECT COUNT(*) AS solicitudes,
       SUM(estado = 'cotizada') AS con_precio_automatico,
       SUM(estado = 'ganada') AS ventas
FROM solicitudes WHERE codigo_campana = 'IG-CMP06';
```
