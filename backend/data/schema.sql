-- ============================================================================
-- Carsystem Conecta · MVP Reto 2 — Modelo de datos (SQLite)
-- ESTADO: PLAN / IDEACIÓN. No ejecutado. Se corre desde iniciar.sh al arrancar.
--
-- Arquitectura en 3 capas, todo en UN archivo: carsystem.db (fuera del repo).
--   Capa 1 · HISTÓRICA     -> se carga de los 9 CSV -> da la LÍNEA BASE
--   Capa 2 · OPERACIONAL   -> la genera el MVP      -> KPI nuevos (2,5,6,9) + seguridad
--   Capa 3 · REPORTE       -> metas, línea base y vistas -> endpoint solo lectura
--
-- SEGURIDAD: SQLite no tiene roles/permisos. Aquí viven INTEGRIDAD + AUDITORÍA
-- + hashes/roles ALMACENADOS. El control de acceso (quién cambia precios) lo
-- aplica la API usando usuarios.rol. Claves (Gemini, correo) van en .env, NO aquí.
-- ============================================================================

PRAGMA foreign_keys = ON;   -- SQLite NO valida FK si esto no está activo

-- ============================================================================
-- CAPA 1 · HISTÓRICA (cargada desde los CSV del expediente)
-- ============================================================================

CREATE TABLE clientes (
    cliente_id              TEXT PRIMARY KEY,
    nombre                  TEXT NOT NULL,
    segmento                TEXT NOT NULL CHECK (segmento IN ('Taller','Particular')),
    canal_preferido         TEXT,
    ciudad                  TEXT,
    zona                    TEXT,
    fecha_registro          TEXT,            -- ISO 8601 (YYYY-MM-DD); puede venir vacío
    contacto                TEXT,
    telefono                TEXT,
    vehiculo_o_especialidad TEXT,
    condicion_pago          TEXT,
    autoriza_tratamiento_datos TEXT,         -- 'Sí' / 'No registrado' (Ley 1581)
    correo                  TEXT             -- para el seguimiento por Make (solo con autorización)
);

-- Cartera RFM de E-Commerce (data/rfm_clientes.csv): segmento y descuento por cliente.
-- Solo la ve gerencia (sección tablero_gerencial). precios.py lee de aquí el segmento.
CREATE TABLE rfm_clientes (
    cliente_id        TEXT PRIMARY KEY REFERENCES clientes(cliente_id),
    tipo              TEXT CHECK (tipo IN ('Taller','Particular')),
    dias_sin_comprar  INTEGER CHECK (dias_sin_comprar >= 0),
    n_ventas          INTEGER CHECK (n_ventas >= 0),
    ingresos_cop      INTEGER CHECK (ingresos_cop >= 0),
    puntaje_r         INTEGER CHECK (puntaje_r BETWEEN 1 AND 3),
    puntaje_f         INTEGER CHECK (puntaje_f BETWEEN 1 AND 3),
    puntaje_m         INTEGER CHECK (puntaje_m BETWEEN 1 AND 3),
    codigo_rfm        TEXT,
    total_rfm         INTEGER,
    segmento          TEXT NOT NULL CHECK (segmento IN ('Campeones','Leales','Por recuperar','Nuevos u ocasionales')),
    descuento         REAL NOT NULL CHECK (descuento BETWEEN 0 AND 0.10),
    autoriza_contacto TEXT CHECK (autoriza_contacto IN ('Sí','No'))
);

CREATE TABLE productos (
    sku                   TEXT PRIMARY KEY,
    producto              TEXT NOT NULL,
    categoria             TEXT,
    precio_cop            INTEGER NOT NULL CHECK (precio_cop >= 0),
    marca                 TEXT,
    referencia_fabricante TEXT,
    compatibilidad        TEXT,
    especificacion        TEXT,
    garantia_meses        INTEGER CHECK (garantia_meses >= 0),
    proveedor             TEXT
);

-- Compatibilidad estructurada por vehículo (data/compatibilidad.csv): alimenta el buscador
-- por marca, modelo y año del portal. Un SKU sin filas (p. ej. baterías) se confirma con un asesor.
CREATE TABLE compatibilidad (
    sku        TEXT NOT NULL REFERENCES productos(sku),
    marca      TEXT NOT NULL,
    modelo     TEXT NOT NULL,
    anio_desde INTEGER NOT NULL,
    anio_hasta INTEGER NOT NULL CHECK (anio_hasta >= anio_desde),
    PRIMARY KEY (sku, marca, modelo)
);

