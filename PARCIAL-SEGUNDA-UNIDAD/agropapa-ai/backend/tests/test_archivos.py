"""Los archivos que se suben al Space no deben tener fines de línea de Windows (CRLF).

upload_folder sube los archivos tal como están en el disco, sin aplicar .gitattributes:
un "ffmpeg\\r" en packages.txt rompe el build (apt no encuentra el paquete).
"""
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parent.parent
EXTENSIONES = {".py", ".txt", ".md", ".json", ".csv", ".ini"}
NOMBRES = {"Dockerfile", ".gitattributes", ".dockerignore"}

ARCHIVOS = sorted(
    p for p in RAIZ.rglob("*")
    if p.is_file() and ".venv" not in p.parts and "__pycache__" not in p.parts and "registros" not in p.parts
    and (p.suffix.lower() in EXTENSIONES or p.name in NOMBRES)
)


@pytest.mark.parametrize("archivo", ARCHIVOS, ids=lambda p: p.relative_to(RAIZ).as_posix())
def test_sin_crlf(archivo):
    assert b"\r\n" not in archivo.read_bytes(), "tiene fines de línea CRLF: conviértelo a LF antes de subir"


def test_packages_txt():
    assert (RAIZ / "packages.txt").read_bytes() == b"ffmpeg\n"
