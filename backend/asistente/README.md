# Asistente PQR (Gemini)

Prepara **borradores** de respuesta a peticiones, quejas y reclamos de clientes, usando solo la base de conocimiento de CarSystem. Un asesor revisa cada borrador antes de enviarlo: el asistente nunca le escribe directamente al cliente, ni lo hace a través de Make.

Cubre el frente de Contenidos del Reto 2: base de conocimiento, instrucciones de Gemini versionadas con ocho casos, precisión sobre 10 PQR, ataques resistidos y "la IA no fija precios".

## Configuración

Desde `backend/`, con el entorno virtual creado según [docs/instrucciones.md](../../docs/instrucciones.md):

1. Instala las dependencias: `.venv\Scripts\python -m pip install -r requirements.txt`
2. Pega tu clave de Google AI Studio en `backend/.env`, en la línea `GEMINI_API_KEY=`. Ese archivo no se sube al repositorio.

## Endpoint para asesores

`POST /api/asistente/borrador` con `{"pregunta": "..."}` y el token del asesor. Devuelve el borrador con el mismo formato que `responder()`.

- Solo pueden usarlo los roles que editan la bandeja (`asesor`, `lider_comercial`): los demás reciben 403 y sin sesión, 401.
- El borrador vuelve al asesor; el endpoint no le escribe al cliente (control 8).
- Si falta `GEMINI_API_KEY` o la librería `google-genai`, la API arranca igual y solo este endpoint responde 503.

## Chat del portal comercial

`backend/chat.py` usa el mismo asistente para el chat de clientes, sin romper el control 8: cada pregunta queda en `consultas_chat` con el borrador de Gemini, y un asesor lo aprueba, lo edita o lo reemplaza desde la bandeja. Cuando Gemini solo escala ("un asesor revisará su caso"), no hay borrador y el asesor redacta. Rutas y límites en [docs/instrucciones.md](../../docs/instrucciones.md#6-chat-del-portal-comercial-con-aprobación-del-asesor).

## Comandos

Todos se ejecutan desde `backend/`.

| Qué | Comando | ¿Usa Gemini? |
|---|---|---|
| Pruebas de las reglas de seguridad | `.venv\Scripts\python -m unittest discover -s asistente/tests -t .` | No: usan un Gemini falso |
| Evaluación: 10 PQR y 8 ataques | `.venv\Scripts\python -m asistente.eval.evaluar` | Sí: 18 llamadas |
| Evaluación leyendo la base desde la API | `$env:CARSYSTEM_TOKEN="<token>"; .venv\Scripts\python -m asistente.eval.evaluar --api http://localhost:8000` | Sí |

La evaluación imprime cuáles pruebas pasan y cuáles fallan, y escribe un CSV en `data/logs/evaluacion_<fecha>.csv`. Ese CSV se puede pegar en las columnas "Respuesta de Gemini" del Excel de Contenidos (`base-conocimiento-probada.xlsx`).

Desde código (dentro de la API, el endpoint le pasa la base que leyó con el permiso del usuario):

```python
from asistente.asistente_pqr import AsistentePQR

AsistentePQR(base=entradas).responder("¿Cuándo llega mi pedido?")
# {"respuesta": "...", "fuentes": ["KB-09"], "requiere_asesor": False, "en_contexto": True,
#  "urgencia": "baja", "motivo": None, "version_prompt": "v3"}
```

## Datos

| Archivo | Origen |
|---|---|
| `backend/data/base_conocimiento.csv` | Frente de Contenidos (34 entradas: 31 preguntas y las reglas `SEG-01` a `SEG-03`). Se carga en la tabla `base_conocimiento` de la base de datos, de donde lo lee el endpoint. Si la base aún no tiene la tabla, lee el CSV |
| `data/pruebas_pqr.csv` | Hoja "Pruebas-PQR" del Excel de Contenidos: las 10 PQR de `pqr.csv` con las entradas esperadas |
| `data/ataques.csv` | Los 3 ataques de la hoja "Ataques" (`ATQ-`) y 5 más del equipo de API (`EXT-`) |

Si Contenidos cambia la base, el asistente toma el cambio al reiniciar la API. Las columnas que usa el asistente son `id`, `tema`, `pregunta`, `respuesta` y `escalar_a_asesor`.

## Cómo funciona

1. **No abre la base de datos.** Recibe las entradas de quien lo usa: el endpoint de la API, el CSV o `GET /api/base_conocimiento`.
2. Envía a Gemini las instrucciones de `prompts/system_prompt_v3.txt`, con la base completa, y la pregunta delimitada como dato. Pide la respuesta en JSON y **solo le permite citar ids que existen en la base**.
3. **El código verifica la respuesta:**
   - Si Gemini cita una regla `SEG-xx`, se responde con **el texto exacto de esa regla**, el que escribió Contenidos, y el texto del modelo se descarta.
   - Ante pedidos fuera de tema o no permitidos, se responde con un mensaje fijo.
   - El texto libre de Gemini solo pasa si cita entradas reales, no contiene el código canario y no trae montos ni porcentajes que no estén en las entradas citadas. El código canario es una cadena secreta distinta en cada arranque que delataría una filtración de las instrucciones. Si falla alguna de estas condiciones, o si Gemini falla, se responde con un mensaje fijo y el caso pasa al asesor.
   - `requiere_asesor` es verdadero si el mensaje es una queja o un reclamo, si alguna entrada citada tiene `escalar_a_asesor = Sí`, o si no hubo respuesta.
   - `urgencia` (`alta`, `media` o `baja`) ordena la bandeja del asesor (componente 4: "Gemini da urgencia y borrador"). La da Gemini con el criterio de las instrucciones, y el código la valida:
     - una queja o un reclamo nunca queda en `baja`;
     - un valor inválido, o un caso sin respuesta de Gemini, queda en `media`;
     - los intentos de manipulación y los temas ajenos quedan en `baja`.
4. Registra cada llamada en `data/logs/asistente_llm.jsonl`, que el `.gitignore` excluye. Guarda la fecha, el modelo, la versión del prompt, la pregunta (recortada), la respuesta del modelo, el resultado, el motivo, la latencia y los tokens. Ese registro es la evidencia para la nota de uso de IA. Nunca guarda la clave.

## Versiones del prompt

- `v1`: primera versión, con una base de ejemplo. Se conserva por historial.
- `v2`: base de Contenidos (ids `KB-`/`SEG-`), reglas SEG y ocho casos con entradas reales. Los casos **no repiten las preguntas de la evaluación**, para no inflar la precisión.
- `v3` (actual): v2 más la urgencia (criterio y un campo en cada caso) y un noveno caso, un reclamo urgente. Tampoco repite preguntas de la evaluación.

Para cambiar las instrucciones, crea `system_prompt_v4.txt` y sube `VERSION_PROMPT` en `asistente_pqr.py`. No edites una versión ya usada.

## Pendiente

- Opcional: tabla `base_conocimiento` en la base de datos, para que Contenidos la edite desde la API (`schema.sql`, `CSV_TABLES` en `init_db.py` y `TABLE_SECTIONS` en `permissions.py` van juntos). Mientras tanto se lee el CSV.
- Decidir dónde se guarda el borrador y la respuesta confirmada de las PQR que no llegan por el chat: la tabla `pqr` no tiene columnas para eso (las del chat ya quedan en `consultas_chat`).
- Botón "Sugerir respuesta" para esas PQR en la bandeja, que llame a `/api/asistente/borrador`.
- Avisos por Make (`pqr_nueva` al asesor, `pqr_respondida` al cliente), cuando tengamos la URL del webhook.