CREATE TABLE inventario (
    sku                     TEXT PRIMARY KEY REFERENCES productos(sku),
    producto                TEXT,
    categoria               TEXT,
    ubicacion               TEXT,
    stock_registrado        INTEGER CHECK (stock_registrado >= 0),
    stock_fisico            INTEGER CHECK (stock_fisico >= 0),
    diferencia              INTEGER,          -- stock_fisico - stock_registrado
    stock_minimo            INTEGER CHECK (stock_minimo >= 0),
    tiempo_reposicion_dias  INTEGER CHECK (tiempo_reposicion_dias >= 0),
    costo_promedio_cop      INTEGER CHECK (costo_promedio_cop >= 0),  -- clave para margen/ROI
    ultima_actualizacion_hoja TEXT,
    fecha_conteo_fisico     TEXT,
    unidades_vendidas_jul_sep INTEGER CHECK (unidades_vendidas_jul_sep >= 0),
    imagen                  TEXT              -- URL o ruta de la foto; vacío = imagen genérica en el portal
);

CREATE TABLE cotizaciones (
    cotizacion_id   TEXT PRIMARY KEY,
    fecha           TEXT NOT NULL,
    cliente_id      TEXT NOT NULL REFERENCES clientes(cliente_id),
    sku             TEXT NOT NULL REFERENCES productos(sku),   -- rechaza SKU inexistente (ZX-999)
    cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
    canal           TEXT NOT NULL,
    horas_respuesta REAL CHECK (horas_respuesta >= 0),
    estado          TEXT NOT NULL CHECK (estado IN ('Ganada','Perdida')),
    motivo_perdida  TEXT     -- NULL/'' si Ganada; texto si Perdida
);

CREATE TABLE ventas (
    venta_id      TEXT PRIMARY KEY,
    cotizacion_id TEXT UNIQUE REFERENCES cotizaciones(cotizacion_id),  -- 1 venta : 1 cotización
    fecha         TEXT NOT NULL,
    cliente_id    TEXT NOT NULL REFERENCES clientes(cliente_id),
    sku           TEXT NOT NULL REFERENCES productos(sku),
    cantidad      INTEGER NOT NULL CHECK (cantidad > 0),
    valor_cop     INTEGER NOT NULL CHECK (valor_cop >= 0)
);

CREATE TABLE campanas (
    campana_id                  TEXT PRIMARY KEY,
    nombre                      TEXT NOT NULL,
    canal                       TEXT,
    tipo                        TEXT,
    fecha_inicio                TEXT,
    fecha_fin                   TEXT,
    objetivo_declarado          TEXT,
    inversion_cop               INTEGER CHECK (inversion_cop >= 0),   -- gasto de pauta (ROAS)
    publicaciones               INTEGER,
    alcance                     INTEGER,
    interacciones               INTEGER,
    clics                       INTEGER,
    mensajes_recibidos_plataforma INTEGER,
    contactos_registrados       INTEGER,
    cotizaciones_con_origen     INTEGER,
    ventas_con_origen           INTEGER,
    valor_ventas_con_origen_cop INTEGER CHECK (valor_ventas_con_origen_cop >= 0),
    nota_medicion               TEXT
);

-- Cifras finales de Marketing por campaña (panel de campañas v2): código ?c=, segmento,
-- inversión (en CMP-03 a CMP-05, costo estimado en horas del equipo), enlace y QR.
-- campanas conserva los datos originales del caso. Sin FK: CMP-06 aún no tiene resultados.
CREATE TABLE campanas_enlaces (
    codigo_campana TEXT PRIMARY KEY,          -- IG-CMP01: el que va en ?c= y el que recibe Make
    campana_id     TEXT NOT NULL UNIQUE,
    nombre         TEXT NOT NULL,
    canal          TEXT,
    tipo           TEXT,
    segmento       TEXT CHECK (segmento IN ('Particular','Taller','Ambos')),
    inversion_cop  INTEGER CHECK (inversion_cop >= 0),
    tipo_inversion TEXT,
    fecha_inicio   TEXT,
    fecha_fin      TEXT,
    enlace_entrada TEXT,
    qr             TEXT
);

CREATE TABLE interacciones (
    interaccion_id          TEXT PRIMARY KEY,
    fecha                   TEXT,
    hora_entrada            TEXT,
    canal                   TEXT,
    cliente_id              TEXT REFERENCES clientes(cliente_id),      -- nullable (hay anónimos)
    origen_contacto         TEXT,
    campana_id              TEXT REFERENCES campanas(campana_id),      -- nullable
    asesor_id               TEXT,
    motivo                  TEXT,
    cotizacion_id           TEXT REFERENCES cotizaciones(cotizacion_id), -- nullable
    sku_consultado          TEXT REFERENCES productos(sku),            -- nullable
    minutos_primera_respuesta INTEGER CHECK (minutos_primera_respuesta >= 0),
    minutos_envio_precio    INTEGER CHECK (minutos_envio_precio >= 0),
    resultado               TEXT
);

CREATE TABLE publicaciones (
    post_id          TEXT PRIMARY KEY,
    fecha            TEXT,
    red              TEXT,
    formato          TEXT,
    tema             TEXT,
    texto            TEXT,
    campana_id       TEXT REFERENCES campanas(campana_id),
    pagada           TEXT,       -- 'Sí'/'No'
    alcance          INTEGER,
    me_gusta         INTEGER,
    comentarios      INTEGER,
    compartidos      INTEGER,
    guardados        INTEGER,
    interacciones    INTEGER,
    clics_enlace     INTEGER,
    mensajes_directos INTEGER
);

