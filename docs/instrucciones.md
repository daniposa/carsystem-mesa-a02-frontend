# Cómo correr el backend

## MVP publicado

No hace falta instalar nada para probar el MVP:

| Qué | Enlace |
|---|---|
| Portal de clientes | https://18-214-36-199.sslip.io/ |
| Portal administrador | https://18-214-36-199.sslip.io/carsystem-admin.html |
| Documentación de la API | https://18-214-36-199.sslip.io/docs |

## Arranque rápido en local

Requisito: Python 3.10 o superior. En Windows, al instalarlo desde [python.org](https://www.python.org/downloads/), marque **"Add python.exe to PATH"** en la primera pantalla.

| Sistema | Cómo arrancar |
|---|---|
| Windows | Doble clic en `backend\iniciar.bat`, o `py backend\iniciar.py` |
| macOS / Linux | `./backend/iniciar.sh`, o `python3 backend/iniciar.py` |

El script hace todo en orden, y la segunda vez solo levanta la API:

1. Crea el entorno virtual `backend/.venv`.
2. Instala las dependencias, solo cuando cambia `requirements.txt`.
3. Crea `backend/.env` con una `SECRET_KEY` propia.
4. Crea la base y carga los CSV si falta o está vacía. Nunca borra datos: una tabla con filas no se toca.
5. Levanta la API en http://127.0.0.1:8000.

Opciones: `--puerto 8001`, `--recargar` (reinicia al guardar cambios), `--abrir` (abre el navegador), `--reinstalar` (dependencias). Para detenerla: `Ctrl+C`.

Para las sugerencias de Gemini, ponga su clave en `backend/.env` (`GEMINI_API_KEY=`). Sin ella, todo funciona igual, salvo esas sugerencias.

> En Windows, si `python` abre la Microsoft Store, use `py` o el doble clic en `iniciar.bat`.

## Paso a paso (manual)

Los pasos siguientes hacen lo mismo que el script, uno por uno.

Todos los comandos se ejecutan desde la carpeta `backend/`:

```bash
cd backend
```

## 1. Configuración inicial (solo la primera vez)

Crea el entorno virtual e instala las dependencias:

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

### Clave secreta local (`SECRET_KEY`)

El servidor firma los tokens de inicio de sesión con `SECRET_KEY`, que se guarda en `backend/.env`. Para crear el archivo con una clave nueva:

```bash
cp .env.example .env
sed -i "s|^SECRET_KEY=.*|SECRET_KEY=$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')|" .env
```

O hazlo a mano: genera una clave y pégala en `.env` después de `SECRET_KEY=`, sin comillas ni espacios.

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(32))"
```

- Cada persona usa su propia clave; no la compartas ni la subas al repositorio (`.env` ya está en `.gitignore`).
- Sin clave, el servidor usa una aleatoria y todos pierden la sesión cada vez que se reinicia.
- Si cambias la clave, hay que volver a iniciar sesión.

Los archivos de datos (`data/schema.sql` y los `.csv`) no están en el repositorio. Cópialos en `backend/data/` antes de continuar.

## 2. Crear la base de datos SQLite

```bash
.venv/bin/python init_db.py           # crea data/carsystem.db
.venv/bin/python init_db.py --force   # la borra y la vuelve a crear
```

> **Atención:** `--force` vuelve a cargar los usuarios desde `usuarios.csv`, así que se pierden las contraseñas creadas desde la última reconstrucción y hay que crearlas de nuevo.

## 3. Crear la contraseña de un usuario

El usuario debe existir en la base de datos. El script pide la contraseña dos veces (mínimo 8 caracteres):

```bash
.venv/bin/python set_password.py usuario@ejemplo.com
```

## 4. Correr el servidor

```bash
.venv/bin/uvicorn main:app --reload
```

La API queda en http://localhost:8000 y la documentación interactiva en http://localhost:8000/docs.

## 5. Endpoints

Cada tabla tiene los mismos endpoints. Por ejemplo, para `productos`:

| Método | Ruta | Qué hace |
|---|---|---|
| `GET` | `/api/productos?limit=100&offset=0` | Lista registros |
| `GET` | `/api/productos/{sku}` | Obtiene un registro |
| `POST` | `/api/productos` | Crea un registro |
| `PATCH` | `/api/productos/{sku}` | Actualiza solo los campos enviados |
| `DELETE` | `/api/productos/{sku}` | Elimina un registro |

Las vistas son de solo lectura: `GET /api/views/{nombre}`, por ejemplo `/api/views/v_tasa_cierre`.

Todas las rutas aparecen en `/docs`, agrupadas por tabla.

## 6. Chat del portal comercial con aprobación del asesor

El cliente escribe en el asistente del portal ("Escribir una pregunta"). Gemini propone una respuesta y un asesor la aprueba, la edita o la reemplaza en la bandeja (pestaña **Chat web**). El cliente solo ve lo que el asesor envía (control 8).

| Método | Ruta | Quién |
|---|---|---|
| `POST` | `/api/chat/consultas` | Público: guarda la pregunta y pide el borrador a Gemini en segundo plano |
| `GET` | `/api/chat/conversaciones/{token}` | Público: preguntas y respuestas ya aprobadas, nunca el borrador |
| `POST` | `/api/chat/consultas/{id}/revision` | `asesor` y `lider_comercial`: `{"accion": "aprobar" \| "rechazar", "respuesta": "..."}` |
| `GET` | `/api/consultas_chat` | Bandeja (solo lectura) |
| `GET` | `/api/views/v_chat_revision` | Tablero comercial: % aprobadas sin cambios y minutos hasta la respuesta |

- La tabla `consultas_chat` y la vista se crean solas al arrancar si la base no las tiene: no hace falta `--force`.
- Sin `GEMINI_API_KEY` o sin `google-genai` instalado, la pregunta se guarda sin borrador y el asesor la redacta.
- Límites, ajustables en `.env`: 5 preguntas por minuto por IP (`CHAT_LIMITE_MINUTO`) y 300 llamadas a Gemini al día (`CHAT_LIMITE_IA_DIARIO`).

## 7. Cotización automática y precio (E-Commerce)

Con existencias, el portal responde al instante con precio y vigencia, y la cotización sale por correo en segundo plano. Sin existencias, la solicitud pasa a la bandeja del asesor.

| Método | Ruta | Quién |
|---|---|---|
| `GET` | `/api/portal/campanas/{codigo}` | Público: valida el código `?c=` del enlace contra `campanas_enlaces` |
| `POST` | `/api/portal/solicitudes` | Público: guarda la solicitud con su código `?c=` y, con existencias, responde con precio y vigencia |
| `GET` | `/api/precios/{sku}?cliente_id=` | Bandeja: precio, descuento y si se aplicó el piso; no muestra el segmento ni el costo |
| `GET` | `/api/views/v_embudo_campana` | Tablero de Marketing: solicitudes, cotizadas, ventas, perdidas e ingresos por código `?c=` |

- **Regla de precio** (`backend/precios.py`): descuento RFM de 5, 3, 5 o 0 %, u oferta de inauguración del 10 % del 7 al 31 de diciembre de 2026. Se aplica el mayor y nunca baja del margen mínimo de 25 %. La fecha la pone el servidor (hora de Colombia).
- **Solo gerencia cambia precios** (`PATCH /api/productos/{sku}`, sección `precios`). Otro rol recibe 403.
- **Código de campaña:** queda en `solicitudes.codigo_campana`. La cotización (`respuestas`) y la venta (solicitud `ganada`) lo toman de la solicitud.
- **Correo:** llenar `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` y `SMTP_FROM` en `.env`. En Gmail se usa una contraseña de aplicación. Sin ellas, la cotización se registra igual y `respuestas.correo_estado` queda en `no_configurado`.
- Detalle de las reglas, los 8 casos de precio y el punto de reorden: [`docs/ecommerce.md`](ecommerce.md).

## 8. Actualizar una base que ya existe

Al arrancar, la API crea las tablas y vistas nuevas que falten (por ejemplo `consultas_chat`, `compatibilidad`, `rfm_clientes` y `v_embudo_campana`), sin borrar datos. Para agregar las columnas y tablas de Make, E-Commerce y la base de conocimiento en el servidor, con la API detenida:

```bash
.venv/bin/python migrar_make.py
```

No use `init_db.py --force` en el servidor: borra las contraseñas.

## 9. Pruebas

Desde `backend/` (en Windows, `.venv/Scripts/python`). Las pruebas usan una base temporal y nunca envían correos reales ni avisos a Make.

```bash
.venv/bin/python -m unittest tests.test_precios tests.test_portal tests.test_integracion_ecommerce tests.test_make_webhooks -v
.venv/bin/python -m unittest discover -s asistente/tests -t . -v
```

La prueba de punta a punta del portal (`tests/e2e_portal.py`) levanta la API con una base desechable y la recorre con Chrome sin ventana, como el jurado. Necesita Google Chrome; el comando está al inicio del archivo. Su resultado está en `docs/evidencias/solicitud-automatica/`.

## 10. Respaldo, restauración y verificación de controles

```bash
.venv/bin/python respaldo.py crear                          # copia en data/respaldos/
.venv/bin/python respaldo.py listar
.venv/bin/python respaldo.py restaurar data/respaldos/<archivo>.db   # con la API detenida
.venv/bin/python tests/verificar_controles.py               # los 8 controles de seguridad y auditoría
```

El procedimiento completo está en el [README](../README.md) y los controles en [controles-auditoria.md](controles-auditoria.md).
