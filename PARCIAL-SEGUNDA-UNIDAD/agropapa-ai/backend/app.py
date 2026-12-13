"""API REST de AgroPapa AI.

Endpoints de cada módulo (/salud, /imagen, /texto, /audio, /clima), el diagnóstico
integrado con fusión tardía (/diagnostico) y la interfaz Gradio en /gradio.

Ejecutar en local:  python app.py   (o: uvicorn app:app --port 7860)
"""
from __future__ import annotations

import faulthandler
import os
from contextlib import asynccontextmanager
from typing import Literal

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
faulthandler.enable()  # si el proceso cae por un error nativo, el log muestra la línea de Python

try:  # ZeroGPU: `spaces` debe importarse antes que torch y antes de montar Gradio
    import spaces  # noqa: F401
except ImportError:  # pragma: no cover (Docker o local sin el paquete)
    spaces = None

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

import registro
import servicios
from servicios import EntradaInvalida, ModuloNoDisponible

VERSION_API = "0.3.0"
IMAGEN_MAX_MB = 10
AUDIO_MAX_MB = 25          # límite de tamaño; la duración máxima (config_audio.json) se valida al decodificar
TEXTO_MAX_CARACTERES = 2000


@asynccontextmanager
async def lifespan(app: FastAPI):
    servicios.cargar()      # los modelos se cargan una sola vez, nunca por petición
    yield


app = FastAPI(
    title="AgroPapa AI",
    description="Asistente multimodal de monitoreo de la papa en el Valle del Mantaro",
    version=VERSION_API,
    lifespan=lifespan,
)

