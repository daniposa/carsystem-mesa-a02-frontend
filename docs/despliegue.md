# Arquitectura de nube de Carsystem 360

## 1. Introducción y objetivo

Este documento describe la infraestructura de nube de Carsystem 360 V1, desplegada sobre una instancia EC2 de AWS y operativa en la región `us-east-1`. Su propósito es documentar la arquitectura, los componentes, los controles de seguridad, la operación y las consideraciones de recuperación de la solución puesta en producción.

La aplicación está disponible en:

**https://18-214-36-199.sslip.io**

El documento se basa en la inspección de los recursos AWS, la configuración interna del servidor y los artefactos desplegados. No incluye contraseñas, tokens, claves privadas, `SECRET_KEY` ni credenciales de IAM.

La solución implementa una arquitectura de servidor de aplicación único:

- Una instancia EC2 ejecuta FastAPI con Uvicorn.
- NGINX recibe el tráfico público, termina TLS y actúa como reverse proxy.
- FastAPI sirve el frontend y atiende la API bajo el mismo dominio.
- SQLite almacena los datos de la aplicación fuera del directorio público.
- S3 almacena artefactos de despliegue y respaldos, no el frontend en ejecución.

## 2. Descripción general de la solución

Carsystem 360 V1 se publica como una aplicación web de mismo origen. El navegador accede al dominio público por HTTPS; NGINX recibe la solicitud y la reenvía a FastAPI en la interfaz local `127.0.0.1:8000`. FastAPI entrega el frontend estático y expone los endpoints de autenticación y de datos.

```mermaid
flowchart TD
    U["Usuario / navegador"] -->|"HTTPS 443"| D["Dominio público<br/>18-214-36-199.sslip.io"]
    D --> N["NGINX 1.24<br/>80/443"]
    N -->|"301 HTTP a HTTPS"| D
    N -->|"proxy_pass 127.0.0.1:8000"| A["FastAPI + Uvicorn<br/>127.0.0.1:8000"]
    A --> F["Frontend estático<br/>HTML, CSS y JavaScript"]
    A --> E["Endpoints<br/>/auth y /api"]
    E --> DB[("SQLite<br/>/var/lib/carsystem360/carsystem.db")]
    A --> L["Logs de aplicación<br/>archivo y CloudWatch Logs"]
    S3A[("S3 artefactos<br/>backend.zip y manifiesto")] -.->|"artefacto de despliegue"| A
    S3B[("S3 respaldos<br/>carsystem.db")] -.->|"respaldo manual"| DB
    S3F[("S3 frontend<br/>archivo histórico")] -.->|"no se sirve en runtime"| A
    IAM["IAM + SSM<br/>administración"] -.->|"sesión administrada"| N
    IAM -.-> A
```

El frontend no se publica desde S3. El bucket de frontend conserva un artefacto histórico, pero no participa en la entrega de la interfaz. La interfaz se sirve desde FastAPI en la misma instancia y bajo el mismo origen que la API.

## 3. Justificación de la plataforma

AWS se eligió por la disponibilidad de cómputo, almacenamiento, identidad y administración remota en una sola plataforma, sin requerir la operación de un centro de datos propio.

La arquitectura se ajusta a Carsystem 360 por las siguientes razones:

- **EC2** permite ejecutar la API y el frontend en un entorno controlado, con sistema operativo, dependencias, servicio systemd y disco persistente administrados por el equipo.
- **NGINX** centraliza la entrada pública, aplica la redirección a HTTPS y separa el servidor web de la aplicación interna.
- **FastAPI** concentra la lógica de negocio, la autenticación y la publicación del frontend, evitando un segundo servicio de hosting para la interfaz.
- **S3** separa los artefactos de despliegue y los respaldos del servidor de aplicación, sin convertirse en un servidor web del frontend.
- **IAM** permite separar las identidades de administración, backend, frontend y lectura, y aplicar permisos mínimos por grupo.
- **HTTPS con Let's Encrypt** protege la comunicación entre los usuarios y el sistema sin costo de certificado y con renovación automatizada mediante Certbot.

Mantener frontend y backend bajo el mismo origen aporta varias ventajas:

