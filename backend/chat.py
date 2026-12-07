"""Web chat of the commercial portal with advisor approval (control 8).

Flow:
1. The customer sends a question (POST /api/chat/consultas). It is saved as
   'pendiente' and Gemini writes a draft in the background.
2. Advisors see the question and the draft in the bandeja (GET /api/consultas_chat,
   read-only through crud.py) and approve, edit or replace it
   (POST /api/chat/consultas/{id}/revision).
3. The customer's chat polls GET /api/chat/conversaciones/{token} and only ever
   receives the reply an advisor approved, never the draft.

The conversation token is created by the server and is the only key to a
conversation, so customers need no account. Logged-in customers are linked
through their usuario_id.
"""

import json
import logging
import os
import secrets
import threading
import time
from collections import deque
from contextlib import closing
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, Field

import config  # noqa: F401  (loads backend/.env)
from crud import _audit
from db import get_connection
from permissions import require_section
from security import decode_access_token
from users import User, get_user_by_id

router = APIRouter(prefix="/api/chat", tags=["chat"])
log = logging.getLogger(__name__)

# The customer's session is optional: without it the chat still works.
_token_opcional = OAuth2PasswordBearer(tokenUrl="/auth/login", auto_error=False)

# Abuse limits. Questions per IP per minute: past the limit the API answers 429.
# Gemini calls per day for the whole site: past the limit questions are still
# saved, only without a draft (the advisor writes the reply).
LIMITE_POR_MINUTO = int(os.environ.get("CHAT_LIMITE_MINUTO", "5"))
LIMITE_IA_DIARIO = int(os.environ.get("CHAT_LIMITE_IA_DIARIO", "300"))


class _LimitePorIp:
    """Sliding one-minute window per IP, in memory (resets when the API restarts)."""

    def __init__(self, maximo: int, ventana_s: float = 60):
        self.maximo, self.ventana_s = maximo, ventana_s
        self._golpes: dict[str, deque] = {}
        self._candado = threading.Lock()

    def permitir(self, ip: str) -> bool:
        ahora = time.monotonic()
        with self._candado:
            if len(self._golpes) > 10_000:  # forget idle IPs so memory stays bounded
                self._golpes = {k: v for k, v in self._golpes.items() if v and ahora - v[-1] < self.ventana_s}
            golpes = self._golpes.setdefault(ip, deque())
            while golpes and ahora - golpes[0] >= self.ventana_s:
                golpes.popleft()
            if len(golpes) >= self.maximo:
                return False
            golpes.append(ahora)
            return True


class _CupoDiario:
    def __init__(self, maximo: int):
        self.maximo, self._dia, self._usados = maximo, date.today(), 0
        self._candado = threading.Lock()

    def tomar(self) -> bool:
        with self._candado:
            if date.today() != self._dia:
                self._dia, self._usados = date.today(), 0
            if self._usados >= self.maximo:
                return False
            self._usados += 1
            return True


_limite_ip = _LimitePorIp(LIMITE_POR_MINUTO)
_cupo_ia = _CupoDiario(LIMITE_IA_DIARIO)


def _usuario_opcional(token: Annotated[str | None, Depends(_token_opcional)]) -> User | None:
    """The logged-in user, or None. An expired token counts as anonymous."""
    usuario_id = decode_access_token(token) if token else None
    user = get_user_by_id(usuario_id) if usuario_id else None
    return user if user and user.activo else None


# --- Customer side ------------------------------------------------------------------


class ConsultaIn(BaseModel):
    pregunta: str = Field(min_length=1, max_length=1000)
    acepta_ley1581: bool
    # Omit on the first question; then send the token the API returned.
    conversacion: str | None = Field(default=None, max_length=64)
    nombre: str | None = Field(default=None, max_length=120)


class ConsultaCreada(BaseModel):
    consulta_id: int
    conversacion: str
    estado: Literal["pendiente"] = "pendiente"


class MensajeCliente(BaseModel):
    consulta_id: int
    pregunta: str
    creada_en: str
    estado: Literal["pendiente", "respondida"]
    respuesta: str | None  # only once an advisor approved it
    asesor: str | None
    respondida_en: str | None


@router.post(
    "/consultas",
    response_model=ConsultaCreada,
    status_code=status.HTTP_201_CREATED,
    summary="El cliente envía una pregunta (la respuesta la aprueba un asesor)",
)
def crear_consulta(
    datos: ConsultaIn,
    request: Request,
    tareas: BackgroundTasks,
    user: Annotated[User | None, Depends(_usuario_opcional)],
):
    pregunta = datos.pregunta.strip()
    if not pregunta:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "La pregunta está vacía")
    if not datos.acepta_ley1581:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Debe autorizar el tratamiento de datos (Ley 1581)")
    ip = request.client.host if request.client else "desconocida"
    if not _limite_ip.permitir(ip):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Demasiadas preguntas seguidas. Intente en un minuto.")

    with closing(get_connection()) as conn, conn:
        if datos.conversacion:
            # Only tokens issued by this server: a client-chosen token could be guessable.
            existe = conn.execute(
                "SELECT 1 FROM consultas_chat WHERE conversacion = ? LIMIT 1", (datos.conversacion,)
            ).fetchone()
            if not existe:
                raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversación no encontrada. Inicie una nueva.")
            conversacion = datos.conversacion
        else:
            conversacion = secrets.token_urlsafe(16)
        nombre = (datos.nombre or "").strip() or (user.nombre if user else None)
        cur = conn.execute(
            "INSERT INTO consultas_chat (conversacion, usuario_id, nombre, acepta_ley1581, pregunta) VALUES (?, ?, ?, 1, ?)",
            (conversacion, int(user.usuario_id) if user else None, nombre, pregunta),
        )
        consulta_id = cur.lastrowid

    # Runs after the response is sent: the customer does not wait for Gemini.
    tareas.add_task(_generar_borrador, consulta_id, pregunta)
    return ConsultaCreada(consulta_id=consulta_id, conversacion=conversacion)


