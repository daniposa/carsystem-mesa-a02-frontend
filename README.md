# Carsystem 360 · Mesa A-02

MVP del reto Bootcamp 2 Carsystem 360 (nivel alto): portal de clientes, administrador y API sobre una base SQLite cargada con los CSV del expediente.

| Qué | Enlace |
|---|---|
| Portal de clientes | https://18-214-36-199.sslip.io/ |
| Portal administrador | https://18-214-36-199.sslip.io/carsystem-admin.html |
| Documentación de la API | https://18-214-36-199.sslip.io/docs |

## Levantar el MVP en un equipo

Requisito: Python 3 instalado con la opción «Add python.exe to PATH».

```bash
iniciar.bat      # Windows: doble clic o desde la consola
./iniciar.sh     # Linux y macOS
```

El script crea el entorno virtual, instala `backend/requirements.txt`, crea `backend/.env` con una `SECRET_KEY` nueva, crea la base y carga los CSV si no existe, y levanta la API en http://127.0.0.1:8000. Para entrar al administrador, cree la contraseña de cada usuario con `python set_password.py <correo>` desde `backend/`.

## Respaldo y restauración de la base

Desde `backend/`, con el Python del entorno virtual (`.venv/Scripts/python` en Windows, `.venv/bin/python` en Linux):

1. **Respaldar** (con la API en marcha o detenida): `python respaldo.py crear`. Deja la copia en `backend/data/respaldos/carsystem-AAAAMMDD-HHMMSS.db`.
2. **Ver los respaldos:** `python respaldo.py listar`.
3. **Restaurar:** detenga la API (Ctrl+C) y corra `python respaldo.py restaurar data/respaldos/<archivo>.db`. El script comprueba que el respaldo sea una base íntegra y guarda la base que había como `antes-de-restaurar-AAAAMMDD-HHMMSS.db`.
4. Vuelva a levantar la API con `iniciar.bat` o `iniciar.sh`.

Los respaldos no se suben al repositorio. En el servidor publicado, la copia también va al bucket S3 privado de respaldos ([despliegue](docs/despliegue.md)).

## Documentación

- [Instrucciones de ejecución, endpoints y pruebas](docs/instrucciones.md)
- [Controles de seguridad y auditoría](docs/controles-auditoria.md), con su verificación automática (`backend/tests/verificar_controles.py`)
- [Despliegue en la nube](docs/despliegue.md)
- [Informe de negocio](docs/negocio.md) · [E-Commerce](docs/ecommerce.md) · [Uso de IA](docs/nota_ia.md)
- [Aportes del equipo](docs/aportes.md) · [Integrantes](integrantes.txt)
