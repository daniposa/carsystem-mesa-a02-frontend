# Carsystem — Frontend

La API (FastAPI) sirve los dos portales. Todos los datos salen del backend: el frontend no trae productos, clientes, pedidos ni respuestas escritos en el código.

## Versión publicada

- Portal de clientes: https://18-214-36-199.sslip.io/
- Portal administrador: https://18-214-36-199.sslip.io/carsystem-admin.html
- Documentación de la API: https://18-214-36-199.sslip.io/docs

## Ejecutar en local

Desde `backend/`, con el entorno virtual creado (ver docs/instrucciones.md):

```
.venv/bin/uvicorn main:app --reload
```

Abrir http://127.0.0.1:8000/ (portal comercial) y http://127.0.0.1:8000/carsystem-admin.html (portal interno). Abrir los archivos HTML directamente o con Live Server no funciona: necesitan la API en el mismo origen.

## Portal comercial: de dónde sale cada dato

| Parte del portal | Fuente |
| --- | --- |
| Catálogo, sistemas, marcas, existencias, fotos, destacados | `GET /api/catalogo` (productos + inventario) |
| Buscador por marca, modelo y año | `vehiculos` de `/api/catalogo` (tabla `compatibilidad`) |
| Precio de taller o de particular | `precios_segmento` de `/api/catalogo` (reglas activas de la tabla `reglas`) |
| Preguntas frecuentes | `GET /api/portal/faq` (`base_conocimiento`, KB-01 a KB-19) |
| Enlace de campaña `?c=IG-CMP01` | `GET /api/portal/campanas/{codigo}` (`campanas_enlaces`) |
| Pedir cotización y Enviar pedido | `POST /api/portal/solicitudes` (tabla `solicitudes`) |
| Cuenta del cliente y Seguimiento | `GET /api/portal/cuenta` y `GET /api/portal/pedidos` |
| Escribir una pregunta | `/api/chat/...` (Gemini propone, un asesor aprueba) |

En el navegador solo quedan el carrito (`localStorage`, clave `carsystem-carrito`), la conversación del chat (`carsystem-chat`) y el código de campaña de la sesión.

El horario, las rutas y el costo del domicilio están en `BUSINESS`, al inicio de `src/comercial.js`, tomados de la base de conocimiento (KB-03, KB-08 y KB-09). La hora es la de Colombia. El número oficial de WhatsApp va en `CONFIG.whatsapp`: mientras esté vacío, los botones de WhatsApp no aparecen.

## Flujo de una solicitud

1. El cliente elige los repuestos (desde el catálogo, el carrito o el asistente) y autoriza la Ley 1581. Sin cuenta, deja su nombre, si es taller o particular y un celular o correo. Con cuenta, esos datos salen de su ficha en `clientes`.
2. La API guarda una fila en `solicitudes` por referencia, todas con el mismo código de pedido (`P-XXXXXX`).
3. Si hay existencias para la cantidad pedida, la API responde al instante con el precio y su vigencia (fila `automatica` en `respuestas`, KPI 2). El precio aplica la regla vigente del segmento.
4. Si no hay existencias, la solicitud queda `abierta` en la bandeja. El asesor la abre en el portal interno, envía el precio con **Cotizar** (fila `asesor` en `respuestas`) y la solicitud pasa a `cotizada`.
5. El cliente con cuenta ve sus solicitudes, precios y compras anteriores en **Seguimiento**. Sin cuenta, el asesor le responde al contacto que dejó.

No hay pagos en línea: el asesor confirma el pago y la entrega (KB-14).

## Chat con aprobación del asesor

- En el portal comercial, abrir el asistente, elegir **Escribir una pregunta**, autorizar la Ley 1581 y preguntar, por ejemplo, "¿Puedo pagar con tarjeta?".
- En el portal interno, ingresar como asesor, abrir #bandeja → **Chat web** y aprobar, editar o descartar la sugerencia de Gemini. La bandeja se actualiza sola cada 20 s.
- La respuesta aparece en el chat del cliente en menos de 10 s, firmada por el asesor.

## Acceso por roles

El inicio, el catálogo, el seguimiento y las preguntas frecuentes son abiertos. Las vistas de cliente usan la sesión del backend (`/auth/login`):

- `cliente_taller` (ej.: cliente_taller@email.com): abre solo `#talleres`.
- `cliente_particular` (ej.: cliente_particular@email.com): abre solo `#particulares`.
- Un visitante que abre una vista de cliente ve el catálogo y el formulario de ingreso; al ingresar pasa a la vista de su rol.
- El personal interno que ingresa desde el portal pasa a `carsystem-admin.html`. Un cliente que abre el portal interno vuelve a su vista.

Una cuenta de cliente se liga a su ficha en `clientes` por el correo (`usuarios.email` = `clientes.correo`). Las contraseñas se crean con `python set_password.py <correo>`. No hay registro en línea: "Crear cuenta" remite a un asesor.

## Datos que gerencia debe cargar

- **Precio por segmento**: una fila en `reglas` con `tipo = 'segmento'`, el segmento y el porcentaje de descuento en `valor`. Sin reglas, todos pagan el precio de lista. La regla nunca baja el precio del costo promedio más `margen_minimo` (%).
- **Vigencia de la cotización automática**: variable `COTIZACION_VIGENCIA_DIAS` en `backend/.env` (3 días por defecto).
- **Compatibilidad de un producto nuevo**: filas en `compatibilidad`. Sin filas, el portal indica que un asesor confirma la compatibilidad.

## Pruebas

Desde `backend/`:

```
.venv/bin/python -m unittest discover -s tests -t .
```
