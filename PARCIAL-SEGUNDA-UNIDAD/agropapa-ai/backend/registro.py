"""Registro básico de monitoreo en JSONL: fecha, endpoint, clases, confianza y tiempos.

Nunca se guardan fotos, audios ni el texto del usuario.
"""
from __future__ import annotations

import json
import os
import threading
from datetime import datetime, timezone
from pathlib import Path

RUTA = Path(os.environ.get("RUTA_REGISTRO", Path(__file__).resolve().parent / "registros" / "registro.jsonl"))
_BLOQUEO = threading.Lock()


def registrar(endpoint: str, **campos) -> None:
    evento = {"fecha": datetime.now(timezone.utc).isoformat(timespec="seconds"), "endpoint": endpoint, **campos}
    try:
        with _BLOQUEO:
            RUTA.parent.mkdir(parents=True, exist_ok=True)
            with open(RUTA, "a", encoding="utf-8") as f:
                f.write(json.dumps(evento, ensure_ascii=False) + "\n")
    except OSError as e:  # el registro nunca debe tumbar una petición
        print(f"[registro] no se pudo escribir: {e}", flush=True)
