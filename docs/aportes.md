# Aportes del equipo · Mesa A-02

Reto: Bootcamp 2 Carsystem 360 · Nivel alto (MVP)
Repositorios: [carsystem-mesa-a02](https://github.com/daniposa/carsystem-mesa-a02) · [carsystem-mesa-a02-frontend](https://github.com/daniposa/carsystem-mesa-a02-frontend)
MVP publicado: [portal de clientes](https://18-214-36-199.sslip.io/) · [portal administrador](https://18-214-36-199.sslip.io/carsystem-admin.html) · [documentación de la API](https://18-214-36-199.sslip.io/docs)

Esta tabla muestra quién hizo qué. Cada aporte se puede comprobar en los commits (columna *Evidencia*), en las ramas o en el MVP. Para ver los commits de cada persona:

```
git shortlog -sn --all
git log --all --author="<nombre o usuario>" --name-only
```

## Resumen por integrante

| Integrante | GitHub | Frente | Commits | Ramas |
|---|---|---|---|---|
| Daniela Posada Gil | daniposa | Integración, backend (API y base de datos) | 34 | `api/*`, `integracion/frontend_backend`, `marketing/docs_y_campanas`, `main` |
| Carolina White Restrepo | caro7w-gif | LLM/IA, automatización de E-Commerce | 23 | `asistente/llm-pqr`, `ecommerce/precios-y-solicitud` |
| Brayan Aguirre Palacio | TH-Manager | Frontend (en pareja con Santiago) | 5 | `frontend/v1.2-integration`, `frontend/v1.4-final`, `frontend/v1.5` |
| Santiago Sánchez | Santi0215 | Frontend (en pareja con Brayan) | 0 (sus aportes están en los commits de Brayan) | `frontend/v1.2-integration`, `frontend/v1.4-final`, `frontend/v1.5` |
| Carlos Enrique Gómez | caego | Cloud (nube y despliegue) | 2 | `cloud_cibersec` |
| Cristina Tamayo Ossa | crisitamayo77 | Marketing y contenido de E-Commerce | 0 | `marketing/docs_y_campanas` |

## Detalle de aportes

### Daniela Posada Gil · integración y backend

| Aporte | Componente de la guía | Evidencia |
|---|---|---|
| Servidor inicial de la API y `.gitignore` (datos y claves fuera del repositorio) | 7 · Seguridad y ejecución | `67de249`, `85130a5` |
| Inicio de sesión con contraseñas cifradas (hash), usuarios y `set_password.py` | 7 · Control 1 (autenticación con hash) | `6df18aa` · `backend/auth.py`, `backend/security.py`, `backend/users.py` |
| Base de datos SQLite: configuración, esquema y creación de la base | Base relacional | `17d2988`, `726364a` · `backend/db.py`, `backend/init_db.py`, `backend/config.py` |
| Endpoints CRUD, vistas y permisos por rol | 1–5 · Flujo; Control 2 (rol verificado en la API) | `f9989bb` · `backend/crud.py`, `backend/permissions.py` |
| Carga de los CSV del expediente y del esquema `schema.sql` | Datos y analítica | `73d8952` · `backend/data/*.csv`, `backend/data/schema.sql` |
| Integración del frontend con el backend (URL base, sesión, frontend v1.6, enlace al portal comercial) | Interfaz servida por la API | `a464c8c`, `8dda2da`, `5e8b9ef`, `1d3e8fc` |
| Instrucciones de arranque y creación de la clave secreta | Ejecución reproducible | `a337a81` · `docs/instrucciones.md` |
| Chat del portal con aprobación del asesor: Gemini propone, el asesor aprueba, edita o reemplaza, y el cliente solo ve lo aprobado | Control 8; 4 · Bandeja del asesor | `ce2373e`, `13a3222` · `backend/chat.py`, tabla `consultas_chat`, vista `v_chat_revision` |
| Portal comercial sin datos de prueba: catálogo, preguntas frecuentes, validación del código `?c=`, solicitudes web, cuenta y pedidos del cliente, y compatibilidad de vehículos | 1 · Catálogo; 2 · Solicitud | `2509f75` · `backend/portal.py`, `backend/data/compatibilidad.csv`, `backend/tests/test_portal.py` |
| Integración de las ramas en `main` (asistente de PQR y nube) | Integración | `af8cb82`, `acbe50c` |
| Subida al repositorio de los archivos de marketing hechos por Cristina Tamayo (ver su sección) | 8 · Frente de negocio | `73d8952`, `a44124f` · `docs/evidencias/panel-campanas-v2.xlsx`, `docs/evidencias/cartera-rfm-carsystem.xlsx`, `docs/evidencias/marketing.md` |

### Carolina White Restrepo · LLM/IA y automatización de E-Commerce

| Aporte | Componente de la guía | Evidencia |
|---|---|---|
| Asistente de PQR con Gemini basado en la base de conocimiento, con reglas contra la manipulación | 4 · Bandeja del asesor; Contenidos (base de conocimiento) | `030484c` · `backend/asistente/` |
| Conjuntos de prueba: 10 PQR y ataques de manipulación (`pruebas_pqr.csv`, `ataques.csv`) | Reto de Contenidos: precisión sobre 10 PQR y tres ataques | `030484c` · `backend/asistente/data/` |
| Evaluación automática y pruebas unitarias del asistente | Uso responsable de la IA | `69123d4` · `backend/asistente/eval/evaluar.py`, `backend/asistente/tests/` |
| Manejo del límite de uso de Gemini, modelo `gemini-3.5-flash-lite` por defecto | Control 8 (clave de Gemini solo en la API) | `69123d4`, `a9ad0a6` · `backend/asistente/gemini.py`, `backend/.env.example` |
| Evidencia de la evaluación: precisión 9/10 PQR y 8/8 ataques resistidos | Reto de Contenidos | `a9ad0a6` · `docs/evidencias/asistente/` |
| Urgencia de cada caso para la bandeja del asesor (instrucciones v3) y base de conocimiento cargada en la base de datos | 4 · Bandeja del asesor; Contenidos | `ec9f09f`, `d2399eb` · `backend/asistente/prompts/system_prompt_v3.txt`, tabla `base_conocimiento` |
| Avisos a Make por webhook: seguimiento de cotizaciones (solo a quien autorizó) y alerta de ROAS; tabla `campanas_enlaces` y migración para el servidor | 5 · Seguimiento; 8 · Marketing digital | `8f0104f`, `34113d3`, `755e2eb` · `backend/make_webhooks.py`, `backend/migrar_make.py`, `docs/evidencias/make/` |
| Automatización de E-Commerce: regla de precio en la API (descuento RFM 5/3/5/0 %, oferta de inauguración del 10 % del 7 al 31 de diciembre de 2026, se aplica el mayor y nunca baja del margen mínimo de 25 %) y consulta de precio para el asesor | 8 · E-Commerce (regla por segmento y oferta) | `acc0e5f` · `backend/precios.py` · `GET /api/precios/{sku}` · [reglas y casos](ecommerce.md) |
| Cotización automática integrada en el portal: con existencias, la API responde al instante con precio y vigencia y envía la cotización por correo en segundo plano; sin existencias, la solicitud pasa a la bandeja del asesor. Guarda el código `?c=` | 2 · Solicitud; 3 · Respuesta | `acc0e5f` · `backend/portal.py` (`POST /api/portal/solicitudes`), `backend/correo.py` · [evidencia](evidencias/solicitud-automatica/README.md) |
| Embudo por código de campaña: solicitudes, cotizadas, ventas, perdidas e ingresos de cada `?c=`. La cotización y la venta toman el código de la solicitud | 8 · Marketing digital (atribución); KPI 4 | `backend/data/schema.sql` (vista `v_embudo_campana`) · `GET /api/views/v_embudo_campana` |
| Pruebas automáticas: 8 casos de precio (P6: la oferta no baja del margen) y margen en las 12 referencias; integración del portal con precio, correo, atribución, cierre y tablero; prueba de punta a punta del portal | 8 · E-Commerce; 2–5 · Flujo | `backend/tests/test_precios.py`, `backend/tests/test_integracion_ecommerce.py`, `backend/tests/e2e_portal.py` · [precios](evidencias/ecommerce/pruebas_precios.txt), [portal con correo real](evidencias/solicitud-automatica/e2e_portal_resultado_correo_real.txt) |
| Punto de reorden contra el conteo físico (INV-01) y cartera RFM cargada en la base para la regla de precio | 8 · E-Commerce | `acc0e5f` · `backend/data/ecommerce/punto-reorden.csv`, `backend/data/rfm_clientes.csv` (tabla `rfm_clientes`) |
| Documentación: informe de negocio y comprobación de Marketing, nota de uso de IA, tabla de aportes e instrucciones de E-Commerce | Entrega | `09e2a51`, `060de35`, `39b9742` · `docs/negocio.md`, `docs/nota_ia.md`, `docs/aportes.md`, `docs/instrucciones.md` |
| Subida al repositorio del contenido de E-Commerce hecho por Cristina Tamayo (ver su sección) | 8 · Frente de negocio | `5adb402` · `docs/evidencias/canva/` |
| Controles de seguridad y auditoría: verificación automática de los 8 controles, respaldo y restauración de la base, y scripts de arranque | 7 · Controles 1 a 8 | `backend/tests/verificar_controles.py`, `backend/respaldo.py`, `iniciar.bat`, `iniciar.sh` · [controles](controles-auditoria.md), [resultado](evidencias/controles/verificacion.txt) |
| Lista de integrantes | Entrega | `c704222` · `integrantes.txt` |

### Brayan Aguirre Palacio y Santiago Sánchez · frontend

Brayan y Santiago hicieron juntos todo el trabajo del frontend. Los commits salieron desde la cuenta de Brayan, pero cada aporte de esta tabla es de los dos.

| Aporte | Componente de la guía | Evidencia |
|---|---|---|
| Primera integración de la interfaz Carsystem (v1.2): catálogo, configuración y datos | 1 · Catálogo; 2 · Solicitud | `e689172`, `b40f024` · `backend/frontend/index.html`, `backend/frontend/src/` |
| Versión v1.4: portal comercial y panel de administración, estilos y logo | 4 · Bandeja del asesor; 6 · Tablero | `2386599`, `e636703` · `carsystem-comercial.html`, `carsystem-admin.html` |
| Versión v1.5: conexión de la interfaz con la API | Interfaz servida por la API | `b47e053` · `backend/frontend/src/api.js` |
| Pantallas publicadas en el MVP: [portal de clientes](https://18-214-36-199.sslip.io/) y [portal administrador](https://18-214-36-199.sslip.io/carsystem-admin.html) | 1–6 · Flujo | MVP en funcionamiento |

### Carlos Enrique Gómez · Cloud

| Aporte | Componente de la guía | Evidencia |
|---|---|---|
| Despliegue del MVP en la nube con HTTPS: la API y la interfaz se sirven desde el mismo servidor | 7 · Seguridad y nube | MVP en funcionamiento: [portal de clientes](https://18-214-36-199.sslip.io/), [portal administrador](https://18-214-36-199.sslip.io/carsystem-admin.html), [API](https://18-214-36-199.sslip.io/docs) |
| Documentación del despliegue: dónde quedó, por qué se eligió, cómo se entra y qué controles se activaron | 7 · Seguridad y nube | `5afae5d` · `docs/despliegue.md` |

### Cristina Tamayo Ossa · marketing

| Aporte | Componente de la guía | Evidencia |
|---|---|---|
| Panel de campañas: 5 campañas con ROAS, costo máximo por venta (umbral 12,4 particulares / 6,2 talleres) y escenario con 20 % menos de inversión | 8 · Marketing digital (reto de inversión) | `73d8952` (subido por Daniela) · `docs/evidencias/panel-campanas-v2.xlsx`, `backend/data/campanas.csv` |
| Cartera RFM en 4 segmentos y regla de precio con margen mínimo 25 % y descuentos 5/3/5/0 % | 8 · E-Commerce (regla por segmento) | `a44124f` (subido por Daniela) · `docs/evidencias/cartera-rfm-carsystem.xlsx`, `docs/evidencias/marketing.md` |
| Base de conocimiento probada: 31 preguntas + 3 reglas contra la manipulación | 8 · Contenidos (base de conocimiento) | `73d8952` (subido por Daniela) · `backend/data/marketing/base-conocimiento-probada.xlsx`, `backend/data/base_conocimiento.csv` (cargado en la tabla `base_conocimiento`) |
| Escenarios de Make: seguimiento (máx. 2 mensajes, SALIR) y alerta de ROAS | 8 · Marketing digital | `34113d3` (subido por Carolina) · `docs/evidencias/make/` |
| Informe de negocio: lectura del tablero, conversión por segmento y recomendación de Marketing | Informe de negocio | `09e2a51` (subido por Carolina) · `docs/negocio.md` |
| Embudo y 3 piezas del lanzamiento IG-CMP06, hechas en Canva | 8 · Lanzamiento de la nueva imagen | `5adb402` (subido por Carolina) · enlaces de Canva en `docs/negocio.md` · embudo y bocetos en `docs/evidencias/canva/` |
| Diagrama del recorrido del cliente por segmento (taller y particular, de la entrada con `?c=` al seguimiento en Make) y plantillas de Canva | 8 · E-Commerce | `5adb402` (subido por Carolina) · `docs/evidencias/canva/REFERENCIA-diagrama-recorrido-cliente.pdf` · [plantillas en Drive](https://drive.google.com/drive/folders/1b1o2_-y9fJzN7xRlUtL34tCEoczjVmni?usp=sharing) |

## Notas

- Algunos archivos se subieron desde la cuenta de otra persona: el trabajo de marketing de Cristina Tamayo lo subió Daniela Posada en los commits `73d8952` y `a44124f`, por eso esos commits aparecen a nombre de Daniela. El contenido de E-Commerce de Cristina (recorrido del cliente, embudo y bocetos) lo subió Carolina White en `5adb402`. El trabajo de frontend de Santiago Sánchez está en los commits de Brayan Aguirre, porque lo hicieron en pareja.
- El uso de IA en el código y los textos se declara en la nota de IA del repositorio.
