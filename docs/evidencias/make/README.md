# Evidencias Make: seguimiento de cotización, SALIR y alerta de ROAS

Dos partes:

1. **Escenarios de Make**, configurados y probados por Cristina Tamayo (sección 1).
2. **Conexión de la API con Make**: la API envía los avisos y se probó primero con un receptor local y después contra Make (sección 2).

Fechas del 6 dic 2026, hora de Colombia. Datos de clientes ficticios. Las URL de los webhooks no aparecen en ningún archivo: funcionan como llaves y solo están en `backend/.env`.

## 1. Escenarios de Make (Cristina Tamayo)

El plan gratis de Make permite solo 2 escenarios activos. Por eso la alerta de ROAS va dentro de CS-BAJA-SALIR, en una segunda ruta del router (ver MAKE-13).

| Captura | Qué muestra |
|---|---|
| [MAKE-01](MAKE-01-escenarios.png) | CS-SEGUIMIENTO-COT y CS-BAJA-SALIR activos. CS-ALERTA-ROAS está apagado porque su función pasó a CS-BAJA-SALIR. |
| [MAKE-02](MAKE-02-seguimiento-diagrama.png) | Seguimiento: webhook, filtro "Trae cotizacion_id", espera de 2 min, mensaje 1, espera de 1 min, mensaje 2. Máximo 2 mensajes. |
| [MAKE-03](MAKE-03-filtro-autorizacion.png) | Solo sigue cotizaciones nuevas de clientes con autorización de datos "Sí" (Ley 1581). |
| [MAKE-04](MAKE-04-salir-roas-diagrama.png) | Router: la ruta 1 registra la baja SALIR; la ruta 2 envía la alerta de ROAS. |
| [MAKE-05](MAKE-05-filtro-roas.png) | La alerta solo sale si el estado es rojo o amarillo. |
| [MAKE-06](MAKE-06-historial-seguimiento.png) | Q900 (autorizada): 3 minutos, 10 operaciones, 2 correos. Q901 (sin autorización): 2 operaciones y se detuvo. |
| [MAKE-07](MAKE-07-historial-salir-roas.png) | Ejecuciones de la alerta de ROAS (14:52:17) y de la baja SALIR. |
| MAKE-08 y MAKE-09 | Los 2 correos de seguimiento de Q900, cada uno con el enlace SALIR. *Sin subir: muestran un correo personal; se suben cuando esté tapado.* |
| MAKE-10 | Alerta de IG-CMP01: ROAS de 0,09 frente a un umbral de 12,4, estado rojo, candidata a recorte. *Sin subir: muestra un correo personal; se sube cuando esté tapado.* |
| [MAKE-11](MAKE-11-salir-respuesta.png) | Respuesta que ve el cliente al pedir la baja. |
| [MAKE-12](MAKE-12-data-store.png) | Data store CS_SEGUIMIENTO: Q900 con 2 envíos y BAJA-C999 de la prueba SALIR. |
| [MAKE-13](MAKE-13-limite-plan.png) | Make pide pagar para activar más de 2 escenarios. |

