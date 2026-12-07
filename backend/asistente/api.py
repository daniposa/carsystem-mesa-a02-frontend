"""POST /api/asistente/borrador: Gemini sugiere, el asesor confirma (control 8).

Solo para roles con permiso de edición en la bandeja (asesor y líder comercial).
El borrador vuelve al asesor; nunca se envía al cliente desde aquí.

El asistente se crea en la primera llamada, no al arrancar la API: si falta
GEMINI_API_KEY o la librería google-genai, la API sigue funcionando y solo este
endpoint responde 503.
"""

import logging
import threading
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from permissions import require_section
from users import User

router = APIRouter(prefix="/api/asistente", tags=["asistente"])
log = logging.getLogger(__name__)

_asistente = None
_candado = threading.Lock()


def obtener_asistente():
    """Crea el asistente una sola vez (lee la base de Contenidos y la clave de .env)."""
    global _asistente
    with _candado:
        if _asistente is None:
            try:
                from asistente.asistente_pqr import AsistentePQR

                _asistente = AsistentePQR()
            except Exception as e:  # falta la clave o la librería: no se tumba la API
                log.warning("Asistente no disponible: %s", type(e).__name__)
                raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "El asistente no está configurado") from None
        return _asistente


class PreguntaIn(BaseModel):
    # Más de 1000 caracteres pasa al asesor sin llamar a Gemini; este tope solo evita abusos.
    pregunta: str = Field(min_length=1, max_length=4000)


class BorradorOut(BaseModel):
    respuesta: str
    fuentes: list[str]
    requiere_asesor: bool
    en_contexto: bool
    urgencia: str  # "alta", "media" o "baja": orden de atención en la bandeja
    motivo: str | None
    version_prompt: str


@router.post("/borrador", response_model=BorradorOut, summary="Borrador de respuesta a una PQR (lo confirma el asesor)")
def borrador(
    datos: PreguntaIn,
    user: Annotated[User, Depends(require_section("bandeja", write=True))],
    asistente=Depends(obtener_asistente),
):
    # def (no async): la llamada a Gemini bloquea y FastAPI la corre en otro hilo.
    try:
        return asistente.responder(datos.pregunta)
    except ValueError:  # pregunta solo con espacios
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "La pregunta está vacía") from None
