# Controles de seguridad y auditoría · Carsystem 360

Los 8 controles de la lista están implementados y verificados: 27 comprobaciones cumplen, ninguna falla y queda 1 aviso (los correos de los clientes de prueba). La verificación corre contra la API real sobre una base temporal, sin tocar `carsystem.db`, sin Gemini, sin correos y sin Make.

**Cómo repetir la verificación ante el jurado**, desde `backend/`:

```bash
.venv/Scripts/python tests/verificar_controles.py      # Windows (en Linux: .venv/bin/python)
```

Resultado completo: [`evidencias/controles/verificacion.txt`](evidencias/controles/verificacion.txt). Las horas del registro están en UTC (Colombia = UTC − 5).

## Resumen

| # | Control | Estado | Dónde está | Verificación |
|---|---|---|---|---|
| 1 | Acceso autenticado | Cumple | `auth.py`, `security.py`, `permissions.py` | Bandeja sin sesión → 401; asesor cambia precio → 403 |
| 2 | Validación de entradas | Cumple | `data/schema.sql`, `crud.py`, modelos Pydantic | Texto malicioso → 404/422, la base queda intacta |
| 3 | Protección de secretos | Cumple | `backend/.env`, `.gitignore`, `.env.example` | `.env` nunca estuvo en el repositorio; sin claves rastreadas |
| 4 | Uso exclusivo de datos del caso | Cumple, con aviso | `init_db.py`, `backend/data/*.csv` | Filas de la base = filas de los CSV |
| 5 | Trazabilidad | Cumple | Tabla `auditoria`, `crud.py` | Cambio de estado y de precio con usuario, hora, antes y después |
| 6 | Respaldo y restauración | Cumple | `backend/respaldo.py` | Base borrada y restaurada con los mismos datos |
| 7 | Límites de la IA | Cumple | `asistente/gemini.py`, `chat.py` | El cliente no ve el borrador hasta que el asesor aprueba |
| 8 | Comando de levantado | Cumple | `iniciar.bat`, `iniciar.sh` | Desde cero: entorno, dependencias, `.env`, base y API |

## 1. Acceso autenticado

- **Inicio de sesión con la librería del framework.** `POST /auth/login` usa `OAuth2PasswordRequestForm` de FastAPI y entrega un token JWT firmado con `SECRET_KEY` (`auth.py`, `security.py`). El mismo mensaje sirve para correo inexistente o clave incorrecta, así no revela qué cuentas existen.
- **Contraseñas con hash.** Argon2id con `pwdlib` (`security.py`). La base guarda solo `password_hash`; la API nunca lo devuelve. Las contraseñas se crean con `set_password.py`.
- **Permisos por rol.** La tabla `rol_permiso` decide qué puede hacer cada rol; `require_section` (`permissions.py`) la consulta en cada ruta. Cambiar un precio (`PATCH /api/productos/{sku}`) exige escritura en la sección `precios`, que solo tiene gerencia.

| Prueba | Resultado |
|---|---|
| Clave incorrecta / correcta | 401 / 200 con token |
| Asesor cambia el precio de EL-401 | 403 «Not allowed for your role»; el precio no cambia |
| Gerencia cambia el precio de EL-401 | 200 |
| `GET /api/solicitudes` (bandeja) sin token o con token falso | 401 |

## 2. Validación de entradas en la API

- **Restricciones en la base.** `CHECK`, `NOT NULL`, `FOREIGN KEY` (con `PRAGMA foreign_keys = ON` en cada conexión) y el trigger `trg_venta_margen_minimo`. Rechazan el dato aunque no pase por la interfaz: un `UPDATE productos SET precio_cop = -1` por SQL directo falla con «CHECK constraint failed: precio_cop >= 0».
- **Validación antes de la base.** Los modelos Pydantic de la API limitan tipos, largos y rangos (cantidad de 1 a 1000, SKU de hasta 20 caracteres).
- **Consultas parametrizadas.** Todos los valores van con `?`. Las 18 líneas de SQL armadas con f-string solo interpolan nombres de tablas y columnas tomados del esquema y la lista de `?`; ninguna pega un valor del usuario.

**Verificación: texto malicioso en el buscador.** Se probaron `' OR '1'='1`, `FR-101'; DROP TABLE productos;--` y `<script>alert('x')</script>`:

| Dónde | Resultado |
|---|---|
| Búsqueda por referencia (`GET /api/productos/{sku}`) | 404 en los tres casos |
| SKU con `DROP TABLE` en el formulario del portal | 422, no se guarda nada |
| Nombre con inyección y `<script>` en el formulario | Se guarda como texto literal; `productos` sigue con 12 filas |
| Buscador del portal | Filtra en el navegador y pinta el texto con `createTextNode`: no se ejecuta |

## 3. Protección de secretos

- `SECRET_KEY`, `GEMINI_API_KEY`, `SMTP_*` y las URL de Make van solo en `backend/.env`.
- `.gitignore` excluye `.env`; `.env` nunca estuvo en la historia del repositorio. `backend/.env.example` lista las variables sin valores.
- En el servidor, la configuración está en `/etc/carsystem360/backend.env` con permisos `600` ([despliegue](despliegue.md)).

**Verificación: revisión del repositorio ante el jurado.**