-- Base de conocimiento de Contenidos (data/base_conocimiento.csv): única fuente del
-- asistente de PQR. KB-01..KB-19 generales, KB-20..KB-31 una ficha por referencia,
-- SEG-01..SEG-03 reglas contra la manipulación.
CREATE TABLE base_conocimiento (
    id               TEXT PRIMARY KEY,
    tema             TEXT NOT NULL,
    pregunta         TEXT NOT NULL,
    respuesta        TEXT NOT NULL,
    palabras_clave   TEXT,
    sku              TEXT REFERENCES productos(sku),   -- solo en las fichas KB-20..KB-31
    fuente           TEXT,
    estado           TEXT,
    escalar_a_asesor TEXT NOT NULL CHECK (escalar_a_asesor IN ('Sí','No'))
);

CREATE TABLE pqr (
    pqr_id          TEXT PRIMARY KEY,
    fecha           TEXT,
    cliente_id      TEXT REFERENCES clientes(cliente_id),
    venta_id        TEXT REFERENCES ventas(venta_id),          -- nullable
    cotizacion_id   TEXT REFERENCES cotizaciones(cotizacion_id),
    sku             TEXT REFERENCES productos(sku),
    tipo            TEXT,
    canal           TEXT,
    descripcion     TEXT,
    estado          TEXT CHECK (estado IN ('Abierta','Cerrada')),
    dias_resolucion INTEGER CHECK (dias_resolucion >= 0),
    responsable     TEXT
);

-- ============================================================================
-- CAPA 2 · OPERACIONAL (la genera el MVP durante la jornada y la prueba del jurado)
-- ============================================================================

-- --- Control de acceso basado en roles (RBAC) ---
-- Catálogo de roles de la aplicación.
CREATE TABLE roles (
    rol         TEXT PRIMARY KEY,
    descripcion TEXT NOT NULL
);

-- Secciones / recursos de la app y del tablero. es_gerencial marca lo restringido.
CREATE TABLE secciones (
    seccion      TEXT PRIMARY KEY,
    descripcion  TEXT NOT NULL,
    es_gerencial INTEGER NOT NULL DEFAULT 0 CHECK (es_gerencial IN (0,1))
);

-- Usuarios de la app. Control #1 (hash) y #2 (rol verificado en la API).
CREATE TABLE usuarios (
    usuario_id            INTEGER PRIMARY KEY,
    nombre                TEXT NOT NULL,
    email                 TEXT NOT NULL UNIQUE,   -- clave del RLS de Power BI (USERPRINCIPALNAME)
    password_hash         TEXT,                   -- NULL = sin contraseña aún (sin defaults); se fija al primer ingreso
    rol                   TEXT NOT NULL REFERENCES roles(rol),
    asesor_id             TEXT,                   -- liga asesor/líder con SUS filas (RLS por alcance); NULL en otros roles
    debe_cambiar_password INTEGER NOT NULL DEFAULT 1 CHECK (debe_cambiar_password IN (0,1)),
    activo                INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0,1)),
    creado_en             TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Matriz de permisos: QUÉ hace cada rol en cada sección y con qué ALCANCE.
-- Única fuente de verdad: la API la lee para permitir/negar; Power BI, para el RLS.
-- Solo hay fila donde HAY acceso (ausencia = sin acceso).
CREATE TABLE rol_permiso (
    rol     TEXT NOT NULL REFERENCES roles(rol),
    seccion TEXT NOT NULL REFERENCES secciones(seccion),
    nivel   TEXT NOT NULL CHECK (nivel IN ('ver','editar','admin')),
    alcance TEXT NOT NULL CHECK (alcance IN ('propio','equipo','area','todo')),
    PRIMARY KEY (rol, seccion)
);

-- --- SIEMBRA: roles ---
INSERT INTO roles VALUES
 ('gerencia',        'Dirección: negocio, precios, RFM, metas'),
 ('lider_comercial', 'Líder de ventas: hereda asesor + ve al equipo'),
 ('asesor',          'Asesor de ventas: atiende su bandeja'),
 ('bodega',          'Inventario y entregas'),
 ('admin',           'Administración técnica de la plataforma'),
 ('cliente_taller',     'Cliente taller: consulta el catálogo'),
 ('cliente_particular', 'Cliente particular: consulta el catálogo');

-- --- SIEMBRA: secciones ---
INSERT INTO secciones (seccion, descripcion, es_gerencial) VALUES
 ('catalogo',           'Catálogo y existencias',            0),
 ('bandeja',            'Bandeja de solicitudes',            0),
 ('precios',            'Cambiar precios',                   0),
 ('reglas_metas',       'Reglas y metas',                    0),
 ('inventario_ajuste',  'Ajuste de inventario',              0),
 ('tablero_operativo',  'Tablero operativo',                 0),
 ('tablero_comercial',  'Tablero comercial avanzado',        0),
 ('tablero_marketing',  'Tablero marketing (ROAS)',          0),
 ('tablero_gerencial',  'Tablero gerencial (RFM, márgenes)', 1),
 ('tablero_inventario', 'Tablero inventario (opcional)',     0),
 ('usuarios_config',    'Usuarios y configuración',          1),
 ('respaldo',           'Respaldo y restauración',           1),
 ('auditoria',          'Auditoría',                         1);

