
# Módulo de imagen del sistema AgroPapa AI: diagnóstico a partir de una foto de hoja de papa
import json, os
import numpy as np
from PIL import Image, ImageOps
import tensorflow as tf

_DIR = os.path.dirname(os.path.abspath(__file__))
_MODELO = None
with open(os.path.join(_DIR, 'clases.json'), encoding='utf-8') as f:
    _INFO = json.load(f)
CLASES = _INFO['clases']
IMG_SIZE = tuple(_INFO['img_size'])
UMBRAL = _INFO['umbral_confianza']

_RUTA_F32 = os.path.join(_DIR, 'modelo_imagen_f32.keras')
RUTA_MODELO = _RUTA_F32 if os.path.exists(_RUTA_F32) else os.path.join(_DIR, 'modelo_imagen.keras')

def _modelo():
    global _MODELO
    if _MODELO is None:
        _MODELO = tf.keras.models.load_model(RUTA_MODELO, compile=False)
    return _MODELO

def predecir(imagen):
    # imagen: ruta de archivo, bytes o PIL.Image
    if isinstance(imagen, (bytes, bytearray)):
        import io
        imagen = Image.open(io.BytesIO(imagen))
    elif isinstance(imagen, str):
        imagen = Image.open(imagen)
    img = ImageOps.exif_transpose(imagen).convert('RGB').resize(IMG_SIZE, Image.BILINEAR)
    x = np.array(img, dtype=np.float32)[None]
    p = _modelo().predict(x, verbose=0)[0]
    k = int(np.argmax(p))
    clase = CLASES[k]
    return {
        'modulo': 'imagen',
        'clase': clase,
        'probabilidad': round(float(p[k]), 4),
        'probabilidades': {c: round(float(v), 4) for c, v in zip(CLASES, p)},
        'confiable': bool(p[k] >= UMBRAL),
        'clase_texto': _INFO['equivalencia_texto'].get(clase),
        'descripcion': _INFO['descripcion'][clase],
    }
