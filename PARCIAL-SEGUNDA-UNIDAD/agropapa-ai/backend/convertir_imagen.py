"""Convierte el modelo de imagen de mixed_float16 a float32 (más rápido y estable en la CPU del servidor).

Pasos:
1. Fija la política global de Keras en float32.
2. Reconstruye la arquitectura a partir de la configuración guardada en modelo_imagen.keras
   (aumentación, preprocesado, base EfficientNetB0 'base', gap, dropout y salida), cambiando solo
   los tipos de dato a float32. Los nombres de las capas no cambian.
3. Copia los pesos capa por capa con set_weights.
4. Verifica con imágenes de prueba: concordancia de clase >= 99 % y diferencia máxima de
   probabilidad < 1e-2.
5. Solo si pasa la verificación, guarda modelos/imagen/modelo_imagen_f32.keras.
   Si falla, no guarda nada y el servidor sigue usando el modelo original.

Uso:  python convertir_imagen.py [carpeta_con_imagenes_extra]
"""
from __future__ import annotations

import copy
import json
import os
import sys
import time
import zipfile
from pathlib import Path

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

import numpy as np
import tensorflow as tf
import keras
from PIL import Image, ImageEnhance, ImageOps

DIR = Path(__file__).resolve().parent / "modelos" / "imagen"
ORIGINAL = DIR / "modelo_imagen.keras"
DESTINO = DIR / "modelo_imagen_f32.keras"
MUESTRAS = DIR / "muestras"
IMG_SIZE = tuple(json.loads((DIR / "clases.json").read_text(encoding="utf-8"))["img_size"])

CONCORDANCIA_MIN = 0.99
DIFERENCIA_MAX = 1e-2
EXTENSIONES = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def _a_float32(obj):
    """Cambia, en la configuración, toda política mixed_float16 y todo dtype float16 por float32."""
    if isinstance(obj, dict):
        if obj.get("class_name") == "DTypePolicy" and obj.get("config", {}).get("name") == "mixed_float16":
            obj = copy.deepcopy(obj)
            obj["config"]["name"] = "float32"
            return obj
        return {k: ("float32" if k == "dtype" and v == "float16" else _a_float32(v)) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_a_float32(v) for v in obj]
    return obj


def _contar(obj, valor):
    texto = json.dumps(obj)
    return texto.count(f'"name": "{valor}"') + texto.count(f'"dtype": "{valor.replace("mixed_", "")}"')


def reconstruir(original: keras.Model) -> keras.Model:
    keras.mixed_precision.set_global_policy("float32")
    config = json.loads(zipfile.ZipFile(ORIGINAL).read("config.json"))
    config32 = _a_float32(config)
    restantes = _contar(config32, "mixed_float16")
    if restantes:
        raise RuntimeError(f"Quedaron {restantes} referencias a float16 en la configuración")
    nuevo = keras.saving.deserialize_keras_object(config32)

    nombres_orig = [c.name for c in original.layers]
    nombres_nuevo = [c.name for c in nuevo.layers]
    if nombres_orig != nombres_nuevo:
        raise RuntimeError(f"Las capas no coinciden: {nombres_orig} != {nombres_nuevo}")
    for capa in original.layers:                     # la capa 'base' copia también sus 238 subcapas
        destino = nuevo.get_layer(capa.name)
        pesos = capa.get_weights()
        if pesos:
            destino.set_weights([np.asarray(w, dtype=np.float32) if np.issubdtype(np.asarray(w).dtype, np.floating)
                                 else w for w in pesos])
    # set_weights no recalcula el estado derivado de los pesos (por ejemplo, la media y la varianza
    # de la capa Normalization de EfficientNet); load_model sí lo hace con finalize_state().
    for capa in nuevo._flatten_layers(include_self=False, recursive=True):
        if hasattr(capa, "finalize_state"):
            capa.finalize_state()
    return nuevo