En esas pruebas, Make recibió los datos a mano, desde el propio Make. La guía paso a paso (https://claude.ai/artifact/4eE3LDmPEk4vu4YSJxu8HA) y la configuración se prepararon con ayuda de IA (Claude) y las revisó el equipo.

## 2. Conexión de la API con Make

Código: `backend/make_webhooks.py`. Pruebas: `backend/tests/test_make_webhooks.py`. Actualización de una base ya creada: `backend/migrar_make.py`.

| Aviso | Cuándo lo envía la API | Qué envía |
|---|---|---|
| Seguimiento (`MAKE_WEBHOOK_SEGUIMIENTO_URL`) | Al crear una cotización (`POST /api/cotizaciones`), **solo si el cliente autorizó sus datos**. Sin autorización, ningún dato del cliente sale hacia Make. | `cotizacion_id`, `cliente_id`, `contacto`, `producto`, `autoriza_seguimiento`, `correo_destino`, `codigo_campana` |
| ROAS (`MAKE_WEBHOOK_ROAS_URL`) | Con `python make_webhooks.py roas`, desde `backend/`, cada vez que Marketing actualiza las cifras. La API no edita campañas, así que el envío no puede dispararse solo. | `codigo`, `nombre`, `segmento`, `inversion`, `ventas`, `ingresos`, `roas`, `roas_umbral`, `estado`. Sin `cliente_id`: así Make lo distingue de una baja SALIR. |

- **Si Make falla:** el aviso se envía en segundo plano (tarda menos de 1 ms en la API) y se reintenta una vez. El resultado queda en `backend/data/logs/make.jsonl`, sin la URL. Si Make no responde, la API contesta igual.
- **Semáforo del ROAS**, igual que el panel de campañas de Marketing: verde desde el umbral (12,4 particular, 6,2 taller); amarillo entre el equilibrio (3,09) y el umbral; rojo por debajo del equilibrio; `sin_datos` sin inversión.
- **Cifras de campañas:** salen de Marketing, en la tabla `campanas_enlaces` (`backend/data/campanas_enlaces.csv`): código de campaña (`IG-CMP01`, el mismo del enlace `?c=`), segmento, inversión, enlace y QR. En CMP-03 a CMP-05, la inversión es el costo estimado en horas del equipo; en el caso original es 0 porque no hubo pauta pagada. `campanas.csv` conserva los datos originales del caso y aporta las ventas e ingresos. La tabla la leen gerencia y el líder comercial (`GET /api/campanas_enlaces`); nadie la edita desde la API.
- **Campañas sin resultados** (IG-CMP06, recién lanzada) salen `sin_datos`, así que no generan alerta. Las pruebas detectaron que antes salían en rojo.
- **Correos:** `clientes.correo`, columna nueva. Para las pruebas, C001 (Taller La 80) usa `cliente_taller@email.com` y C007 (Daniel Torres) usa `cliente_particular@email.com`. Los dos clientes autorizaron sus datos.

### Pruebas

| Prueba | Resultado |
|---|---|
| Pruebas automáticas (`python -m unittest discover -s tests -t .`) | **13/13**: formato igual al ejemplo de Make, semáforo, las 6 campañas coinciden con el panel de Marketing, campaña sin resultados, base sin la tabla nueva, reintento, error registrado sin lanzar, la URL nunca va al registro, sin autorización no sale ningún dato |
| API real con un receptor local que imita a Make ([prueba_api_make_local.txt](prueba_api_make_local.txt)) | Q901 (C001) y Q902 (C007) se enviaron con su correo. Q903 (C002, sin autorización) **no salió**. Las 5 campañas se enviaron con el estado del panel: 4 rojas y CMP-03 verde. |
| ROAS con la tabla de Marketing y un receptor local ([prueba_roas_local.txt](prueba_roas_local.txt)) | Las 6 campañas salen con su código (`IG-CMP01`…`IG-CMP06`) y el estado del panel: 4 rojas, WA-CMP03 verde e IG-CMP06 sin datos. `GET /api/campanas_enlaces`: 200 para gerencia y líder, 403 para asesor y cliente. |
| Envío real de ROAS de la API a Make | **Make respondió 200 a las 5 campañas** (6 dic, 19:12), todavía con los códigos `CMP-01`…`CMP-05`. Se esperan 4 correos de alerta (las rojas); CMP-03, en verde, no genera correo. |
| Actualización de una base ya creada (`migrar_make.py`) sobre una copia | Agrega `clientes.correo`, `campanas_enlaces` (6 filas) y `base_conocimiento` (34 filas). La segunda corrida no hace nada. Las contraseñas no cambian. |
| Seguimiento real de la API a Make | **Pendiente.** Ver abajo. |

### Pendiente

1. **Seguimiento real.** `email.com` es un proveedor de correo real, no un dominio de prueba. Un envío a `cliente_taller@email.com` podría llegarle a una persona ajena. Para la prueba real hay que usar correos del equipo.
2. **Captura de las 4 alertas** que generó el envío real de la API, para completar esta evidencia.
3. **Servidor de AWS:** la base publicada no tiene `clientes.correo`, `campanas_enlaces`, `base_conocimiento` ni `rfm_clientes`. Desde `backend/`, con la API detenida: `python migrar_make.py`. No usar `init_db --force`, que borra las contraseñas.
4. **Enlaces de campaña en el portal:** los enlaces de Marketing usan `?c=IG-CMP01`, pero el portal lee `?campaign=` y solo acepta tres códigos antiguos (`frontend/src/comercial.js`, `campaignCodes`). Hoy ninguna visita por esos enlaces queda atribuida.
5. **`codigo_campana` va vacío en el seguimiento:** `cotizaciones` no guarda el código `?c=` de la campaña.
