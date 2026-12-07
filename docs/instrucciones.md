# Cómo correr el backend

## MVP publicado

No hace falta instalar nada para probar el MVP:

| Qué | Enlace |
|---|---|
| Portal de clientes | https://18-214-36-199.sslip.io/ |
| Portal administrador | https://18-214-36-199.sslip.io/carsystem-admin.html |
| Documentación de la API | https://18-214-36-199.sslip.io/docs |

Los pasos siguientes son para levantarlo en local.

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