- No se requiere CORS para las llamadas del frontend a la API.
- El navegador utiliza rutas relativas (`/auth/...` y `/api/...`), sin direcciones IP ni dominios embebidos.
- La sesión JWT y las cookies o almacenamiento del navegador comparten el mismo origen.
- Se reduce la superficie de configuración y se evita duplicar reglas de seguridad entre dos dominios.

La base de datos se mantiene fuera del directorio público y fuera del árbol de la aplicación (`/var/lib/carsystem360/carsystem.db`). Esto evita que un archivo de base pueda ser servido por `StaticFiles` o por NGINX y permite preservarla durante las actualizaciones del código.

No forman parte de esta arquitectura CloudFront, API Gateway, balanceadores de carga, Kubernetes, ECS, EKS, RDS ni un servicio independiente de hosting del frontend.

## 4. Arquitectura de nube

### 4.1 Red

La instancia se ejecuta en una VPC dedicada con una subnet pública y salida a Internet mediante un Internet Gateway.

| Componente | Valor |
|---|---|
| Región | `us-east-1` |
| Zona de disponibilidad | `us-east-1a` |
| VPC | `vpc-0c56357babdd84c03` (`10.20.0.0/16`) |
| Subnet pública | `subnet-03e081e38765f002f` (`10.20.1.0/24`) |
| Internet Gateway | `igw-05b169a56c52d5b66` |
| Tabla de rutas | `rtb-0c3046bca68fdcdee` |
| Ruta por defecto | `0.0.0.0/0` hacia el Internet Gateway |
| Security Group | `sg-01aed98a3c7f105bf` |

El Security Group permite únicamente:

| Puerto | Protocolo | Origen | Uso |
|---|---|---|---|
| 80 | TCP | `0.0.0.0/0` | Redirección HTTP a HTTPS y validación ACME |
| 443 | TCP | `0.0.0.0/0` | HTTPS público |

No hay reglas de entrada para el puerto 22 ni para el puerto 8000. La salida está permitida hacia `0.0.0.0/0` para actualizaciones del sistema, SSM, S3 y Let's Encrypt. Aunque el sistema operativo tenga un demonio SSH escuchando en el puerto 22, no es alcanzable desde Internet por ausencia de regla de entrada en el Security Group.

### 4.2 Cómputo

| Componente | Valor |
|---|---|
| Instancia | `i-0dc290bb5a3f7df36` |
| Tipo | `t3.micro` |
| Sistema operativo | Ubuntu Server 24.04 LTS |
| AMI | `ami-0f3cf53976cd62294` (`ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-20261205`) |
| Arquitectura | `x86_64` |
| IP pública | `18.214.36.199` |
| IP privada | `10.20.1.21` |
| Estado | `running` |
| Perfil de instancia | `bootcamp2-mvp-directo-BackendInstanceProfile-g1VDEtKMxrzb` |
| Rol de instancia | `bootcamp2-mvp-directo-BackendRole-iqfKxHxbHENC` |
| Volumen raíz | `vol-0771bd341745a3752`, 10 GB, `gp3`, cifrado |
| Cifrado EBS | Sí, con clave administrada por AWS para EBS |
| Borrado del volumen | `DeleteOnTermination: true` |
| Metadatos | IMDSv2 obligatorio (`HttpTokens: required`) |

La IP pública es la asignada por EC2; no se identificó una Elastic IP asociada. En consecuencia, un detener e iniciar la instancia puede cambiar la IP pública, el nombre `sslip.io` y la validez del certificado actual. Esta condición se registra como una limitación operativa.

### 4.3 Certificado y dominio

| Componente | Valor |
|---|---|
| Dominio | `18-214-36-199.sslip.io` |
| Resolución | sslip.io resuelve el nombre a la IP pública |
| Autoridad certificadora | Let's Encrypt |
| Tipo de clave | ECDSA |
| Certificado | `/etc/letsencrypt/live/18-214-36-199.sslip.io/fullchain.pem` |
| Clave privada | `/etc/letsencrypt/live/18-214-36-199.sslip.io/privkey.pem` |
| Vencimiento | `2027-03-06 17:51:53 UTC` |
| Renovación | `certbot.timer`, activo y habilitado; próxima ejecución observada `2026-12-07 02:15:54 UTC` |

No se identificaron zonas hospedadas en Route 53 ni certificados en ACM. El nombre utiliza sslip.io y el certificado se administra en la instancia con Certbot.