@router.get(
    "/conversaciones/{conversacion}",
    response_model=list[MensajeCliente],
    summary="Preguntas de una conversación y las respuestas ya aprobadas",
)
def ver_conversacion(conversacion: str):
    # An unknown token returns an empty list, the same as a new conversation.
    with closing(get_connection()) as conn:
        filas = conn.execute(
            """
            SELECT c.consulta_id, c.pregunta, c.creada_en, c.estado, c.respuesta_final,
                   c.revisada_en, u.nombre AS asesor
            FROM consultas_chat c LEFT JOIN usuarios u ON u.usuario_id = c.revisada_por
            WHERE c.conversacion = ?
            ORDER BY c.consulta_id
            """,
            (conversacion,),
        ).fetchall()
    return [
        MensajeCliente(
            consulta_id=f["consulta_id"],
            pregunta=f["pregunta"],
            creada_en=f["creada_en"],
            estado="pendiente" if f["estado"] == "pendiente" else "respondida",
            respuesta=None if f["estado"] == "pendiente" else f["respuesta_final"],
            asesor=None if f["estado"] == "pendiente" else f["asesor"],
            respondida_en=f["revisada_en"],
        )
        for f in filas
    ]


def _generar_borrador(consulta_id: int, pregunta: str) -> None:
    """Asks Gemini for a draft and stores it. Never raises: without a draft the advisor writes the reply."""
    borrador = fuentes = requiere = version = None
    try:
        if not _cupo_ia.tomar():
            motivo = "límite diario de Gemini alcanzado"
        else:
            from asistente.api import obtener_asistente
            from asistente.asistente_pqr import MSG_ESCALAR

            r = obtener_asistente().responder(pregunta)
            # The generic "an advisor will review your case" is not a useful draft.
            borrador = None if r["respuesta"] == MSG_ESCALAR else r["respuesta"]
            fuentes, requiere = json.dumps(r["fuentes"]), int(r["requiere_asesor"])
            motivo, version = r["motivo"], r["version_prompt"]
    except HTTPException:  # obtener_asistente: missing GEMINI_API_KEY or google-genai
        motivo = "asistente no configurado"
    except Exception as e:
        log.warning("Borrador de la consulta %s falló: %s", consulta_id, type(e).__name__)
        motivo = f"error del asistente: {type(e).__name__}"
    try:
        with closing(get_connection()) as conn, conn:
            conn.execute(
                """
                UPDATE consultas_chat
                SET borrador = ?, fuentes = ?, requiere_asesor = ?, motivo_ia = ?, version_prompt = ?,
                    borrador_generado_en = datetime('now')
                WHERE consulta_id = ?
                """,
                (borrador, fuentes, requiere, motivo, version, consulta_id),
            )
    except Exception as e:
        log.warning("No se pudo guardar el borrador de la consulta %s: %s", consulta_id, type(e).__name__)


# --- Advisor side -------------------------------------------------------------------


class RevisionIn(BaseModel):
    # aprobar: send the draft as is, or with the advisor's changes in `respuesta`.
    # rechazar: discard the draft; `respuesta` is the advisor's own reply.
    accion: Literal["aprobar", "rechazar"]
    respuesta: str | None = Field(default=None, max_length=2000)


class RevisionOut(BaseModel):
    consulta_id: int
    estado: Literal["aprobada", "editada", "rechazada"]
    respuesta_final: str
    revisada_por: int
    revisada_en: str


@router.post(
    "/consultas/{consulta_id}/revision",
    response_model=RevisionOut,
    summary="El asesor aprueba, edita o reemplaza la respuesta propuesta",
)
def revisar_consulta(
    consulta_id: int,
    datos: RevisionIn,
    user: Annotated[User, Depends(require_section("bandeja", write=True))],
):
    texto = (datos.respuesta or "").strip()
    with closing(get_connection()) as conn, conn:
        antes = conn.execute("SELECT * FROM consultas_chat WHERE consulta_id = ?", (consulta_id,)).fetchone()
        if antes is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Consulta no encontrada")
        if antes["estado"] != "pendiente":
            raise HTTPException(status.HTTP_409_CONFLICT, "Esta consulta ya fue respondida")

        borrador = (antes["borrador"] or "").strip()
        if datos.accion == "aprobar":
            if not borrador:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "No hay borrador para aprobar: use rechazar y escriba la respuesta")
            final = texto or borrador
            estado = "aprobada" if final == borrador else "editada"
        else:
            if not texto:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Escriba la respuesta para el cliente")
            final, estado = texto, "rechazada"

        # The estado condition keeps two advisors from answering the same question.
        cur = conn.execute(
            """
            UPDATE consultas_chat
            SET estado = ?, respuesta_final = ?, revisada_por = ?, revisada_en = datetime('now')
            WHERE consulta_id = ? AND estado = 'pendiente'
            """,
            (estado, final, int(user.usuario_id), consulta_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status.HTTP_409_CONFLICT, "Esta consulta ya fue respondida")
        despues = conn.execute("SELECT * FROM consultas_chat WHERE consulta_id = ?", (consulta_id,)).fetchone()
        _audit(conn, "consultas_chat", [consulta_id], "UPDATE", user, dict(antes), dict(despues))

    return RevisionOut(
        consulta_id=consulta_id,
        estado=estado,
        respuesta_final=final,
        revisada_por=int(user.usuario_id),
        revisada_en=despues["revisada_en"],
    )
