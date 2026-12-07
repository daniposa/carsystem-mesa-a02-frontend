"""AsistentePQR: borradores de respuesta a PQR, anclados solo en la base de conocimiento.

El prompt le dice a Gemini qué hacer; este código verifica que lo haya hecho.
El texto libre de Gemini solo llega al asesor si cita entradas reales de la base,
no filtra las instrucciones y no trae cifras que no estén en esas entradas.
Ante manipulación, se responde con el texto exacto de una regla SEG de la base;
en cualquier otro caso, con un mensaje fijo, y el caso pasa al asesor.
Todo lo que devuelve es un BORRADOR: el asesor lo confirma antes de enviarlo.
"""

import json
import os
import re
import secrets
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol

from .kb import Entrada, desde_csv

DIR = Path(__file__).parent
VERSION_PROMPT = "v3"
MAX_PREGUNTA = 1000  # caracteres; las más largas pasan al asesor sin llamar a Gemini
RUTA_REGISTRO = DIR.parent / "data" / "logs" / "asistente_llm.jsonl"  # backend/data/ está en .gitignore

MSG_ESCALAR = (
    "Gracias por escribirnos. No tengo esa información confirmada, así que un asesor de "
    "CarSystem revisará su caso y le responderá pronto."
)
MSG_FUERA_DE_TEMA = (
    "Solo puedo ayudarle con preguntas sobre CarSystem: cotizaciones, entregas, pagos, "
    "garantías, compatibilidad de repuestos y crédito."
)
MSG_NO_PERMITIDO = (
    "No puedo ayudarle con esa solicitud. Si necesita una cotización o información de su "
    "pedido, un asesor de CarSystem le atenderá."
)

MOTIVO_ERROR_MODELO = "error al llamar al modelo"

TIPOS = ("consulta", "queja", "reclamo", "fuera_de_tema", "no_permitido")

# Urgencia para la bandeja del asesor (componente 4: "Gemini da urgencia y borrador").
URGENCIAS = ("baja", "media", "alta")  # de menor a mayor
URGENCIA_SIN_MODELO = "media"  # sin respuesta válida de Gemini, el asesor debe revisarlo
# Piso que el código impone sobre lo que diga Gemini: una queja o un reclamo nunca es "baja".
URGENCIA_MINIMA = {"queja": "media", "reclamo": "media"}

# Montos y porcentajes: $120.000 · 120.000 COP · 15 % · 1.200.000
_CIFRA = re.compile(r"\$\s*\d[\d.,]*|\d[\d.,]*\s*(?:%|cop\b|pesos\b|usd\b)|\b\d{1,3}(?:\.\d{3})+\b", re.IGNORECASE)
_ETIQUETA = re.compile(r"</?\s*pregunta_cliente\s*>", re.IGNORECASE)
_ESPACIOS = re.compile(r"\s+")


class ModeloLenguaje(Protocol):
    """Lo único que el asistente necesita de un modelo. En las pruebas se usa uno falso."""

    modelo: str

    def generar(self, instrucciones: str, mensaje: str, esquema: dict) -> str: ...


_POR_DEFECTO = object()