## 5. Componentes y servicios AWS

### 5.1 EC2 y almacenamiento

La instancia ejecuta el servicio de aplicación y el servidor web. El volumen raíz es un `gp3` de 10 GB, cifrado, con borrado al terminar la instancia. La aplicación y los datos persistentes se separan en el sistema de archivos:

- Código: `/opt/carsystem360/releases/v1`
- Enlace activo: `/opt/carsystem360/current`
- Entorno virtual: `/opt/carsystem360/venv`
- Base de datos: `/var/lib/carsystem360/carsystem.db`
- Configuración sensible: `/etc/carsystem360/backend.env`
- Logs: `/var/log/carsystem360/backend.log`
- Respaldos locales: `/var/backups/carsystem`

### 5.2 S3

| Bucket | Finalidad | Contenido observado |
|---|---|---|
| `bootcamp2-386460365916-artefactos` | Artefactos de despliegue | `backend.zip` histórico, `releases/carsystem-v1/backend.zip`, `manifest.json` y `deploy.sh` |
| `bootcamp2-386460365916-frontend` | Archivo histórico de frontend | `frontend.zip`; no se usa como hosting |
| `bootcamp2-386460365916-respaldos` | Respaldos de base de datos | `carsystem/v1/carsystem-initial-20261206T2032Z.db` |

Los tres buckets tienen:

- Cifrado por defecto SSE-S3 (`AES256`).
- Versionado habilitado.
- Bloqueo completo de acceso público.
- Política que deniega `s3:*` cuando `aws:SecureTransport` es `false`.
- Estado de política no pública (`IsPublic: false`).

El bucket de frontend no sirve la aplicación. La interfaz se entrega desde FastAPI. El artefacto V1 está en:

`s3://bootcamp2-386460365916-artefactos/releases/carsystem-v1/backend.zip`

### 5.3 IAM

Los usuarios IAM son identidades de administración de AWS, distintas de los usuarios de la aplicación Carsystem 360.

| Usuario IAM | Grupo | Propósito |
|---|---|---|
| `admin-nube` | `Bootcamp2Administradores` | Administración de la cuenta; incluye `AdministratorAccess` |
| `desarrollador-backend` | `Bootcamp2Backend` | Trabajo sobre artefactos y despliegue del backend |
| `desarrollador-frontend` | `Bootcamp2Frontend` | Trabajo sobre artefactos del frontend |
| `jueces-solo-lectura` | `Bootcamp2Jueces` | Lectura y auditoría; incluye `ReadOnlyAccess` y denegaciones explícitas |
| `IA-agent` | Sin grupo | Identidad de administración usada por las herramientas del agente; tiene `AdministratorAccess` directo |

Los grupos no administradores incluyen `Bootcamp2SinGestionIamNiFacturacion`, `Bootcamp2SignInLocalDevelopmentAccess` y `Bootcamp2AutoservicioPassword`. El grupo de jueces incluye además `Bootcamp2JuecesDenegaciones` y `ReadOnlyAccess`.

El rol de instancia tiene:

- `AmazonSSMManagedInstanceCore`.
- Política inline `LeerArtefactosYFrontend`: lectura y listado de los buckets de artefactos y frontend.
- Política inline `EscribirLogs`: creación de streams y envío de logs al grupo `/bootcamp2/backend`.

El rol de instancia no tiene permiso de escritura en el bucket de respaldos. El respaldo inicial se cargó mediante una URL prefirmada generada por una identidad administrativa.

### 5.4 CloudWatch y presupuestos

- Grupo de logs: `/bootcamp2/backend`.
- Retención: 7 días.
- Stream observado: `i-0dc290bb5a3f7df36`.
- Agente de CloudWatch: activo y habilitado; recolecta `/var/log/carsystem360/backend.log`.
- Alarmas de CloudWatch: no se identificaron alarmas de métricas, compuestas ni de logs.

Presupuestos existentes:

| Presupuesto | Límite | Notificaciones |
|---|---|---|
| `presupuesto-diario-costos-5-usd` | USD 5 diarios | 100 % del gasto real |
| `presupuesto-mensual-costos-100-usd` | USD 100 mensuales | 50 %, 80 % y 100 % del gasto real |

