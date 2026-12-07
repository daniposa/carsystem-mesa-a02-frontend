"""Correo de la cotización automática (componente 3: «envía el correo en segundos»).

Sale por SMTP con las variables SMTP_* de backend/.env (una cuenta del equipo; en Gmail, con
contraseña de aplicación). Sin ellas, la cotización se registra igual y respuestas.correo_estado
queda en 'no_configurado'. Si el envío falla queda en 'error'. Nunca bloquea ni rompe la API:
portal.py lo llama en segundo plano, después de responder al cliente.
"""

import logging
import os
import re
import smtplib
import sqlite3
from contextlib import closing
from email.message import EmailMessage
from pathlib import Path

import config  # noqa: F401  (carga backend/.env)
import db

log = logging.getLogger(__name__)
_CORREO = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")


def es_correo(texto: str | None) -> bool:
    """El contacto del cliente es un correo (y no un celular). Sin saltos de línea: no se pueden inyectar cabeceras."""
    return bool(texto) and len(texto) <= 120 and bool(_CORREO.match(texto.strip()))


def smtp_configurado() -> tuple[str, int, str, str, str] | None:
    host, usuario, clave = (os.environ.get(k, "").strip() for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"))
    clave = clave.replace(" ", "")  # Google muestra la contraseña de aplicación en grupos: «abcd efgh ijkl mnop»
    if not (host and usuario and clave):
        return None
    return host, int(os.environ.get("SMTP_PORT", "587") or 587), usuario, clave, os.environ.get("SMTP_FROM", "").strip() or usuario


def _pesos(n: int) -> str:
    return "$" + f"{n:,}".replace(",", ".")


def texto_cotizacion(nombre: str, pedido: str, lineas: list[dict]) -> str:
    """lineas: dicts con producto, sku, cantidad, precio_total y vigencia_hasta (date)."""
    filas = "\n".join(
        f"- {l['producto']} ({l['sku']}) × {l['cantidad']}: {_pesos(l['precio_total'])}, vigente hasta el {l['vigencia_hasta']:%d/%m/%Y}"
        for l in lineas
    )
    return (
        f"Hola, {nombre}:\n\n"
        f"Esta es su cotización de Carsystem Conecta (pedido {pedido}).\n\n"
        f"{filas}\n\n"
        f"Total: {_pesos(sum(l['precio_total'] for l in lineas))}, sin domicilio.\n\n"
        "La cotización no aparta unidades: las existencias se descuentan cuando usted confirma la compra.\n"
        "Antes del despacho un asesor confirma la compatibilidad con su vehículo.\n\n"
        "Carsystem Conecta · La pieza correcta, a tiempo.\n"
    )


def enviar_cotizacion(respuesta_ids: list[int], para: str, nombre: str, pedido: str, lineas: list[dict],
                      ruta_db=None) -> str:
    """Envía un correo con las líneas cotizadas y guarda el resultado en respuestas.correo_estado.

    ruta_db: la base donde se creó la solicitud (corre en otro hilo; no debe depender de la configuración del momento).
    """
    ruta_db = ruta_db or db.DB_PATH
    smtp = smtp_configurado()
    if smtp is None:
        estado = "no_configurado"
    else:
        host, puerto, usuario, clave, remitente = smtp
        msg = EmailMessage()
        msg["Subject"] = f"Su cotización Carsystem · pedido {pedido}"
        msg["From"] = remitente
        msg["To"] = para.strip()
        msg.set_content(texto_cotizacion(nombre, pedido, lineas))
        try:
            with smtplib.SMTP(host, puerto, timeout=15) as s:
                s.starttls()
                s.login(usuario, clave)
                s.send_message(msg)
            estado = "enviado"
        except Exception as e:  # queda en la base y en el registro, nunca en la respuesta al cliente
            log.warning("No se pudo enviar el correo del pedido %s: %s", pedido, type(e).__name__)
            estado = "error"
    marcar(respuesta_ids, estado, ruta_db)
    return estado


def marcar(respuesta_ids: list[int], estado: str, ruta_db=None) -> None:
    ruta = Path(ruta_db or db.DB_PATH)
    if not respuesta_ids or not ruta.exists():  # nunca crear una base vacía desde este hilo
        return
    try:
        with closing(sqlite3.connect(ruta)) as conn, conn:
            conn.executemany("UPDATE respuestas SET correo_estado = ? WHERE respuesta_id = ?", [(estado, i) for i in respuesta_ids])
    except sqlite3.Error as e:
        log.warning("No se pudo anotar correo_estado=%s: %s", estado, type(e).__name__)
