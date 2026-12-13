
# Módulo de audio del sistema AgroPapa AI: transcribe la nota de voz con Whisper y la clasifica
import json, os, sys, tempfile
import numpy as np

_DIR = os.path.dirname(os.path.abspath(__file__))
_CFG = json.load(open(os.path.join(_DIR, 'config_audio.json'), encoding='utf-8'))
_ASR = {}          # un pipeline por modelo de Whisper, cargado una sola vez
import re
_RUTA_CORR = os.path.join(_DIR, 'correcciones.json')
_CORR = json.load(open(_RUTA_CORR, encoding='utf-8')) if os.path.exists(_RUTA_CORR) else []
if isinstance(_CORR, list):          # formato v1: lista de reglas sin versión
    _CORR = {'version': 1, 'reglas': _CORR}
VERSION_CORRECCIONES = _CORR['version']
_REGLAS = [(re.compile(c['patron'], re.IGNORECASE), c['reemplazo']) for c in _CORR['reglas']]

def corregir(texto):
    # Corrige términos técnicos que Whisper suele transcribir mal (racha -> rancha, fitóftora -> phytophthora...)
    for patron, reemplazo in _REGLAS:
        texto = patron.sub(reemplazo, texto)
    return texto

def crear_pipeline(modelo, device='cpu', **extra):
    # modelo: id de Hugging Face o un modelo ya cargado (con tokenizer y feature_extractor en extra)
    import torch
    from transformers import pipeline
    kw = dict(model=modelo, device=device, chunk_length_s=_CFG['chunk_s'], **extra)
    try:
        return pipeline('automatic-speech-recognition', dtype=torch.float32, **kw)
    except TypeError:
        return pipeline('automatic-speech-recognition', torch_dtype=torch.float32, **kw)

def _asr(modelo=None):
    # En el servidor Whisper se carga siempre en CPU. La GPU (ZeroGPU) solo se usa dentro de una
    # función @spaces.GPU, que recibe su propio pipeline por el parámetro asr de transcribir().
    modelo = modelo or _CFG['whisper_despliegue']
    if modelo not in _ASR:
        _ASR[modelo] = crear_pipeline(modelo)
    return _ASR[modelo]

def _cargar(audio):
    import librosa
    sr = _CFG['sample_rate']
    if isinstance(audio, np.ndarray):
        return audio.astype(np.float32)
    if isinstance(audio, (bytes, bytearray)):
        with tempfile.NamedTemporaryFile(suffix='.audio', delete=False) as f:
            f.write(audio); ruta = f.name
        y, _ = librosa.load(ruta, sr=sr, mono=True, duration=_CFG['duracion_max_s']); os.remove(ruta)
        return y
    y, _ = librosa.load(audio, sr=sr, mono=True, duration=_CFG['duracion_max_s'])
    return y

def transcribir(audio, modelo=None, asr=None):
    y = _cargar(audio)
    salida = (asr or _asr(modelo))({'raw': y, 'sampling_rate': _CFG['sample_rate']},
                    generate_kwargs={'language': _CFG['idioma'], 'task': 'transcribe'})
    return salida['text'].strip(), round(len(y) / _CFG['sample_rate'], 1)

def predecir(audio, modelo=None, transcripcion=None):
    # modelo: id de Whisper en Hugging Face; por defecto el de config_audio.json
    # transcripcion: (texto, duración en s) ya calculada, por ejemplo en GPU; si falta, se transcribe en CPU
    modelo = modelo or _CFG['whisper_despliegue']
    texto, duracion = transcripcion or transcribir(audio, modelo)
    texto_clasificar = corregir(texto) if _CFG.get('usar_correcciones') else texto
    r = {'modulo': 'audio', 'transcripcion': texto, 'transcripcion_corregida': texto_clasificar, 'duracion_s': duracion,
         'modelo_whisper': modelo}
    ruta_texto = os.path.join(_DIR, '..', 'texto')
    if texto and os.path.exists(os.path.join(ruta_texto, 'predecir_texto.py')):
        if ruta_texto not in sys.path:
            sys.path.insert(0, ruta_texto)
        import predecir_texto
        r['texto'] = predecir_texto.predecir(texto_clasificar)
    return r
