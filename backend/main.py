from contextlib import closing

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from asistente.api import router as asistente_router
from auth import router as auth_router
from catalog import router as catalog_router
from chat import router as chat_router
from portal import router as portal_router
from config import BACKEND_DIR, DB_PATH
from crud import build_router
from db import get_connection
from init_db import IMAGES_DIR, IMAGES_URL, create_database, sync_product_images, upgrade_database
from precios import router as precios_router

FRONTEND_DIR = BACKEND_DIR / "frontend"

# Create the database on first launch. An existing database is never rebuilt
# here (that would erase passwords); use `python init_db.py --force` for that.
if not DB_PATH.exists():
    create_database(DB_PATH)

with closing(get_connection()) as conn, conn:
    # Tables, views and columns added to schema.sql after this database was built.
    upgrade_database(conn)
    # Link product photos added to data/imagenes_productos since the database was built.
    sync_product_images(conn)

app = FastAPI(title="CarSystem API")
app.include_router(auth_router)
app.include_router(catalog_router)
app.include_router(asistente_router)
app.include_router(chat_router)
app.include_router(portal_router)
app.include_router(precios_router)
app.include_router(build_router())


@app.get("/", include_in_schema=False)
def home():
    """The commercial portal is the site's home page."""
    return FileResponse(FRONTEND_DIR / "carsystem-comercial.html")


# Product photos (inventario.imagen points here). Only this folder of data/ is public.
IMAGES_DIR.mkdir(exist_ok=True)
app.mount(IMAGES_URL, StaticFiles(directory=IMAGES_DIR), name="imagenes")

# The rest of the frontend (admin portal, CSS, JS). Mounted last so /api,
# /auth and /docs are matched first.
app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