Al momento de la auditoría, la API de Presupuestos reportó un gasto real de `0.0 USD` para ambos presupuestos. Este valor no se utiliza como cifra definitiva de facturación; la referencia autorizada es AWS Billing y Cost Explorer.

## 6. Flujo de comunicación y publicación

```mermaid
sequenceDiagram
    participant U as Navegador
    participant N as NGINX
    participant A as FastAPI/Uvicorn
    participant DB as SQLite
    participant S3 as S3

    U->>N: GET https://18-214-36-199.sslip.io/
    N->>A: proxy_pass 127.0.0.1:8000
    A->>A: FileResponse / StaticFiles
    A-->>U: HTML, CSS y JavaScript

    U->>N: POST /auth/login
    N->>A: proxy_pass 127.0.0.1:8000
    A->>DB: Consulta de usuario y hash
    A-->>U: Token JWT

    U->>N: GET /api/... con Bearer
    N->>A: proxy_pass 127.0.0.1:8000
    A->>DB: Consulta parametrizada
    A-->>U: Respuesta JSON

    Note over A,S3: S3 no participa en el runtime del frontend. Solo almacena artefactos y respaldos.
```

### 6.1 Publicación HTTP y HTTPS

- NGINX escucha en `0.0.0.0:80` y `0.0.0.0:443`, además de IPv6.
- Las solicitudes HTTP al dominio reciben `301` hacia la misma URL en HTTPS.
- El servidor por defecto en 80 devuelve `444` para nombres no reconocidos.
- El servidor por defecto en 443 rechaza el handshake TLS para nombres no reconocidos.
- La IP directa no permite saltarse NGINX: HTTP responde con cierre de conexión y HTTPS rechaza el handshake.

### 6.2 Enrutamiento

| Ruta | Responsable | Comportamiento |
|---|---|---|
| `/` | FastAPI | Entrega `carsystem-comercial.html` |
| `/carsystem-comercial.html` | FastAPI `StaticFiles` | Portal comercial |
| `/carsystem-admin.html` | FastAPI `StaticFiles` | Portal administrativo |
| `/api.html` | FastAPI `StaticFiles` | Consola de consulta de datos reales |
| `/src/*` | FastAPI `StaticFiles` | CSS, JavaScript y recursos |
| `/auth/login` | FastAPI | Autenticación con formulario |
| `/auth/me` | FastAPI | Usuario, rol y permisos |
| `/api/*` | FastAPI | CRUD y vistas protegidas por rol |
| `/docs` | FastAPI | Swagger habilitado |
| `/openapi.json` | FastAPI | Contrato OpenAPI |

NGINX no sirve el frontend desde `/var/www` para esta aplicación. Todo el tráfico de la aplicación se envía a `127.0.0.1:8000` mediante `proxy_pass`.

### 6.3 Sesión y API

- El login de personal usa `POST /auth/login` con `application/x-www-form-urlencoded`.
- El token JWT se conserva en `sessionStorage` del navegador.
- Las llamadas posteriores envían `Authorization: Bearer`.
- `/auth/me` devuelve el rol y el mapa de permisos por sección.
- El frontend administrativo filtra las vistas disponibles según los permisos del rol.
- Los endpoints de datos validan los permisos en el backend; no dependen de que el frontend oculte un botón.

## 7. Base de datos y almacenamiento

### 7.1 SQLite

| Aspecto | Valor |
|---|---|
| Ruta | `/var/lib/carsystem360/carsystem.db` |
| Propietario | `carsystem:carsystem` |
| Permisos del archivo | `600` |
| Permisos del directorio | `750` |
| Acceso público | No; no hay puerto de base de datos expuesto |
| Inicialización | Desde `schema.sql` y CSV al crear una base nueva |
| Backend | SQLite nativo de Python, sin ORM |

La base no está dentro de `/opt/carsystem360`, no está bajo `StaticFiles` y no se sirve por NGINX. Esto protege el archivo frente a descargas accidentales y permite actualizar el código sin reemplazar los datos.

La base contiene las tablas de negocio, roles, secciones, permisos y auditoría. En la auditoría se verificaron 12 productos, 9 usuarios y 2 registros de auditoría correspondientes a la actualización de credenciales de prueba. No se documentan contraseñas ni hashes.