```bash
git ls-files | grep -E '(^|/)\.env$'                     # vacío
git log --all --format=%h -- backend/.env                # vacío: nunca se subió
git grep -nIE 'AIza[0-9A-Za-z_-]{35}|BEGIN .*PRIVATE KEY'  # vacío: sin claves ni llaves
```

## 4. Uso exclusivo de datos del caso

- **Carga única desde los CSV.** `init_db.py` crea la base desde `data/schema.sql` y carga los CSV del expediente de `backend/data/`. La API lo corre sola si la base no existe. No hay datos inventados en el código.
- **Verificación: script de carga.** En una base recién creada, cada tabla tiene las mismas filas que su CSV (14 CSV).
- **Aviso: clientes de prueba con correos del equipo.** Hoy C001 y C007 tienen `cliente_taller@email.com` y `cliente_particular@email.com`. Son direcciones de relleno de un dominio ajeno: hay que cambiarlas por correos del equipo en `clientes.csv` y `usuarios.csv` antes de que el sistema envíe correos reales.

## 5. Trazabilidad

Cada escritura por la API (crear, cambiar, borrar) deja una fila en `auditoria` con la tabla, el registro, la acción, el usuario, la hora y los valores antes y después en JSON (`crud.py`, `_audit`). La revisión del chat guarda además quién aprobó y cuándo (`consultas_chat.revisada_por` y `revisada_en`).

| Prueba | Registro |
|---|---|
| El asesor marca una solicitud como perdida | `UPDATE` · asesor1@carsystem.co · hora · estado `cotizada` → `perdida` |
| Gerencia cambia el precio de EL-401 | `UPDATE` · gerencia@carsystem.co · hora · precio antes y después |
| `GET /api/auditoria` | Gerencia y admin: 200; asesor: 403 |
| `DELETE /api/auditoria/1` | 405: el registro no se edita ni se borra por la API |

**Verificación ante el jurado:** cambiar el estado de una solicitud en la bandeja y consultar `GET /api/auditoria` con el usuario de gerencia.

## 6. Respaldo y restauración

`backend/respaldo.py` copia la base con la copia en línea de SQLite (se puede correr con la API en marcha) y la restaura después de comprobar que el archivo es una base íntegra.

**Procedimiento**, desde `backend/`:

1. Respaldar: `python respaldo.py crear` → `data/respaldos/carsystem-AAAAMMDD-HHMMSS.db`.
2. Ver respaldos: `python respaldo.py listar`.
3. Restaurar: detener la API y correr `python respaldo.py restaurar data/respaldos/<archivo>.db`. La base que había queda guardada como `antes-de-restaurar-….db`, por si hay que deshacer.
4. Volver a levantar la API.

Los respaldos no se suben al repositorio. En el servidor, la copia también queda en el bucket S3 privado de respaldos ([despliegue](despliegue.md)).

**Verificación: borrado y restauración ante el jurado.** Se creó el respaldo, se borró la base (la API respondió 500) y se restauró: las solicitudes y los registros de auditoría quedaron iguales y el inicio de sesión volvió a funcionar. Un archivo que no es una base se rechaza.

## 7. Límites de la IA

- **La clave de Gemini solo existe en la API.** `asistente/gemini.py` la lee de `GEMINI_API_KEY` en `backend/.env`. El frontend no la menciona y nunca llama a Gemini: habla solo con la API.
- **La IA clasifica y redacta.** Da la urgencia de cada caso y un borrador (`POST /api/asistente/borrador`, solo usuarios internos: sin sesión → 401). Gemini no fija precios: los calcula la API.
- **El asesor confirma.** En el chat del portal, el borrador queda `pendiente`; el cliente solo recibe lo que un asesor aprueba, edita o reemplaza (`chat.py`).

**Verificación: el borrador no se envía sin confirmación.** Con un borrador listo, el cliente ve la pregunta `pendiente` y sin respuesta. Cuando el asesor aprueba (200), el cliente ve la respuesta y queda registrado quién y cuándo. Aprobar sin sesión → 401.

## 8. Comando de levantado del MVP

`iniciar.bat` (Windows) e `iniciar.sh` (Linux y macOS), en la raíz del repositorio:

1. Crean el entorno virtual `backend/.venv` si no existe.
2. Instalan `backend/requirements.txt`.
3. Crean `backend/.env` desde `.env.example` con una `SECRET_KEY` nueva, si no existe.
4. Crean la base y cargan los CSV si no existe (`init_db.py`).
5. Levantan la API en http://127.0.0.1:8000, que sirve el portal de clientes, el administrador (`/carsystem-admin.html`) y la documentación (`/docs`).

**Verificación (6 dic 2026, Windows, desde cero):** sin entorno, sin `.env` y sin base, `iniciar.bat` creó el entorno, instaló las dependencias, generó el `.env`, creó la base con los 14 CSV y levantó la API: portal y administrador → 200, bandeja sin sesión → 401. Con la API en marcha, `respaldo.py crear` hizo la copia. En un equipo sin Python, el script avisa «Falta Python 3» y se detiene. Python (con la opción «Add python.exe to PATH») y Power BI Desktop se instalan en la primera hora. Para entrar al administrador, cada usuario necesita su contraseña: `python set_password.py <correo>` (ver [instrucciones](instrucciones.md)).

La plataforma publicada (AWS EC2 con NGINX) arranca la API con el servicio `carsystem360` de systemd ([despliegue](despliegue.md)).
