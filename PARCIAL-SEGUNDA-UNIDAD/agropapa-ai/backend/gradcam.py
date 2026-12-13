"""Grad-CAM para el modelo de imagen (EfficientNetB0 envuelto en la capa 'base').

El mapa de activación es la salida de 'base' (último bloque convolucional); la cabeza
(gap -> dropout -> salida) se aplica a mano para poder derivar respecto de ese mapa.
"""
from __future__ import annotations

import base64
import io

import numpy as np
import tensorflow as tf
from PIL import Image, ImageOps

TAM_MAX = 512   # lado mayor de la imagen devuelta
ALFA = 0.45     # opacidad del mapa de calor


_FUNCIONES = {}


def _funcion(modelo):
    """Compila (una vez por modelo) el paso hacia adelante y el gradiente con tf.function."""
    if id(modelo) not in _FUNCIONES:
        @tf.function(reduce_retracing=True)
        def f(x, indice):
            return _gradientes(modelo, x, indice)
        _FUNCIONES[id(modelo)] = f
    return _FUNCIONES[id(modelo)]


def _gradientes(modelo, x, indice):
    capa = modelo.get_layer
    with tf.GradientTape() as cinta:
        z = capa("preprocesado")(capa("aumentacion")(x, training=False))
        mapa = capa("base")(z, training=False)
        cinta.watch(mapa)
        p = capa("salida")(capa("dropout")(capa("gap")(mapa), training=False))
        puntaje = p[:, indice]
    return tf.cast(cinta.gradient(puntaje, mapa), tf.float32), tf.cast(mapa, tf.float32)


def _mapa_calor(modelo, x: np.ndarray, indice: int) -> np.ndarray:
    grad, mapa = _funcion(modelo)(tf.constant(x), tf.constant(indice, dtype=tf.int32))
    pesos = tf.reduce_mean(grad, axis=(1, 2), keepdims=True)
    cam = tf.nn.relu(tf.reduce_sum(pesos * mapa, axis=-1))[0].numpy()
    return cam / cam.max() if cam.max() > 0 else cam


def _colores(v: np.ndarray) -> np.ndarray:
    """Escala de color tipo 'jet' (azul -> verde -> amarillo -> rojo) sin matplotlib."""
    r = np.clip(1.5 - np.abs(4 * v - 3), 0, 1)
    g = np.clip(1.5 - np.abs(4 * v - 2), 0, 1)
    b = np.clip(1.5 - np.abs(4 * v - 1), 0, 1)
    return (np.stack([r, g, b], axis=-1) * 255).astype(np.uint8)


def calcular(modelo, imagen: Image.Image, indice: int, img_size=(224, 224)) -> str:
    """Devuelve la foto con el mapa Grad-CAM superpuesto, como data URI PNG en base64."""
    img = ImageOps.exif_transpose(imagen).convert("RGB")
    x = np.array(img.resize(tuple(img_size), Image.BILINEAR), dtype=np.float32)[None]
    cam = _mapa_calor(modelo, x, indice)

    img.thumbnail((TAM_MAX, TAM_MAX))
    cam_img = Image.fromarray((cam * 255).astype(np.uint8)).resize(img.size, Image.BILINEAR)
    calor = Image.fromarray(_colores(np.asarray(cam_img, dtype=np.float32) / 255))
    mezcla = Image.blend(img, calor, ALFA)

    buf = io.BytesIO()
    mezcla.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
