# Carsystem V1.4 — Diseños aprobados

## Versión publicada

La API sirve el frontend y está publicada con HTTPS:
- Portal de clientes: https://18-214-36-199.sslip.io/
- Portal administrador: https://18-214-36-199.sslip.io/carsystem-admin.html
- Documentación de la API: https://18-214-36-199.sslip.io/docs

Las secciones siguientes describen la versión de diseño v1.4, que funcionaba sin backend.

Entrega consolidada de diseño aprobado. Base HTML/CSS/JS de los dos diseños seleccionados. No se modificó la estética ni la lógica de negocio: se extrajeron CSS y JS a archivos independientes y se agregó una entrada index.html al portal comercial. Los dos portales usan la misma clave localStorage `carsystem-demo-v2`.

## Ejecutar en VS Code
1. Descomprimir el ZIP y abrir la carpeta carsystem-v1.4.
2. Detener cualquier Live Server anterior.
3. Abrir index.html con Live Server.
4. Abrir carsystem-admin.html#resumen en otra pestaña del mismo navegador y puerto.

## Prueba de integración manual
- En comercial, pulsar Pedir cotización, ingresar un nombre ficticio (Prueba integración), vehículo Mazda 2 2020, referencia FR-101, cantidad 1 y aceptar la simulación. Enviar.
- En administrativo, abrir #bandeja y buscar la solicitud. Revisar origen, estado y tiempo. Si no aparece, recargar la pestaña y comprobar que ambos portales tienen exactamente el mismo host y puerto.
- Continuar con cotización, reserva, cierre, despacho y entrega; comprobar inventario e indicadores.
- Reiniciar demo elimina los datos de prueba compartidos; usar solo cuando se quiera comenzar nuevamente.

### Chat con aprobación del asesor
- En comercial, abrir el asistente, elegir **Escribir una pregunta**, autorizar la Ley 1581 y preguntar, por ejemplo, "¿Puedo pagar con tarjeta?".
- En administrativo, ingresar como asesor, abrir #bandeja → **Chat web**, elegir la pregunta y aprobar, editar o descartar la sugerencia de Gemini. La bandeja se actualiza sola cada 20 s.
- En comercial, la respuesta aparece en el chat en menos de 10 s, firmada por el asesor. Si el asistente estaba cerrado, avisa con un mensaje emergente.
- La conversación queda en el navegador (`localStorage`, clave `carsystem-chat`): al volver, "Escribir una pregunta" muestra las preguntas anteriores.

## Acceso por roles
El catálogo (`#catalogo`), el inicio, el seguimiento y las preguntas frecuentes son abiertos: no piden cuenta.

Las vistas de cliente usan la sesión real del backend (`/auth/login`), según el rol del usuario:

- `cliente_taller` (ej.: cliente_taller@email.com): abre solo `#talleres`.
- `cliente_particular` (ej.: cliente_particular@email.com): abre solo `#particulares`.
- Un visitante que abre una vista de cliente ve el catálogo y el formulario de ingreso; al ingresar pasa a la vista de su rol.
- El personal interno (asesor, bodega, gerencia, admin...) que ingresa desde el portal pasa a `carsystem-admin.html`. Un cliente que abre el panel interno vuelve a su vista.

Las contraseñas se crean con `python set_password.py <correo>` (ver docs/instrucciones.md). La creación de cuentas en línea aún no existe: el botón "Crear cuenta" remite a un asesor.

## Alcance y seguridad
Solo datos ficticios. No hay backend, pagos reales ni permisos reales. WhatsApp está pendiente de número oficial. Las fuentes Google Fonts necesitan conexión. No publicar como aplicación comercial operativa. localStorage no comparte datos entre dispositivos, perfiles u orígenes diferentes. La lógica existente no garantiza consistencia ante escrituras simultáneas.

## Validación
`node --check src/admin.js` y `node --check src/comercial.js`: correctos. El entorno bloqueó el acceso de Chromium a localhost (ERR_BLOCKED_BY_ADMINISTRATOR), por lo que las pruebas de navegador quedan pendientes. No se migró a React/TypeScript todavía.

## Próximos pasos
Validar flujo completo; extraer lógica común; definir modelo relacional y API; conectar Supabase con RLS y autenticación por roles; migrar interfaces progresivamente sin alterar diseño aprobado. Confirmar catálogo, políticas comerciales y número oficial antes de producción.