def imagenes_de_prueba(extra: Path | None) -> tuple[np.ndarray, list[str]]:
    """Las muestras del repositorio, cada una con variaciones (giros, recortes, brillo, contraste)."""
    rutas = sorted(p for p in MUESTRAS.iterdir() if p.suffix.lower() in EXTENSIONES)
    if extra:
        rutas += sorted(p for p in Path(extra).rglob("*") if p.suffix.lower() in EXTENSIONES)
    if not rutas:
        raise RuntimeError("No hay imágenes de prueba")
    lotes, nombres = [], []
    for ruta in rutas:
        img = ImageOps.exif_transpose(Image.open(ruta)).convert("RGB")
        w, h = img.size
        variantes = {
            "original": img,
            "espejo": ImageOps.mirror(img),
            "vertical": ImageOps.flip(img),
            "giro90": img.rotate(90, expand=True),
            "recorte_centro": img.crop((w // 8, h // 8, w - w // 8, h - h // 8)),
            "recorte_esquina": img.crop((0, 0, int(w * 0.8), int(h * 0.8))),
            "brillo_alto": ImageEnhance.Brightness(img).enhance(1.3),
            "brillo_bajo": ImageEnhance.Brightness(img).enhance(0.7),
            "contraste": ImageEnhance.Contrast(img).enhance(1.4),
            "desenfoque": img.resize((w // 3, h // 3)).resize((w, h)),
        }
        for nombre, v in variantes.items():
            lotes.append(np.asarray(v.resize(IMG_SIZE, Image.BILINEAR), dtype=np.float32))
            nombres.append(f"{ruta.name} [{nombre}]")
    return np.stack(lotes), nombres


def verificar(original, nuevo, x) -> dict:
    t = time.perf_counter(); p_orig = original.predict(x, verbose=0, batch_size=16); t_orig = time.perf_counter() - t
    t = time.perf_counter(); p_nuevo = nuevo.predict(x, verbose=0, batch_size=16); t_nuevo = time.perf_counter() - t
    concordancia = float(np.mean(p_orig.argmax(1) == p_nuevo.argmax(1)))
    diferencia = float(np.max(np.abs(p_orig.astype(np.float64) - p_nuevo.astype(np.float64))))
    return {"n": len(x), "concordancia": concordancia, "diferencia_maxima": diferencia,
            "pasa": concordancia >= CONCORDANCIA_MIN and diferencia < DIFERENCIA_MAX,
            "segundos_original": round(t_orig, 2), "segundos_float32": round(t_nuevo, 2), "p_nuevo": p_nuevo}


def main(extra: Path | None = None) -> int:
    print(f"Cargando {ORIGINAL.name} (mixed_float16)...")
    original = keras.models.load_model(ORIGINAL, compile=False)
    print("Reconstruyendo en float32 y copiando pesos...")
    nuevo = reconstruir(original)

    x, nombres = imagenes_de_prueba(extra)
    print(f"Verificando con {len(x)} imágenes ({len(x) // 10} muestras x 10 variaciones)...")
    r = verificar(original, nuevo, x)
    print(f"  concordancia de clase: {r['concordancia']:.2%} (mínimo {CONCORDANCIA_MIN:.0%})")
    print(f"  diferencia máxima de probabilidad: {r['diferencia_maxima']:.2e} (máximo {DIFERENCIA_MAX:.0e})")
    print(f"  tiempo de predicción: original {r['segundos_original']} s, float32 {r['segundos_float32']} s")

    if not r["pasa"]:
        print("NO PASA la verificación: no se guarda nada; el servidor seguirá usando el modelo original.")
        return 1

    temporal = DESTINO.with_suffix(".tmp.keras")
    nuevo.save(temporal)
    releido = keras.models.load_model(temporal, compile=False)          # comprobar el archivo guardado
    if not np.allclose(releido.predict(x, verbose=0, batch_size=16), r["p_nuevo"], atol=1e-6):
        temporal.unlink()
        print("El archivo guardado no reproduce las predicciones: no se guarda nada.")
        return 1
    temporal.replace(DESTINO)
    print(f"PASA la verificación: guardado {DESTINO.name} ({DESTINO.stat().st_size / 1e6:.1f} MB).")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]) if len(sys.argv) > 1 else None))