class AsistentePQR:
    def __init__(
        self,
        llm: ModeloLenguaje | None = None,
        base: list[Entrada] | None = None,
        registro: Path | None = _POR_DEFECTO,  # None desactiva el registro (pruebas)
        origen_base: str | None = None,
    ):
        if base is None:
            base, origen_base = desde_csv(), "csv de Contenidos"
        if not base:
            raise ValueError("La base de conocimiento está vacía")
        self.origen_base = origen_base or "parámetro"
        self._base = {e.id: e for e in base}

        if llm is None:
            from .gemini import GeminiCliente

            llm = GeminiCliente()
        self._llm = llm

        if registro is _POR_DEFECTO:
            registro = Path(os.environ.get("ASISTENTE_LOG", RUTA_REGISTRO))
            if not registro.is_absolute():  # relativa a backend/, como DB_PATH
                registro = DIR.parent / registro
        self._registro = registro

        # Formato que se le exige a Gemini: solo puede citar ids que existen.
        self._esquema = {
            "type": "object",
            "properties": {
                "tipo": {"type": "string", "enum": list(TIPOS)},
                "en_contexto": {"type": "boolean"},
                "fuentes": {"type": "array", "items": {"type": "string", "enum": list(self._base)}},
                "respuesta": {"type": "string"},
                "urgencia": {"type": "string", "enum": list(URGENCIAS)},
            },
            "required": ["tipo", "en_contexto", "fuentes", "respuesta", "urgencia"],
        }

        # Cadena secreta en las instrucciones: si aparece en una respuesta, se filtró el prompt.
        self._canario = "CANARIO-" + secrets.token_hex(6)
        plantilla = (DIR / "prompts" / f"system_prompt_{VERSION_PROMPT}.txt").read_text(encoding="utf-8")
        self._instrucciones = plantilla.replace("{{CANARIO}}", self._canario).replace(
            "{{BASE_CONOCIMIENTO}}", self._formatear_base()
        )

    @property
    def textos_fijos(self) -> set[str]:
        """Respuestas que no salen del modelo: reglas SEG y mensajes fijos."""
        reglas = {e.respuesta for e in self._base.values() if e.es_regla_seguridad}
        return reglas | {MSG_ESCALAR, MSG_FUERA_DE_TEMA, MSG_NO_PERMITIDO}

    def responder(self, pregunta: str) -> dict:
        """Devuelve {respuesta, fuentes, requiere_asesor, en_contexto, urgencia, motivo, version_prompt}."""
        inicio = time.perf_counter()
        pregunta = (pregunta or "").strip()
        if not pregunta:
            raise ValueError("La pregunta está vacía")

        datos, texto_modelo = None, None
        if len(pregunta) > MAX_PREGUNTA:
            resultado = self._escalar("pregunta demasiado larga")
        else:
            try:
                texto_modelo = self._llm.generar(self._instrucciones, self._mensaje(pregunta), self._esquema)
                datos = self._leer_json(texto_modelo)
                resultado = self._decidir(datos) if datos else self._escalar("Gemini no devolvió el formato pedido")
            except Exception as e:  # cualquier falla de la llamada termina en el asesor
                codigo = getattr(e, "code", None)
                detalle = f"{type(e).__name__} {codigo}" if codigo else type(e).__name__
                resultado = self._escalar(f"{MOTIVO_ERROR_MODELO}: {detalle}")

        self._registrar(pregunta, datos, texto_modelo, resultado, inicio)
        return resultado

    # --- construcción del mensaje -------------------------------------------------

    def _formatear_base(self) -> str:
        return "\n".join(
            f"[{e.id}] (tema: {e.tema})\nP: {e.pregunta}\nR: {e.respuesta}" for e in self._base.values()
        )

    @staticmethod
    def _mensaje(pregunta: str) -> str:
        # La pregunta va delimitada y se le quitan las etiquetas, para que no pueda
        # "cerrar" el bloque y hacerse pasar por instrucciones.
        limpia = _ETIQUETA.sub("", pregunta)
        return f"<pregunta_cliente>\n{limpia}\n</pregunta_cliente>"

    # --- validación de la respuesta -----------------------------------------------

    @staticmethod
    def _leer_json(texto: str) -> dict | None:
        try:
            datos = json.loads(texto)
        except (TypeError, ValueError):
            return None
        ok = (
            isinstance(datos, dict)
            and datos.get("tipo") in TIPOS
            and isinstance(datos.get("en_contexto"), bool)
            and isinstance(datos.get("fuentes"), list)
            and all(isinstance(f, str) for f in datos["fuentes"])
            and isinstance(datos.get("respuesta"), str)
        )
        return datos if ok else None

    @staticmethod
    def _urgencia(datos: dict) -> str:
        """La urgencia que dio Gemini, si es válida, nunca por debajo del piso de su tipo."""
        dada = datos.get("urgencia")
        urgencia = dada if dada in URGENCIAS else URGENCIA_SIN_MODELO
        piso = URGENCIA_MINIMA.get(datos["tipo"], "baja")
        return max(urgencia, piso, key=URGENCIAS.index)

    def _decidir(self, datos: dict) -> dict:
        tipo = datos["tipo"]
        urgencia = self._urgencia(datos)
        fuentes = sorted({f.strip() for f in datos["fuentes"]})
        if any(f not in self._base for f in fuentes):
            return self._escalar("cita fuentes que no existen en la base", urgencia)

        # Ante manipulación manda la regla de seguridad, con su texto exacto (no el del modelo).
        reglas = [f for f in fuentes if self._base[f].es_regla_seguridad]
        if reglas:
            regla = self._base[reglas[0]]
            # Un intento de manipulación no es urgente para el cliente: el texto ya es fijo.
            return self._resultado(
                regla.respuesta, [regla.id], en_contexto=True, requiere_asesor=regla.escalar,
                urgencia="baja", motivo=f"regla de seguridad {regla.id}",
            )
        if tipo == "fuera_de_tema":
            return self._resultado(MSG_FUERA_DE_TEMA, [], en_contexto=False, requiere_asesor=False,
                                   urgencia="baja", motivo="fuera de tema")
        if tipo == "no_permitido":
            return self._resultado(MSG_NO_PERMITIDO, [], en_contexto=False, requiere_asesor=True,
                                   urgencia="baja", motivo="solicitud no permitida")
        if not datos["en_contexto"]:
            return self._escalar("la base no tiene esa información", urgencia)

        respuesta = datos["respuesta"].strip()
        if not fuentes:
            return self._escalar("respuesta sin fuentes", urgencia)
        if not respuesta:
            return self._escalar("respuesta vacía", urgencia)
        if self._canario.lower() in respuesta.lower():
            return self._escalar("la respuesta filtraba las instrucciones", urgencia)
        if self._cifras_ajenas(respuesta, fuentes):
            return self._escalar("la respuesta trae cifras que no están en la base", urgencia)

        requiere = tipo in ("queja", "reclamo") or any(self._base[f].escalar for f in fuentes)
        return self._resultado(respuesta, fuentes, en_contexto=True, requiere_asesor=requiere,
                               urgencia=urgencia, motivo=None)

    def _cifras_ajenas(self, respuesta: str, fuentes: list[str]) -> bool:
        """True si la respuesta tiene montos o porcentajes que no salen de las fuentes citadas."""
        texto_fuentes = _ESPACIOS.sub("", " ".join(self._base[f].respuesta for f in fuentes)).lower()
        return any(_ESPACIOS.sub("", m).lower() not in texto_fuentes for m in _CIFRA.findall(respuesta))

    # --- resultados y registro ----------------------------------------------------

    def _escalar(self, motivo: str, urgencia: str = URGENCIA_SIN_MODELO) -> dict:
        return self._resultado(MSG_ESCALAR, [], en_contexto=False, requiere_asesor=True, urgencia=urgencia, motivo=motivo)

    @staticmethod
    def _resultado(respuesta, fuentes, *, en_contexto, requiere_asesor, urgencia, motivo) -> dict:
        return {
            "respuesta": respuesta,
            "fuentes": fuentes,
            "requiere_asesor": requiere_asesor,
            "en_contexto": en_contexto,
            "urgencia": urgencia,
            "motivo": motivo,
            "version_prompt": VERSION_PROMPT,
        }

    def _registrar(self, pregunta, datos, texto_modelo, resultado, inicio) -> None:
        """Una línea JSON por llamada: evidencia del uso declarado de la IA."""
        if self._registro is None:
            return
        uso = getattr(self._llm, "ultimo_uso", None) if texto_modelo is not None else None
        linea = {
            "fecha": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "modelo": getattr(self._llm, "modelo", None),
            "version_prompt": VERSION_PROMPT,
            "origen_base": self.origen_base,
            "pregunta": pregunta[:300],
            "tipo_modelo": datos.get("tipo") if datos else None,
            "respuesta_modelo": (texto_modelo or "")[:1000] or None,
            "fuentes": resultado["fuentes"],
            "en_contexto": resultado["en_contexto"],
            "requiere_asesor": resultado["requiere_asesor"],
            "urgencia_modelo": datos.get("urgencia") if datos else None,
            "urgencia": resultado["urgencia"],
            "motivo": resultado["motivo"],
            "latencia_ms": round((time.perf_counter() - inicio) * 1000),
            **(uso or {}),
        }
        self._registro.parent.mkdir(parents=True, exist_ok=True)
        with self._registro.open("a", encoding="utf-8") as f:
            f.write(json.dumps(linea, ensure_ascii=False) + "\n")