-- --- SIEMBRA: matriz de permisos (la tabla que define el acceso) ---
INSERT INTO rol_permiso (rol, seccion, nivel, alcance) VALUES
 -- asesor: solo su bandeja y su desempeño
 ('asesor','catalogo','ver','todo'),
 ('asesor','bandeja','editar','propio'),
 ('asesor','tablero_operativo','ver','propio'),
 -- lider_comercial: hereda asesor, alcance equipo, + comercial y marketing
 ('lider_comercial','catalogo','ver','todo'),
 ('lider_comercial','bandeja','editar','equipo'),
 ('lider_comercial','reglas_metas','ver','todo'),
 ('lider_comercial','tablero_operativo','ver','equipo'),
 ('lider_comercial','tablero_comercial','ver','equipo'),
 ('lider_comercial','tablero_marketing','ver','todo'),
 -- bodega: inventario y entregas
 ('bodega','catalogo','ver','todo'),
 ('bodega','inventario_ajuste','editar','area'),
 ('bodega','tablero_inventario','ver','area'),
 -- gerencia: supervisa bandeja (ver), cambia precios, ve todo el tablero
 ('gerencia','catalogo','ver','todo'),
 ('gerencia','bandeja','ver','todo'),
 ('gerencia','precios','editar','todo'),
 ('gerencia','reglas_metas','editar','todo'),
 ('gerencia','inventario_ajuste','ver','todo'),
 ('gerencia','tablero_operativo','ver','todo'),
 ('gerencia','tablero_comercial','ver','todo'),
 ('gerencia','tablero_marketing','ver','todo'),
 ('gerencia','tablero_gerencial','ver','todo'),
 ('gerencia','tablero_inventario','ver','todo'),
 ('gerencia','auditoria','ver','todo'),
 -- admin: técnico, SIN datos de negocio
 ('admin','usuarios_config','admin','todo'),
 ('admin','respaldo','editar','todo'),
 ('admin','auditoria','ver','todo'),
 -- clientes (taller y particular): solo consultan el catálogo
 ('cliente_taller','catalogo','ver','todo'),
 ('cliente_particular','catalogo','ver','todo');

-- Vista para el RLS de Power BI: por email, qué secciones de TABLERO ve y con qué alcance.
-- Power BI la relaciona con USERPRINCIPALNAME() = email.
CREATE VIEW v_acceso_tablero AS
SELECT u.email, u.rol, u.asesor_id, rp.seccion, rp.alcance, s.es_gerencial
FROM usuarios u
JOIN rol_permiso rp ON rp.rol = u.rol
JOIN secciones  s  ON s.seccion = rp.seccion
WHERE rp.seccion LIKE 'tablero_%' AND u.activo = 1;

-- Componente 2: solicitud con nombre, tipo, canal y Ley 1581 (consentimiento obligatorio)
CREATE TABLE solicitudes (
    solicitud_id   INTEGER PRIMARY KEY,
    fecha_hora     TEXT NOT NULL DEFAULT (datetime('now')),
    cliente_nombre TEXT NOT NULL,
    tipo_cliente   TEXT NOT NULL CHECK (tipo_cliente IN ('Taller','Particular')),
    canal          TEXT NOT NULL,
    codigo_campana TEXT,                  -- atribución ?c=WA-CMP01 (KPI 4)
    sku            TEXT NOT NULL REFERENCES productos(sku),
    cantidad       INTEGER NOT NULL CHECK (cantidad > 0),
    acepta_ley1581 INTEGER NOT NULL CHECK (acepta_ley1581 IN (0,1)),  -- debe ser 1 para continuar
    estado         TEXT NOT NULL DEFAULT 'abierta'
                     CHECK (estado IN ('abierta','cotizada','ganada','perdida')),
    motivo         TEXT,                  -- motivo al cerrar (componente 5)
    -- Portal comercial (POST /api/portal/solicitudes)
    usuario_id     INTEGER REFERENCES usuarios(usuario_id),  -- cliente con sesión, si la hay
    contacto       TEXT,                  -- celular o correo para responder (solo con Ley 1581)
    vehiculo       TEXT,                  -- marca, modelo y año que indicó el cliente
    pedido         TEXT                   -- agrupa las referencias de un mismo carrito (P-XXXXXX)
);

