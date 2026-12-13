"""Carga única de los cuatro módulos de AgroPapa AI y funciones de predicción para la API.

Los modelos se cargan una sola vez con `cargar()`, que se llama en el lifespan de FastAPI.
Si un módulo no carga, el error exacto queda en `ESTADO` y el resto del servidor sigue funcionando.
"""
from __future__ import annotations

import io
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import traceback
from pathlib import Path

import numpy as np

try:  # ZeroGPU de Hugging Face; fuera de un Space ZeroGPU, @spaces.GPU no tiene efecto
    import spaces
except ImportError:  # pragma: no cover
    spaces = None

RAIZ = Path(__file__).resolve().parent
DIR_MODELOS = RAIZ / "modelos"
MODULOS = ("imagen", "serie", "texto", "audio")

# Las carpetas son hermanas: predecir_audio importa ../texto/predecir_texto.
for _m in MODULOS:
    _ruta = str(DIR_MODELOS / _m)
    if _ruta not in sys.path:
        sys.path.insert(0, _ruta)

WHISPER = {"tiny": "openai/whisper-tiny", "small": "openai/whisper-small"}
WHISPER_POR_DEFECTO = "tiny"
SAMPLE_RATE = 16000
CLIMA_CACHE_S = int(os.environ.get("CLIMA_CACHE_S", 3 * 3600))
PRECARGAR_SMALL = os.environ.get("PRECARGAR_WHISPER_SMALL", "0") == "1"
EN_ZEROGPU = os.environ.get("SPACES_ZERO_GPU", "").lower() in ("1", "t", "true")
# Whisper tiny tarda unos 600 ms en la CPU del Space: la GPU solo se intenta si WHISPER_EN_GPU=1
# (la función @spaces.GPU sigue definida porque ZeroGPU exige al menos una).
WHISPER_EN_GPU = os.environ.get("WHISPER_EN_GPU", "0") == "1"
GPU_DURACION_S = 20     # tiempo de GPU reservado por transcripción (Whisper tiny tarda menos de 2 s en GPU)

ESTADO: dict[str, dict] = {m: {"cargado": False, "error": None, "segundos_carga": None} for m in MODULOS}
_BLOQUEOS = {m: threading.Lock() for m in MODULOS}
_MOD: dict[str, object] = {}
_CLIMA = {"datos": None, "hora": 0.0}


class ModuloNoDisponible(RuntimeError):
    """El módulo pedido no cargó al iniciar el servidor."""


class EntradaInvalida(ValueError):
    """La entrada del usuario no se puede procesar (mensaje en español)."""


# ---------------------------------------------------------------- metadatos

def _leer_json(ruta: Path) -> dict:
    with open(ruta, encoding="utf-8") as f:
        return json.load(f)


METADATA = {m: _leer_json(DIR_MODELOS / m / "metadata.json") for m in MODULOS}
CLASES_TEXTO = _leer_json(DIR_MODELOS / "texto" / "clases.json")
CONFIG_AUDIO = _leer_json(DIR_MODELOS / "audio" / "config_audio.json")
AUDIO_MAX_S = CONFIG_AUDIO["duracion_max_s"]
VERSION_CORRECCIONES = _leer_json(DIR_MODELOS / "audio" / "correcciones.json").get("version", 1)
RECOMENDACIONES = _leer_json(RAIZ / "recomendaciones.json")


def versiones() -> dict:
    v = {
        m: {
            "version": md.get("version"),
            "fecha": md.get("fecha"),
            "mlflow_run_id": md.get("mlflow_run_id"),
        }
        for m, md in METADATA.items()
    }
    v["audio"]["version_correcciones"] = VERSION_CORRECCIONES
    v["recomendaciones"] = {"version": RECOMENDACIONES.get("version")}
    return v