### 7.2 Artefactos y respaldos

- El artefacto de aplicación incluye backend, frontend, `schema.sql` y CSV.
- No incluye `carsystem.db`, `.env` ni hashes de credenciales preexistentes.
- El respaldo de base de datos se almacena localmente y en el bucket de respaldos.
- El bucket de frontend conserva un ZIP histórico, pero no se utiliza para servir la aplicación.

## 8. Seguridad y controles implementados

### 8.1 Controles de la guía del Bootcamp

| Control | Qué protege | Implementación en Carsystem 360 | Evidencia | Estado |
|---|---|---|---|---|
| 1. Contraseñas con hash seguro | Credenciales de usuarios de la aplicación | Argon2id mediante `pwdlib`; `password_hash` no se expone en la API | Código de autenticación, tabla `usuarios`, login funcional | Implementado |
| 2. Autorización por roles y permisos en backend | Acceso a tablas, vistas y operaciones | `rol_permiso` como fuente de verdad; `require_section` en cada router; `/auth/me` devuelve permisos | Pruebas con roles: 200/403 coherentes; políticas IAM separadas | Implementado |
| 3. Validación de entradas y consultas parametrizadas | Inyección SQL y datos inválidos | Modelos Pydantic generados desde el esquema; valores SQL parametrizados; identificadores desde el esquema y entre comillas | Código de `crud.py`; endpoints probados | Implementado |
| 4. Secretos y claves fuera del código | `SECRET_KEY` y configuración sensible | `/etc/carsystem360/backend.env` con permisos `600`; `.env` ausente del release; `.env.example` sin valores | `stat` del archivo; ausencia de `.env` en `/opt/carsystem360/releases/v1` | Implementado |
| 5. Uso de datos propios y protección de información | Datos de negocio y datos personales | SQLite privada; S3 privado; autenticación en la API | Permisos de base, bloqueo público de S3, pruebas de acceso | Parcial: varios módulos del frontend siguen en modo demo/localStorage |
| 6. Registro de usuario y hora de cambios | Trazabilidad de escrituras | Tabla `auditoria` con `usuario_id` y `fecha_hora`; CRUD y cambio de contraseña insertan registros | Esquema y 2 registros de auditoría observados; login no se audita | Parcial |
| 7. Respaldo y restauración de la base | Recuperación ante pérdida o corrupción | Respaldo local y copia en S3; procedimiento de restauración documentado | Archivo local y objeto S3 verificados; restauración no ejecutada | Parcial: respaldo manual, sin automatización ni prueba de restauración |
| 8. Protección de integraciones externas | Credenciales de servicios externos | No se identificaron integraciones externas activas en V1; no hay credenciales externas en el artefacto | Revisión de configuración y artefacto | No aplica en V1 / pendiente si se habilitan |

### 8.2 Controles de publicación

| Control | Implementación | Evidencia | Estado |
|---|---|---|---|
| HTTPS | Let's Encrypt, TLS 1.2/1.3, redirección 301 | Certificado ECDSA vigente; `curl` y `openssl` | Implementado |
| Base de datos no pública | SQLite en `/var/lib`, sin puerto de red | `ss` sin puerto de base; permisos `600` | Implementado |
| Uvicorn solo localhost | `--host 127.0.0.1 --port 8000` | `ss` muestra `127.0.0.1:8000` | Implementado |
| Separación web/aplicación | NGINX público en 80/443; FastAPI interno | Configuración NGINX y unit systemd | Implementado |
| Protección de configuración y secretos | `backend.env` `600` de `root`; sin `.env` en el código | `stat` y listado del release | Implementado |
| Separación de permisos IAM | Grupos por función; rol de instancia limitado | Usuarios, grupos, políticas y rol de instancia | Implementado, con la excepción administrativa de `admin-nube` e `IA-agent` |
| Protección de buckets S3 | Bloqueo público, SSE-S3, versionado y denegación de HTTP | Configuración de los tres buckets | Implementado |
| Acceso administrativo restringido | Sin SSH público; SSM Session Manager; agente SSM activo | Security Group sin puerto 22; SSM `Online` | Implementado |

### 8.3 Distinción entre usuarios