ORIGENES = [o.strip() for o in os.environ.get("ORIGENES_PERMITIDOS", "http://localhost:5173").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGENES,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------- errores en JSON y en español

@app.exception_handler(StarletteHTTPException)
async def _error_http(request: Request, exc: StarletteHTTPException):
    mensajes = {400: "El cuerpo de la solicitud no es un JSON válido en UTF-8.",
                404: "Ruta no encontrada.", 405: "Método no permitido."}
    detalle = exc.detail if isinstance(exc.detail, str) and exc.status_code not in mensajes else mensajes.get(exc.status_code, str(exc.detail))
    return JSONResponse(status_code=exc.status_code, content={"error": detalle})


@app.exception_handler(RequestValidationError)
async def _error_validacion(request: Request, exc: RequestValidationError):
    errores = []
    for e in exc.errors():
        campo = ".".join(str(p) for p in e.get("loc", []) if p not in ("body", "query", "form"))
        if e.get("type") == "missing":
            errores.append(f"Falta el campo '{campo}'.")
        else:
            errores.append(f"Valor no válido en '{campo}'.")
    return JSONResponse(status_code=422, content={"error": "Solicitud no válida.", "detalle": errores})


@app.exception_handler(EntradaInvalida)
async def _error_entrada(request: Request, exc: EntradaInvalida):
    return JSONResponse(status_code=422, content={"error": str(exc)})


@app.exception_handler(ModuloNoDisponible)
async def _error_modulo(request: Request, exc: ModuloNoDisponible):
    return JSONResponse(status_code=503, content={"error": str(exc)})


@app.exception_handler(Exception)
async def _error_interno(request: Request, exc: Exception):
    print(f"[error] {request.url.path}: {type(exc).__name__}: {exc}", flush=True)
    return JSONResponse(status_code=500, content={"error": "Error interno del servidor."})


async def _leer(archivo: UploadFile, max_mb: int, tipo: str) -> bytes:
    datos = await archivo.read(max_mb * 1024 * 1024 + 1)
    if not datos:
        raise HTTPException(422, f"El archivo de {tipo} está vacío.")
    if len(datos) > max_mb * 1024 * 1024:
        raise HTTPException(413, f"El archivo de {tipo} supera los {max_mb} MB.")
    return datos


# ---------------------------------------------------------------- endpoints

@app.get("/", include_in_schema=False)
def inicio():
    return RedirectResponse("/gradio/")


@app.get("/salud")
def salud():
    estado = "ok" if all(e["cargado"] for e in servicios.ESTADO.values()) else "degradado"
    return {
        "estado": estado,
        "version_api": VERSION_API,
        "modulos": {
            m: {**servicios.ESTADO[m], **servicios.versiones()[m]} for m in servicios.MODULOS
        },
        "metricas": servicios.metricas(),
    }


@app.post("/imagen")
async def imagen(archivo: UploadFile = File(...), gradcam: bool = Form(False)):
    datos = await _leer(archivo, IMAGEN_MAX_MB, "imagen")
    r = await _en_hilo(servicios.predecir_imagen, datos, gradcam)
    registro.registrar("/imagen", clase=r["clase"], probabilidad=r["probabilidad"], gradcam=gradcam, tiempo_ms=r["tiempo_ms"])
    return r


class EntradaTexto(BaseModel):
    texto: str = Field(..., max_length=TEXTO_MAX_CARACTERES)


@app.post("/texto")
async def texto(entrada: EntradaTexto):
    r = await _en_hilo(servicios.predecir_texto, entrada.texto)
    registro.registrar("/texto", clase=r["clase"], probabilidad=r["probabilidad"], en_dominio=r["en_dominio"], tiempo_ms=r["tiempo_ms"])
    return r


@app.post("/audio")
async def audio(archivo: UploadFile = File(...), modelo: Literal["tiny", "small"] = Form(servicios.WHISPER_POR_DEFECTO)):
    datos = await _leer(archivo, AUDIO_MAX_MB, "audio")
    r = await _en_hilo(servicios.predecir_audio, datos, modelo)
    t = r.get("texto", {})
    registro.registrar("/audio", modelo=modelo, duracion_s=r["duracion_s"], clase=t.get("clase"),
                       probabilidad=t.get("probabilidad"), en_dominio=t.get("en_dominio"), tiempo_ms=r["tiempo_ms"])
    return r


@app.get("/clima")
async def clima():
    r = await _en_hilo(servicios.obtener_clima)
    registro.registrar("/clima", riesgo=r["riesgo_maximo"], en_vivo=r["en_vivo"], desde_cache=r["desde_cache"], tiempo_ms=r["tiempo_ms"])
    return r


@app.post("/diagnostico")
async def diagnostico(
    foto: UploadFile = File(...),
    audio: UploadFile | None = File(None),
    texto: str | None = Form(None, max_length=TEXTO_MAX_CARACTERES),
    modelo: Literal["tiny", "small"] = Form(servicios.WHISPER_POR_DEFECTO),
    gradcam: bool = Form(False),
):
    datos_foto = await _leer(foto, IMAGEN_MAX_MB, "imagen")
    datos_audio = await _leer(audio, AUDIO_MAX_MB, "audio") if audio is not None and audio.filename else None
    r = await _en_hilo(servicios.diagnosticar, datos_foto, texto, datos_audio, modelo, gradcam)
    registro.registrar("/diagnostico", diagnostico=r["diagnostico"], confianza=r["confianza"],
                       riesgo_propagacion=r["riesgo_propagacion"], riesgo_clima=r["riesgo_clima"],
                       estado_texto=r["estado_texto"], clase_imagen=r["detalle"]["imagen"]["clase"],
                       clase_texto=(r["detalle"]["texto"] or {}).get("clase"), tiempos_ms=r["tiempos_ms"])
    return r


async def _en_hilo(funcion, *args):
    """La inferencia es bloqueante: se ejecuta en un hilo para no detener el servidor."""
    from starlette.concurrency import run_in_threadpool
    return await run_in_threadpool(funcion, *args)


# ---------------------------------------------------------------- interfaz Gradio (plan B para la defensa)

import gradio as gr  # noqa: E402

import interfaz  # noqa: E402

app = gr.mount_gradio_app(app, interfaz.crear(), path="/gradio", theme=interfaz.TEMA,
                          footer_links=["api"], ssr_mode=False, max_file_size="25mb")
app.zerogpu = True  # patrón de ZeroGPU con FastAPI: el Space sirve este objeto `app`


if __name__ == "__main__":
    # Space con SDK Gradio: Hugging Face ejecuta `python app.py` y espera el servidor en el puerto 7860.
    import uvicorn

    uvicorn.run(app, host=os.environ.get("GRADIO_SERVER_NAME", "0.0.0.0"),
                port=int(os.environ.get("GRADIO_SERVER_PORT", 7860)))