def metricas() -> dict:
    """Métricas leídas de los metadata.json (no se escriben a mano)."""
    im, se, te, au = (METADATA[m] for m in MODULOS)
    nombre_texto = CLASES_TEXTO["nombre_modelo"]
    pipeline_audio = next(
        (p for p in au.get("pipeline", [])
         if p["Modelo de texto"] == au.get("modelo_texto_elegido")
         and p["Transcripción"] == ("con correcciones" if au.get("usar_correcciones") else "sin correcciones")),
        None,
    )
    return {
        "imagen": {
            "modelo": im.get("modelo"),
            "dataset": im.get("dataset", {}).get("principal"),
            "test": im.get("metricas_test"),
            "externo_cajamarca": im.get("metricas_cajamarca"),
        },
        "serie": {
            "modelo": se.get("modelo"),
            "dataset": se.get("dataset", {}).get("fuente"),
            "test": {k: v for k, v in se.get("metricas_test", {}).items() if k in ("T2M_MIN", "T2M_MAX", "RH2M", "PRECTOTCORR")},
            "riesgo": se.get("metricas_test", {}).get("riesgo_enfoque2_directo"),
            "metodo_riesgo": se.get("metricas_test", {}).get("riesgo_fuente_app"),
        },
        "texto": {
            "modelo": nombre_texto,
            "dataset": te.get("dataset", {}).get("descripcion"),
            "test": te.get("metricas_test"),
            "umbral_papa": CLASES_TEXTO["umbral_papa"],
            "min_terminos": CLASES_TEXTO["min_terminos"],
        },
        "audio": {
            "modelo_whisper": WHISPER[WHISPER_POR_DEFECTO],
            "dataset": au.get("dataset", {}).get("fuente"),
            "whisper": au.get("whisper"),
            "pipeline": pipeline_audio,
        },
    }


# ---------------------------------------------------------------- carga

def _cargar_modulo(nombre: str, funcion) -> None:
    t = time.perf_counter()
    try:
        funcion()
        ESTADO[nombre].update(cargado=True, error=None)
    except Exception as e:  # se informa el error exacto, sin cambiar de modelo
        ESTADO[nombre].update(cargado=False, error=f"{type(e).__name__}: {e}")
        traceback.print_exc()
    ESTADO[nombre]["segundos_carga"] = round(time.perf_counter() - t, 1)
    print(f"[carga] {nombre}: {'ok' if ESTADO[nombre]['cargado'] else ESTADO[nombre]['error']} "
          f"({ESTADO[nombre]['segundos_carga']} s)", flush=True)


def _cargar_imagen():
    import predecir_imagen
    modelo = predecir_imagen._modelo()
    modelo.predict(np.zeros((1, *predecir_imagen.IMG_SIZE, 3), dtype=np.float32), verbose=0)
    import gradcam
    from PIL import Image
    gradcam.calcular(modelo, Image.new("RGB", predecir_imagen.IMG_SIZE), 0, predecir_imagen.IMG_SIZE)  # compila el Grad-CAM
    _MOD["imagen"] = predecir_imagen
    ESTADO["imagen"]["archivo"] = Path(predecir_imagen.RUTA_MODELO).name


def _cargar_serie():
    import predecir_serie
    predecir_serie._modelo()
    predecir_serie._modelo_riesgo()
    _MOD["serie"] = predecir_serie


def _cargar_texto():
    import predecir_texto
    r = predecir_texto.predecir("prueba de carga del modelo")
    if "respaldo" in r["modelo"]:
        raise RuntimeError(f"no cargó el modelo '{CLASES_TEXTO['tipo_modelo']}' (solo el respaldo TF-IDF)")
    _MOD["texto"] = predecir_texto


def _cargar_audio():
    import predecir_audio
    predecir_audio._asr(WHISPER[WHISPER_POR_DEFECTO])
    if PRECARGAR_SMALL:
        predecir_audio._asr(WHISPER["small"])
    _MOD["audio"] = predecir_audio


