"""Role checks driven by the rol_permiso table (the schema's source of truth)."""

from contextlib import closing

from fastapi import HTTPException, status

from auth import CurrentUser
from db import get_connection
from users import User

READ_LEVELS = {"ver", "editar", "admin"}
WRITE_LEVELS = {"editar", "admin"}

# Which rol_permiso section protects each table: (section to read, section to write).
# A write section of None makes the table read-only through the API.
TABLE_SECTIONS: dict[str, tuple[str, str | None]] = {
    # Sales inbox and historical sales data: asesor/lider edit, gerencia only reads.
    "clientes": ("bandeja", "bandeja"),
    "cotizaciones": ("bandeja", "bandeja"),
    "ventas": ("bandeja", "bandeja"),
    "interacciones": ("bandeja", "bandeja"),
    "pqr": ("bandeja", "bandeja"),
    # Knowledge base for the PQR assistant: loaded from CSV, read-only through the API.
    "base_conocimiento": ("bandeja", None),
    "solicitudes": ("bandeja", "bandeja"),
    "respuestas": ("bandeja", "bandeja"),
    # Web chat: advisors read it here; approvals go only through /api/chat (chat.py).
    "consultas_chat": ("bandeja", None),
    "recordatorios": ("bandeja", "bandeja"),
    "ventas_cruzadas": ("bandeja", "bandeja"),
    # Everyone with catalog access reads products; only gerencia changes prices.
    "productos": ("catalogo", "precios"),
    # RFM portfolio (E-Commerce): only gerencia sees it (guide, section 4). Loaded from CSV.
    "rfm_clientes": ("tablero_gerencial", None),
    # Vehicle compatibility shown in the portal's finder: same access as productos.
    "compatibilidad": ("catalogo", "precios"),
    # Contains costs, so only bodega (edits) and gerencia (reads).
    "inventario": ("inventario_ajuste", "inventario_ajuste"),
    # Historical marketing data: read-only.
    "campanas": ("tablero_marketing", None),
    "campanas_enlaces": ("tablero_marketing", None),
    "publicaciones": ("tablero_marketing", None),
    # Rules and targets: lider reads, gerencia edits. The baseline is frozen.
    "reglas": ("reglas_metas", "reglas_metas"),
    "metas": ("reglas_metas", "reglas_metas"),
    "linea_base": ("reglas_metas", None),
    # Platform administration: admin only.
    "usuarios": ("usuarios_config", "usuarios_config"),
    "roles": ("usuarios_config", "usuarios_config"),
    "secciones": ("usuarios_config", "usuarios_config"),
    "rol_permiso": ("usuarios_config", "usuarios_config"),
    # Written automatically on every change; never edited through the API.
    "auditoria": ("auditoria", None),
}

# Views are always read-only.
VIEW_SECTIONS: dict[str, str] = {
    "v_tiempo_respuesta": "tablero_operativo",
    "v_respuestas_automaticas": "tablero_operativo",
    "v_tasa_cierre": "tablero_comercial",
    "v_conversion_segmento": "tablero_comercial",
    "v_recuperadas": "tablero_comercial",
    "v_venta_cruzada": "tablero_comercial",
    "v_ab_recordatorio": "tablero_comercial",
    "v_kpis": "tablero_comercial",
    "v_chat_revision": "tablero_comercial",
    "v_cotizaciones_origen": "tablero_marketing",
    "v_roas_campana": "tablero_marketing",
    "v_embudo_campana": "tablero_marketing",
    "v_acceso_tablero": "usuarios_config",
}


def role_level(rol: str, seccion: str) -> str | None:
    with closing(get_connection()) as conn:
        row = conn.execute(
            "SELECT nivel FROM rol_permiso WHERE rol = ? AND seccion = ?", (rol, seccion)
        ).fetchone()
    return row["nivel"] if row else None


def require_section(seccion: str, write: bool = False):
    """Dependency: the user's role needs read (or write) access to `seccion`."""
    allowed = WRITE_LEVELS if write else READ_LEVELS

    def checker(user: CurrentUser) -> User:
        if role_level(user.rol, seccion) not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed for your role")
        return user

    return checker