-- KPI 1 (tiempo) y KPI 2 (% automáticas)
CREATE TABLE respuestas (
    respuesta_id     INTEGER PRIMARY KEY,
    solicitud_id     INTEGER NOT NULL REFERENCES solicitudes(solicitud_id),
    tipo             TEXT NOT NULL CHECK (tipo IN ('automatica','asesor')),
    precio_calculado INTEGER CHECK (precio_calculado >= 0),
    vigencia_hasta   TEXT,
    enviada_en       TEXT NOT NULL DEFAULT (datetime('now')),
    segundos_respuesta INTEGER CHECK (segundos_respuesta >= 0),
    correo_estado    TEXT CHECK (correo_estado IN ('enviado','no_configurado','error','sin_correo'))
);

-- KPI 5 (recuperadas) y KPI 9 (A/B del recordatorio)
CREATE TABLE recordatorios (
    recordatorio_id INTEGER PRIMARY KEY,
    solicitud_id    INTEGER NOT NULL REFERENCES solicitudes(solicitud_id),
    variante        TEXT NOT NULL CHECK (variante IN ('A','B')),  -- A/B: una sola variable, público comparable
    enviado_en      TEXT NOT NULL DEFAULT (datetime('now')),
    resultado       TEXT CHECK (resultado IN ('recuperada','sin_respuesta','rechazada'))
);

-- KPI 6 (venta cruzada)
CREATE TABLE ventas_cruzadas (
    id            INTEGER PRIMARY KEY,
    solicitud_id  INTEGER NOT NULL REFERENCES solicitudes(solicitud_id),
    sku_adicional TEXT NOT NULL REFERENCES productos(sku),
    aceptada      INTEGER NOT NULL CHECK (aceptada IN (0,1))
);

-- Frente E-Commerce: reglas por segmento/precio/oferta con margen mínimo
CREATE TABLE reglas (
    regla_id        INTEGER PRIMARY KEY,
    tipo            TEXT NOT NULL CHECK (tipo IN ('segmento','precio','oferta')),
    segmento        TEXT CHECK (segmento IN ('Taller','Particular')),
    descripcion     TEXT NOT NULL,
    valor           REAL,                 -- % descuento o precio
    margen_minimo   REAL CHECK (margen_minimo >= 0),
    vigencia_inicio TEXT,
    vigencia_fin    TEXT,
    activa          INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0,1))
);

-- Chat del portal comercial (control 8): Gemini propone, el asesor aprueba en la bandeja.
-- El cliente solo ve respuesta_final. El borrador nunca sale del portal administrativo.
CREATE TABLE consultas_chat (
    consulta_id          INTEGER PRIMARY KEY,
    conversacion         TEXT NOT NULL,           -- token secreto que generó el servidor: agrupa y autoriza
    usuario_id           INTEGER REFERENCES usuarios(usuario_id),  -- cliente con sesión, si la hay
    nombre               TEXT,
    acepta_ley1581       INTEGER NOT NULL CHECK (acepta_ley1581 = 1),
    pregunta             TEXT NOT NULL,
    creada_en            TEXT NOT NULL DEFAULT (datetime('now')),
    -- Propuesta de Gemini. borrador NULL = sin sugerencia (el asesor redacta)
    borrador             TEXT,
    fuentes              TEXT,                    -- JSON con los id citados, p. ej. ["KB-14"]
    requiere_asesor      INTEGER CHECK (requiere_asesor IN (0,1)),
    motivo_ia            TEXT,
    version_prompt       TEXT,
    borrador_generado_en TEXT,                    -- NULL = Gemini aún no termina
    -- Revisión del asesor
    estado               TEXT NOT NULL DEFAULT 'pendiente'
                           CHECK (estado IN ('pendiente','aprobada','editada','rechazada')),
    respuesta_final      TEXT,
    revisada_por         INTEGER REFERENCES usuarios(usuario_id),
    revisada_en          TEXT,
    CHECK (estado = 'pendiente' OR (respuesta_final IS NOT NULL AND revisada_por IS NOT NULL))
);
CREATE INDEX idx_consultas_chat_conversacion ON consultas_chat(conversacion);