def cargar() -> None:
    """Carga los cuatro módulos una sola vez (se llama al iniciar el servidor)."""
    ESTADO["audio"]["zerogpu"] = EN_ZEROGPU
    ESTADO["audio"]["whisper_en_gpu"] = EN_ZEROGPU and WHISPER_EN_GPU
    # Whisper (torch) se carga ANTES que TensorFlow: en Linux, si TensorFlow carga primero sus
    # bibliotecas nativas (CUDA, abseil, protobuf), crear el pipeline de torch termina en segfault.
    _cargar_modulo("audio", _cargar_audio)
    import tensorflow as tf
    try:  # TensorFlow siempre en CPU: la GPU de ZeroGPU es solo para Whisper
        tf.config.set_visible_devices([], "GPU")
    except RuntimeError as e:  # pragma: no cover (los dispositivos ya estaban inicializados)
        print(f"[carga] no se pudo ocultar la GPU a TensorFlow: {e}", flush=True)
    _cargar_modulo("imagen", _cargar_imagen)
    _cargar_modulo("serie", _cargar_serie)
    _cargar_modulo("texto", _cargar_texto)


def _modulo(nombre: str):
    if not ESTADO[nombre]["cargado"]:
        raise ModuloNoDisponible(f"El módulo de {nombre} no está disponible: {ESTADO[nombre]['error']}")
    return _MOD[nombre]


# ---------------------------------------------------------------- predicciones

def abrir_imagen(datos: bytes):
    from PIL import Image, UnidentifiedImageError
    try:
        img = Image.open(io.BytesIO(datos))
        img.load()
    except (UnidentifiedImageError, OSError, ValueError):
        raise EntradaInvalida("El archivo no es una imagen válida (usa JPG, PNG o WEBP).")
    return img


def predecir_imagen(datos: bytes, gradcam: bool = False) -> dict:
    mod = _modulo("imagen")
    img = abrir_imagen(datos)
    t = time.perf_counter()
    with _BLOQUEOS["imagen"]:
        r = mod.predecir(img)
        if gradcam:
            import gradcam as gc
            r["gradcam"] = gc.calcular(mod._modelo(), img, mod.CLASES.index(r["clase"]), mod.IMG_SIZE)
    r["tiempo_ms"] = round((time.perf_counter() - t) * 1000)
    return r


def predecir_texto(texto: str) -> dict:
    mod = _modulo("texto")
    texto = (texto or "").strip()
    if not texto:
        raise EntradaInvalida("El texto está vacío.")
    t = time.perf_counter()
    with _BLOQUEOS["texto"]:
        r = mod.predecir(texto)
    r["tiempo_ms"] = round((time.perf_counter() - t) * 1000)
    return r


def decodificar_audio(datos: bytes) -> np.ndarray:
    """Convierte cualquier formato (webm del navegador, mp3, wav, ogg...) a 16 kHz mono float32."""
    if shutil.which("ffmpeg"):
        proc = subprocess.run(
            ["ffmpeg", "-nostdin", "-loglevel", "error", "-i", "pipe:0",
             "-t", str(AUDIO_MAX_S + 1), "-f", "f32le", "-ac", "1", "-ar", str(SAMPLE_RATE), "pipe:1"],
            input=datos, capture_output=True, timeout=120,
        )
        if proc.returncode != 0 or not proc.stdout:
            raise EntradaInvalida("No se pudo leer el archivo de audio.")
        return np.frombuffer(proc.stdout, dtype=np.float32).copy()
    # Sin ffmpeg (solo en desarrollo local): soundfile lee wav, flac, ogg y mp3, pero no webm.
    import librosa
    try:
        y, _ = librosa.load(io.BytesIO(datos), sr=SAMPLE_RATE, mono=True, duration=AUDIO_MAX_S + 1)
    except Exception:
        raise EntradaInvalida("No se pudo leer el archivo de audio (sin ffmpeg solo se aceptan wav, flac, ogg o mp3).")
    return y.astype(np.float32)


def _con_gpu(funcion):
    return spaces.GPU(duration=GPU_DURACION_S)(funcion) if spaces is not None else funcion


@_con_gpu
def transcribir_en_gpu(y: np.ndarray, modelo_id: str) -> tuple[str, float]:
    """Transcribe con Whisper en la GPU de ZeroGPU: copia el modelo de CPU a cuda dentro de la función."""
    import copy
    import torch
    import predecir_audio as pa
    if not torch.cuda.is_available():
        raise RuntimeError("no hay GPU disponible")
    base = pa._asr(modelo_id)
    asr = pa.crear_pipeline(copy.deepcopy(base.model).to("cuda"), device="cuda",
                            tokenizer=base.tokenizer, feature_extractor=base.feature_extractor)
    return pa.transcribir(y, modelo_id, asr=asr)