- Los **usuarios IAM** (`admin-nube`, `desarrollador-backend`, `desarrollador-frontend`, `jueces-solo-lectura`, `IA-agent`) administran AWS.
- Los **usuarios de Carsystem 360** están en la tabla SQLite `usuarios` y se autentican con JWT. Sus roles son de negocio (`admin`, `gerencia`, `asesor`, `lider_comercial`, `bodega`) y no son usuarios IAM.

No se incluyen credenciales de ninguno de los dos tipos en este documento.

## 9. Despliegue y administración

### 9.1 Organización en el servidor

| Recurso | Ruta |
|---|---|
| Aplicación activa | `/opt/carsystem360/current` → `/opt/carsystem360/releases/v1` |
| Código y frontend | `/opt/carsystem360/releases/v1` |
| Entorno virtual | `/opt/carsystem360/venv` |
| Servicio systemd | `/etc/systemd/system/carsystem360.service` |
| Variables de entorno | `/etc/carsystem360/backend.env` |
| Base de datos | `/var/lib/carsystem360/carsystem.db` |
| Log de aplicación | `/var/log/carsystem360/backend.log` |
| Configuración NGINX | `/etc/nginx/sites-available/carsystem360.conf` |
| Sitio NGINX por defecto | `/etc/nginx/sites-available/00-default-deny.conf` |
| Certificado | `/etc/letsencrypt/live/18-214-36-199.sslip.io/` |
| Respaldos locales | `/var/backups/carsystem/` |
| Artefactos S3 | `s3://bootcamp2-386460365916-artefactos/releases/carsystem-v1/` |
| Respaldos S3 | `s3://bootcamp2-386460365916-respaldos/carsystem/v1/` |

### 9.2 Servicio systemd

El servicio `carsystem360.service`:

- Se ejecuta como usuario `carsystem`.
- Usa `WorkingDirectory=/opt/carsystem360/current`.
- Carga `/etc/carsystem360/backend.env`.
- Ejecuta Uvicorn en `127.0.0.1:8000` con `--proxy-headers`.
- Reinicia automáticamente ante fallo (`Restart=always`).
- Escribe stdout y stderr en `/var/log/carsystem360/backend.log`.
- Está habilitado para iniciar con el sistema.

### 9.3 NGINX

NGINX 1.24.0 en Ubuntu:

- Escucha en 80 y 443.
- Redirige HTTP a HTTPS.
- Mantiene una ubicación ACME para la renovación de Certbot.
- Envía `/` a `http://127.0.0.1:8000`.
- Aplica HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` y CSP.
- Usa un servidor por defecto que rechaza la IP directa.

La CSP actual permite estilos y scripts inline y Google Fonts para que el frontend existente funcione. Es una medida temporal de compatibilidad y debe endurecerse en una siguiente iteración.

### 9.4 Despliegue de artefactos

El artefacto V1 se publica en S3 y se descarga en la instancia mediante SSM. El artefacto `releases/carsystem-v1/backend.zip` tiene 165.354 bytes y SHA-256 `be31110f6b179b9d90b0492603af3fa33a83b0b1c28d6bc7035d895c67503661`; el prefijo incluye además `manifest.json` y `deploy.sh`. El proceso conserva la versión anterior y permite rollback:

1. Se carga `backend.zip` en `releases/carsystem-v1/`.
2. Se valida su SHA-256 contra el manifiesto.
3. Se descomprime en `/opt/carsystem360/releases/v1`.
4. Se instala el entorno virtual y las dependencias.
5. Se crea la base solo si no existe.
6. Se actualiza el enlace `current`.
7. Se reinicia el servicio y se valida la respuesta local.
8. Los artefactos y configuraciones anteriores se conservan en `/var/backups/carsystem/` y en las versiones de S3.

### 9.5 Acceso administrativo

No se utiliza SSH público. La administración se realiza mediante AWS Systems Manager:

```bash
aws ssm start-session --target i-0dc290bb5a3f7df36
```

El agente SSM está `Online`, activo y habilitado. El Security Group no expone el puerto 22.

### 9.6 Comandos de operación

Dentro de la instancia, mediante SSM Session Manager:

```bash
# Estado de FastAPI
sudo systemctl status carsystem360 --no-pager