-- Control #6: usuario y hora de cada cambio (la API escribe aquí; demostrable al jurado)
CREATE TABLE auditoria (
    auditoria_id    INTEGER PRIMARY KEY,
    tabla           TEXT NOT NULL,
    registro_id     TEXT,
    accion          TEXT NOT NULL CHECK (accion IN ('INSERT','UPDATE','DELETE')),
    usuario_id      INTEGER REFERENCES usuarios(usuario_id),
    valor_anterior  TEXT,
    valor_nuevo     TEXT,
    fecha_hora      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- CAPA 3 · REPORTE (metas, línea base y vistas para el endpoint de solo lectura)
-- ============================================================================

-- Congela la línea base calculada del histórico (jul–sep 2026)
CREATE TABLE linea_base (
    indicador   TEXT PRIMARY KEY,
    valor       REAL NOT NULL,
    periodo     TEXT NOT NULL DEFAULT '2026-07/2026-09',
    descripcion TEXT
);

-- Metas por indicador (algunas las define cada frente: "la mesa", Marketing, E-Commerce)
CREATE TABLE metas (
    indicador    TEXT PRIMARY KEY,
    meta         REAL NOT NULL,
    definido_por TEXT,
    fecha        TEXT NOT NULL DEFAULT (date('now'))
);

-- --- SIEMBRA: línea base (HECHOS calculados de los CSV, jul–sep 2026) ---
-- Estos valores son fijos; salen del expediente, no se inventan.
INSERT INTO linea_base (indicador, valor, descripcion) VALUES
  ('tiempo_respuesta_mediana_h',   4.0,  'Mediana de horas_respuesta sobre 96 cotizaciones'),
  ('tasa_cierre_pct',              45.8, '44 ganadas / 96 cotizaciones'),
  ('conversion_taller_pct',        48.1, '26 / 54'),
  ('conversion_particular_pct',    42.9, '18 / 42'),
  ('cotizaciones_con_origen_pct',  39.2, '80 / 204 interacciones con campana_id'),
  ('roas_cmp01',                   0.09, 'Pauta Instagram frenos: 59.000 / 650.000'),
  ('roas_cmp02',                   1.81, 'Pauta baterias: 1.539.000 / 850.000'),
  ('margen_bruto_pct',             32.4, 'Ingresos 27.515.000 - COGS 18.607.000'),
  ('respuestas_automaticas_pct',   0.0,  'Hoy no hay automatizacion'),
  ('recuperadas_tras_recordatorio',0.0,  'Sin registro'),
  ('venta_cruzada_pct',            0.0,  'Sin registro'),
  ('ab_recordatorio',              0.0,  'Sin historial');

-- --- SIEMBRA: metas (DECISIÓN DEL EQUIPO — valores SUGERIDOS, AJUSTAR EN LA MESA) ---
-- La guía fija la dirección (cierre "igual o mayor", tiempo "menor"); el número lo decide la mesa.
INSERT INTO metas (indicador, meta, definido_por) VALUES
  ('tiempo_respuesta_mediana_h',   1.0,  'mesa — AJUSTAR'),   -- < 4 h (MVP responde en segundos)
  ('tasa_cierre_pct',              52.0, 'mesa — AJUSTAR'),   -- guía: >= 45,8
  ('respuestas_automaticas_pct',   50.0, 'mesa — AJUSTAR'),
  ('cotizaciones_con_origen_pct',  100.0,'guía'),             -- meta fija: 100%
  ('conversion_taller_pct',        55.0, 'mesa — AJUSTAR'),
  ('conversion_particular_pct',    50.0, 'mesa — AJUSTAR');

-- --- Vistas de indicadores con base histórica (ejemplos; el resto sigue el patrón) ---

-- KPI 3 · Tasa de cierre (base 45,8% = 44/96)
CREATE VIEW v_tasa_cierre AS
SELECT
    ROUND(100.0 * SUM(CASE WHEN estado='Ganada' THEN 1 ELSE 0 END) / COUNT(*), 1) AS valor_actual,
    (SELECT valor FROM linea_base WHERE indicador='tasa_cierre_pct') AS linea_base,
    (SELECT meta  FROM metas      WHERE indicador='tasa_cierre_pct') AS meta
FROM cotizaciones;

-- KPI 7 · Conversión por segmento
CREATE VIEW v_conversion_segmento AS
SELECT c.segmento,
       ROUND(100.0 * SUM(CASE WHEN q.estado='Ganada' THEN 1 ELSE 0 END) / COUNT(*), 1) AS conversion
FROM cotizaciones q
JOIN clientes c ON c.cliente_id = q.cliente_id
GROUP BY c.segmento;

-- KPI 8 · ROAS por campaña (solo con inversión > 0; evita división por cero)
CREATE VIEW v_roas_campana AS
SELECT campana_id, nombre, inversion_cop, valor_ventas_con_origen_cop,
       ROUND(1.0 * valor_ventas_con_origen_cop / inversion_cop, 2) AS roas
FROM campanas
WHERE inversion_cop > 0;

-- NOTA KPI 1 (mediana): SQLite NO tiene MEDIAN. Se expone horas_respuesta cruda
-- y la mediana se calcula en Power BI (DAX MEDIAN), como pide la guía.
-- Histórico (cotizaciones.csv) + MVP: horas entre la solicitud y su primera respuesta
-- (automática o del asesor). Así la mediana cambia en cuanto el MVP responde.
CREATE VIEW v_tiempo_respuesta AS
SELECT cotizacion_id, fecha, horas_respuesta FROM cotizaciones
WHERE horas_respuesta IS NOT NULL
UNION ALL
SELECT 'S-' || s.solicitud_id, substr(s.fecha_hora, 1, 10),
       ROUND(MAX(julianday(r.enviada_en) - julianday(s.fecha_hora), 0) * 24, 4)
FROM solicitudes s
JOIN respuestas r ON r.respuesta_id = (SELECT MIN(respuesta_id) FROM respuestas WHERE solicitud_id = s.solicitud_id);

-- Atribución de punta a punta (Marketing): la cotización (respuestas) y la venta (solicitud
-- ganada) heredan el código ?c= de su solicitud. Sin código: «sin canal», no se reparte a ojo.
CREATE VIEW v_embudo_campana AS
SELECT COALESCE(s.codigo_campana, 'sin canal') AS codigo_campana,
       COUNT(*) AS solicitudes,
       SUM(EXISTS (SELECT 1 FROM respuestas r WHERE r.solicitud_id = s.solicitud_id)) AS cotizadas,
       SUM(s.estado = 'ganada') AS ventas,
       SUM(s.estado = 'perdida') AS perdidas,
       COALESCE(SUM(CASE WHEN s.estado = 'ganada' THEN (
           SELECT r.precio_calculado FROM respuestas r WHERE r.solicitud_id = s.solicitud_id
           ORDER BY r.respuesta_id DESC LIMIT 1) END), 0) AS ingresos_cop
FROM solicitudes s
GROUP BY COALESCE(s.codigo_campana, 'sin canal');

-- KPI 2 · Respuestas automáticas % (0 hasta que el MVP registre respuestas)
CREATE VIEW v_respuestas_automaticas AS
SELECT
    CASE WHEN COUNT(*)=0 THEN 0
         ELSE ROUND(100.0*SUM(CASE WHEN tipo='automatica' THEN 1 ELSE 0 END)/COUNT(*),1) END AS valor_actual,
    (SELECT valor FROM linea_base WHERE indicador='respuestas_automaticas_pct') AS linea_base,
    (SELECT meta  FROM metas      WHERE indicador='respuestas_automaticas_pct') AS meta
FROM respuestas;

-- KPI 4 · Cotizaciones con origen % (histórico calculado desde interacciones)
CREATE VIEW v_cotizaciones_origen AS
SELECT
    ROUND(100.0*SUM(CASE WHEN campana_id IS NOT NULL THEN 1 ELSE 0 END)/COUNT(*),1) AS valor_actual,
    (SELECT valor FROM linea_base WHERE indicador='cotizaciones_con_origen_pct') AS linea_base,
    (SELECT meta  FROM metas      WHERE indicador='cotizaciones_con_origen_pct') AS meta
FROM interacciones;

-- KPI 5 · Recuperadas tras recordatorio % (0 hasta que el MVP registre)
CREATE VIEW v_recuperadas AS
SELECT
    CASE WHEN COUNT(*)=0 THEN 0
         ELSE ROUND(100.0*SUM(CASE WHEN resultado='recuperada' THEN 1 ELSE 0 END)/COUNT(*),1) END AS valor_actual,
    (SELECT valor FROM linea_base WHERE indicador='recuperadas_tras_recordatorio') AS linea_base
FROM recordatorios;

-- KPI 6 · Venta cruzada % (0 hasta que el MVP registre)
CREATE VIEW v_venta_cruzada AS
SELECT
    CASE WHEN COUNT(*)=0 THEN 0
         ELSE ROUND(100.0*SUM(aceptada)/COUNT(*),1) END AS valor_actual,
    (SELECT valor FROM linea_base WHERE indicador='venta_cruzada_pct') AS linea_base
FROM ventas_cruzadas;

-- KPI 9 · Conversión A/B del recordatorio, por variante (vacío hasta que el MVP registre)
CREATE VIEW v_ab_recordatorio AS
SELECT variante,
    CASE WHEN COUNT(*)=0 THEN 0
         ELSE ROUND(100.0*SUM(CASE WHEN resultado='recuperada' THEN 1 ELSE 0 END)/COUNT(*),1) END AS conversion
FROM recordatorios GROUP BY variante;

-- Tarjeta consolidada para /reporte/kpis: línea base + meta por indicador.
-- (El valor actual vivo lo entrega cada vista específica; aquí va la referencia.)
CREATE VIEW v_kpis AS
SELECT lb.indicador, lb.valor AS linea_base, m.meta, lb.descripcion
FROM linea_base lb LEFT JOIN metas m ON m.indicador = lb.indicador;

-- Chat con IA: qué tanto aprueban los asesores las propuestas de Gemini y cuánto tardan.
-- pct_aprobadas_sin_cambios cuenta solo las revisadas que tenían borrador.
CREATE VIEW v_chat_revision AS
SELECT COUNT(*)                                   AS consultas,
       SUM(estado = 'pendiente')                  AS pendientes,
       SUM(estado = 'aprobada')                   AS aprobadas_sin_cambios,
       SUM(estado = 'editada')                    AS editadas,
       SUM(estado = 'rechazada')                  AS rechazadas,
       SUM(estado <> 'pendiente' AND borrador IS NULL) AS respondidas_sin_borrador,
       ROUND(100.0 * SUM(estado = 'aprobada')
             / NULLIF(SUM(estado <> 'pendiente' AND borrador IS NOT NULL), 0), 1) AS pct_aprobadas_sin_cambios,
       ROUND(AVG((julianday(revisada_en) - julianday(creada_en)) * 1440), 1)     AS minutos_promedio_respuesta
FROM consultas_chat;

-- ============================================================================
-- REGLAS DE NEGOCIO QUE UN CHECK NO ALCANZA -> TRIGGERS
-- (CHECK no puede comparar contra otra tabla, p. ej. precio vs costo)
-- ============================================================================

-- Margen mínimo: ninguna venta por debajo del costo promedio del SKU
CREATE TRIGGER trg_venta_margen_minimo
BEFORE INSERT ON ventas
FOR EACH ROW
WHEN (NEW.valor_cop * 1.0 / NEW.cantidad) <
     (SELECT costo_promedio_cop FROM inventario WHERE sku = NEW.sku)
BEGIN
    SELECT RAISE(ABORT, 'Precio unitario por debajo del costo (margen negativo)');
END;

-- Componente 5: cierre con motivo, que descuenta existencias. En la base, para que valga
-- venga el cambio de donde venga (portal administrativo, API o consulta directa).
CREATE TRIGGER trg_solicitud_perdida_motivo
BEFORE UPDATE OF estado ON solicitudes
FOR EACH ROW
WHEN NEW.estado = 'perdida' AND TRIM(COALESCE(NEW.motivo, '')) = ''
BEGIN
    SELECT RAISE(ABORT, 'El motivo es obligatorio al cerrar una solicitud como perdida');
END;

CREATE TRIGGER trg_solicitud_ganada_stock
BEFORE UPDATE OF estado ON solicitudes
FOR EACH ROW
WHEN NEW.estado = 'ganada' AND OLD.estado <> 'ganada'
     AND COALESCE((SELECT stock_fisico FROM inventario WHERE sku = NEW.sku), 0) < NEW.cantidad
BEGIN
    SELECT RAISE(ABORT, 'No hay existencias suficientes en el conteo físico para cerrar la venta');
END;

CREATE TRIGGER trg_solicitud_ganada_descuenta
AFTER UPDATE OF estado ON solicitudes
FOR EACH ROW
WHEN NEW.estado = 'ganada' AND OLD.estado <> 'ganada'
BEGIN
    UPDATE inventario SET stock_fisico = stock_fisico - NEW.cantidad WHERE sku = NEW.sku;
END;

-- Si una venta se reabre (deja de estar ganada), las unidades vuelven al conteo.
CREATE TRIGGER trg_solicitud_reabierta_devuelve
AFTER UPDATE OF estado ON solicitudes
FOR EACH ROW
WHEN OLD.estado = 'ganada' AND NEW.estado <> 'ganada'
BEGIN
    UPDATE inventario SET stock_fisico = stock_fisico + NEW.cantidad WHERE sku = NEW.sku;
END;

-- (Opcional) Auditoría automática de cambios de precio en productos.
-- El rol lo valida la API; el trigger solo deja rastro de quién/cuándo cambió.
-- CREATE TRIGGER trg_auditar_precio AFTER UPDATE OF precio_cop ON productos ...

-- ============================================================================
-- PRUEBAS DE INTEGRIDAD (para el jurado: "¿qué restricción rechaza un dato
-- inválido aunque no pase por la interfaz?"). Se corren con sqlite3/DB Browser,
-- NO por la web ni por Power BI. Deben FALLAR:
--   INSERT INTO cotizaciones(...) VALUES ('Q999','2026-12-01','C001','ZX-999',1,'WhatsApp',2,'Ganada',NULL);
--     -> FOREIGN KEY constraint failed   (sku inexistente)
--   INSERT INTO cotizaciones(...) cantidad = 0        -> CHECK constraint failed
--   INSERT INTO cotizaciones(...) estado = 'Pendiente'-> CHECK constraint failed
--   INSERT INTO solicitudes(...) acepta_ley1581 = 0 y continuar -> la API lo bloquea
-- ============================================================================

-- ============================================================================
-- CONTRATO PARA LA API (lo que el backend DEBE respetar; la base no lo hace sola)
--   1. Roles: la API lee rol_permiso (nivel + alcance) para cada acción. SOLO
--      'gerencia' cambia precios y ve la cartera RFM; 'admin' gestiona usuarios.
--      SQLite NO lo impone: es responsabilidad del backend.
--   2. Ley 1581: no continuar una solicitud si acepta_ley1581 = 0.
--   3. Toda escritura (INSERT/UPDATE/DELETE) debe dejar fila en 'auditoria'
--      con usuario_id y fecha_hora (control #6).
--   4. Contraseñas: solo password_hash; nunca texto plano (control #1).
--   5. Claves de Gemini y correo: en variables de entorno, NUNCA en la base ni
--      en el navegador (controles #4 y #8).
--   6. Consultas SIEMPRE parametrizadas (control #3) — nada de concatenar SQL.
--   7. Respuesta automática: si hay stock, la API calcula precio+vigencia, marca
--      respuestas.tipo='automatica' y registra segundos_respuesta (KPI 1 y 2).
--   8. Sin stock -> va a bandeja; Gemini sugiere, el asesor confirma (no fija precio).
--   9. Endpoint /reporte/kpis: SOLO LECTURA (GET), sirve las vistas v_*, HTTPS.
-- ============================================================================