def predecir_audio(datos: bytes, modelo: str = WHISPER_POR_DEFECTO) -> dict:
    mod = _modulo("audio")
    if modelo not in WHISPER:
        raise EntradaInvalida("El modelo de Whisper debe ser 'tiny' o 'small'.")
    y = decodificar_audio(datos)
    duracion = len(y) / SAMPLE_RATE
    if duracion > AUDIO_MAX_S:
        raise EntradaInvalida(f"El audio dura más de {AUDIO_MAX_S // 60} minutos.")
    if duracion < 0.5:
        raise EntradaInvalida("El audio es demasiado corto o está vacío.")
    t = time.perf_counter()
    transcripcion, dispositivo, aviso = None, "cpu", None
    if EN_ZEROGPU and WHISPER_EN_GPU:
        try:
            transcripcion, dispositivo = transcribir_en_gpu(y, WHISPER[modelo]), "gpu"
        except Exception as e:  # cuota agotada, cola llena o GPU no disponible: respaldo en CPU
            aviso = f"La GPU no estuvo disponible ({type(e).__name__}); se transcribió en CPU."
            print(f"[audio] {aviso} {e}", flush=True)
    with _BLOQUEOS["audio"]:
        r = mod.predecir(y, WHISPER[modelo], transcripcion=transcripcion)
    r["dispositivo"] = dispositivo
    if aviso:
        r["aviso"] = aviso
    r["tiempo_ms"] = round((time.perf_counter() - t) * 1000)
    return r


def obtener_clima(forzar: bool = False) -> dict:
    """Pronóstico de 4 días y riesgo de rancha; se guarda en memoria unas horas (NASA POWER es diario)."""
    mod = _modulo("serie")
    t = time.perf_counter()
    with _BLOQUEOS["serie"]:
        en_cache = not forzar and _CLIMA["datos"] is not None and time.time() - _CLIMA["hora"] <= CLIMA_CACHE_S
        if not en_cache:
            r = mod.predecir()
            r["en_vivo"] = r["fuente"].startswith("NASA")
            _CLIMA.update(datos=r, hora=time.time())
        r = dict(_CLIMA["datos"])
    r["desde_cache"] = en_cache
    r["tiempo_ms"] = round((time.perf_counter() - t) * 1000)
    return r


def diagnosticar(foto: bytes, texto: str | None = None, audio: bytes | None = None,
                 modelo: str = WHISPER_POR_DEFECTO, gradcam: bool = False) -> dict:
    """Ejecuta los módulos pedidos y combina sus salidas con la fusión tardía (fusion.py)."""
    import fusion
    tiempos = {}
    t0 = time.perf_counter()

    r_img = predecir_imagen(foto, gradcam)
    tiempos["imagen"] = r_img["tiempo_ms"]

    r_audio = None
    if audio:
        r_audio = predecir_audio(audio, modelo)
        tiempos["audio"] = r_audio["tiempo_ms"]

    # Si llegan texto escrito y audio, se clasifica el texto junto con la transcripción corregida.
    texto = (texto or "").strip()
    if r_audio and texto:
        r_txt = predecir_texto(f"{texto}. {r_audio['transcripcion_corregida']}")
        tiempos["texto"] = r_txt["tiempo_ms"]
    elif texto:
        r_txt = predecir_texto(texto)
        tiempos["texto"] = r_txt["tiempo_ms"]
    else:
        r_txt = r_audio.get("texto") if r_audio else None

    try:  # el clima solo modula el riesgo: si falla, el diagnóstico sigue sin él
        r_clima = obtener_clima()
        tiempos["clima"] = r_clima["tiempo_ms"]
    except Exception as e:
        print(f"[diagnostico] sin clima: {type(e).__name__}: {e}", flush=True)
        r_clima = None

    r = fusion.fusionar(r_img, r_txt, r_clima, RECOMENDACIONES, audio=r_audio, versiones=versiones())
    tiempos["total"] = round((time.perf_counter() - t0) * 1000)
    r["tiempos_ms"] = tiempos
    return r