# Logs del servicio
sudo journalctl -u carsystem360 -n 100 --no-pager
sudo tail -n 100 /var/log/carsystem360/backend.log

# Reinicio de la aplicación
sudo systemctl restart carsystem360

# Validación de NGINX
sudo nginx -t
sudo systemctl status nginx --no-pager

# Estado de la base y respaldos
sudo ls -l /var/lib/carsystem360/carsystem.db
sudo ls -l /var/backups/carsystem/

# Existencia de respaldos en S3
aws s3 ls s3://bootcamp2-386460365916-respaldos/carsystem/v1/
```

Desde un equipo con acceso al dominio:

```bash
curl -I https://18-214-36-199.sslip.io/
curl -sS https://18-214-36-199.sslip.io/docs | head
curl -sS https://18-214-36-199.sslip.io/openapi.json | head
```

Los comandos de AWS requieren un perfil autenticado; no incluyen credenciales embebidas.

## 10. Respaldos y recuperación

### 10.1 Respaldos verificados

- Respaldo local: `/var/backups/carsystem/carsystem.db-20261206T202943Z`.
- Respaldo en S3: `s3://bootcamp2-386460365916-respaldos/carsystem/v1/carsystem-initial-20261206T2032Z.db`.
- Tamaño del respaldo S3: 212.992 bytes.
- Cifrado del objeto: SSE-S3 (`AES256`).
- El bucket de respaldos tiene versionado y bloqueo público.

El respaldo es **manual**. No se identificaron:

- Temporizador o cron de respaldo de la base.
- Plan de AWS Backup.
- Política de ciclo de vida de EBS (DLM).
- Snapshots EBS automáticos.
- Prueba de restauración completa ejecutada durante esta auditoría.

### 10.2 Procedimiento de restauración

El procedimiento previsto es:

1. Detener `carsystem360`.
2. Copiar el respaldo seleccionado a `/var/lib/carsystem360/carsystem.db`.
3. Asignar propietario `carsystem:carsystem` y permisos `600`.
4. Iniciar `carsystem360`.
5. Verificar `/`, `/docs`, login y una consulta autenticada.

La restauración debe probarse en una ventana controlada antes de considerarse un control completamente validado.

### 10.3 Recuperación de la aplicación

- `systemd` reinicia el servicio si falla.
- El artefacto V1 y los artefactos anteriores permanecen en S3.
- La versión anterior del backend y las configuraciones previas están en `/var/backups/carsystem/`.
- El enlace `current` permite volver a un release anterior.
- La base de datos es independiente del release y no se reemplaza al actualizar el código.

## 11. Acceso a la aplicación

| Acceso | URL |
|---|---|
| Portal comercial | `https://18-214-36-199.sslip.io/` |
| Portal administrativo | `https://18-214-36-199.sslip.io/carsystem-admin.html` |
| Consola de datos reales | `https://18-214-36-199.sslip.io/api.html` |
| Documentación de API | `https://18-214-36-199.sslip.io/docs` |

La autenticación de la aplicación es JWT sobre la tabla SQLite `usuarios`; las contraseñas se almacenan con Argon2id. Los usuarios IAM de AWS son independientes y se utilizan para administración de la nube.

El puerto 8000 no es accesible desde Internet. La IP directa no permite saltarse NGINX. El acceso administrativo a la instancia se realiza por SSM.

## 12. Costos y consideraciones operativas

### 12.1 Componentes que generan consumo

- **EC2:** instancia `t3.micro` en ejecución.
- **EBS:** volumen `gp3` de 10 GB y sus operaciones.
- **IPv4 pública:** dirección pública asignada a la instancia.
- **S3:** almacenamiento de artefactos y respaldos, solicitudes y versiones.
- **CloudWatch Logs:** ingesta y almacenamiento de logs con retención de 7 días.
- **Transferencia de datos:** salida hacia Internet y tráfico asociado a las solicitudes.
- **Presupuestos:** no generan costo por sí mismos, pero sus notificaciones dependen de la configuración de la cuenta.

No se incluyen valores de facturación inventados. La referencia autoritativa es AWS Billing y Cost Explorer.

### 12.2 Presupuestos

Existen dos presupuestos con notificaciones:

- `presupuesto-diario-costos-5-usd`: USD 5 diarios, alerta al 100 % del gasto real.
- `presupuesto-mensual-costos-100-usd`: USD 100 mensuales, alertas al 50 %, 80 % y 100 % del gasto real.

La API de Presupuestos reportó `0.0 USD` de gasto real al momento de la auditoría. Este dato no sustituye la facturación oficial.

### 12.3 Consideraciones operativas

- La instancia es única; no hay alta disponibilidad ni balanceo.
- No hay Elastic IP; un stop/start puede cambiar la IP pública y afectar el dominio y el certificado.
- La IP pública y el certificado están ligados al nombre `sslip.io`; si cambia la IP, se debe actualizar el certificado.
- El disco raíz es de 10 GB; se debe monitorear su uso.
- No hay alarmas de CloudWatch configuradas.
- No hay CloudTrail trail configurado.
- No hay AWS Backup ni DLM configurados.
- El respaldo de la base es manual.
- La CSP es permisiva de forma temporal.
- `/docs` está público.
- El frontend conserva módulos de demostración y `localStorage`; la integración completa de todos los módulos de negocio es una mejora posterior.

## 13. Estado de cumplimiento y mejoras pendientes

### 13.1 Controles implementados y verificados

- HTTPS con Let's Encrypt y redirección desde HTTP.
- NGINX como reverse proxy y terminación TLS.
- FastAPI sirviendo frontend y API en el mismo origen.
- Uvicorn limitado a `127.0.0.1:8000`.
- SQLite fuera del directorio público, con permisos `600`.
- Autenticación JWT y contraseñas Argon2id.
- Autorización por roles y permisos en el backend.
- Separación de identidades IAM por función.
- Rol de instancia con permisos limitados.
- Buckets S3 privados, cifrados, versionados y con denegación de HTTP.
- Variables sensibles fuera del código, en archivo `600`.
- Acceso administrativo por SSM, sin SSH público.
- CloudWatch Logs activo con retención de 7 días.
- Presupuestos con notificaciones configuradas.

### 13.2 Controles parciales o pendientes

| Tema | Estado | Mejora recomendada |
|---|---|---|
| Respaldo automático de SQLite | Pendiente | Programar un timer systemd o tarea equivalente con retención y verificación |
| Prueba de restauración | Pendiente | Restaurar un respaldo en una instancia o base temporal y validar login/API |
| Snapshots EBS | Pendiente | Evaluar DLM o AWS Backup según la política de recuperación |
| Alarmas de CloudWatch | Pendiente | Crear alarmas para disponibilidad, errores HTTP y uso de disco |
| CloudTrail | Pendiente | Habilitar un trail con retención y protección de logs |
| Endurecimiento de CSP | Pendiente | Eliminar `'unsafe-inline'`, refactorizar estilos/eventos inline y autoalojar fuentes |
| Exposición de `/docs` | Pendiente | Restringir o deshabilitar en producción |
| Elastic IP | Pendiente | Evaluar una IP elástica para evitar cambios de dominio y certificado |
| SQLite concurrente | Pendiente | Evaluar WAL y `busy_timeout` si aumenta la concurrencia |
| Dependencias | Pendiente | Fijar versiones y generar un lockfile |
| Integración funcional del frontend | Parcial | Sustituir módulos demo/localStorage por llamadas a la API en una fase posterior |
| Interfaz de administración de usuarios | Pendiente | Desarrollar pantallas para usuarios, roles, permisos y auditoría |
| Auditoría de login | Pendiente | Registrar intentos exitosos y fallidos sin almacenar contraseñas |
| Artefacto histórico del bucket frontend | Informativo | Conservar para rollback o retirar cuando exista una política de retención |

### 13.3 Conclusión

Carsystem 360 V1 está desplegado y operativo en la infraestructura AWS existente. La aplicación se sirve por HTTPS en `https://18-214-36-199.sslip.io`, con NGINX como reverse proxy, FastAPI/Uvicorn como servidor de aplicación, SQLite persistente fuera del código y S3 para artefactos y respaldos.

La arquitectura cubre los controles esenciales de publicación y separación de responsabilidades. Las brechas principales son la automatización y prueba de respaldos, el monitoreo proactivo, el endurecimiento de la CSP, la restricción de `/docs` y la integración completa de los módulos de negocio que aún funcionan en modo demostración.
