
# Módulo de texto del sistema AgroPapa AI: clasifica un texto (escrito o transcrito del audio)
import json, os, re, unicodedata
import numpy as np
import joblib

_DIR = os.path.dirname(os.path.abspath(__file__))
_INFO = json.load(open(os.path.join(_DIR, 'clases.json'), encoding='utf-8'))
CLASES = _INFO['clases']
_CACHE = {}

def _probabilidades(textos, tipo):
    if tipo == 'tfidf':
        m = _CACHE.setdefault('tfidf', joblib.load(os.path.join(_DIR, 'tfidf_lr.joblib')))
        return m.predict_proba(textos)
    if tipo == 'embeddings':
        if 'emb' not in _CACHE:
            from sentence_transformers import SentenceTransformer
            _CACHE['emb'] = (SentenceTransformer(_INFO['modelo_embeddings']), joblib.load(os.path.join(_DIR, 'modelo_embeddings_lr.joblib')))
        enc, clf = _CACHE['emb']
        return clf.predict_proba(enc.encode(textos, normalize_embeddings=True))
    if tipo == 'bilstm':
        import tensorflow as tf
        m = _CACHE.setdefault('bilstm', tf.keras.models.load_model(os.path.join(_DIR, 'modelo_bilstm.keras')))
        return m.predict(tf.constant(textos), verbose=0)
    if tipo == 'beto':
        import torch
        from transformers import AutoTokenizer, AutoModelForSequenceClassification
        if 'beto' not in _CACHE:
            ruta = os.path.join(_DIR, 'modelo_bert')
            _CACHE['beto'] = (AutoTokenizer.from_pretrained(ruta), AutoModelForSequenceClassification.from_pretrained(ruta).eval())
        tok, mod = _CACHE['beto']
        with torch.no_grad():
            enc = tok(textos, truncation=True, max_length=_INFO['bert_max_len'], padding=True, return_tensors='pt')
            return torch.softmax(mod(**enc).logits, -1).numpy()
    raise ValueError(tipo)

CLASES_PAPA = [c for c in CLASES if c in _INFO['clases_papa']]
UMBRAL_PAPA = _INFO['umbral_papa']
MIN_TERMINOS = _INFO['min_terminos']
# Palabras vacías (sin tildes, como las deja el TfidfVectorizer con strip_accents='unicode'):
# están en el vocabulario pero no indican de qué trata el texto, así que no cuentan como términos.
PALABRAS_VACIAS = set('''
a al algo alguien como con cual cuando de del desde donde el ella ellas ellos en entre era es esa ese eso esta
estan estas este esto estos fue ha hace hay la las le les lo los mas me mi mis muy ni no nos o otra otro para pero
por porque que se ser si sin sobre son su sus tal tambien te tiene tienen todo tu un una uno unos unas usted y ya yo
'''.split())


def _normalizar(texto):
    """Minúsculas y sin tildes, igual que el TfidfVectorizer."""
    return ''.join(ch for ch in unicodedata.normalize('NFKD', texto.lower()) if not unicodedata.combining(ch))


def _formas(palabra):
    """Singular y plurales de un nombre de cultivo: mango/mangos, vid/vides, maíz/maíces."""
    w = _normalizar(palabra)
    formas = {w, w + 's', w + 'es'}
    if w.endswith('z'):
        formas.add(w[:-1] + 'ces')
    return formas


# Nombres de otros cultivos: si el texto nombra uno, queda fuera de dominio ("café" no, porque es también un color).
_OTROS_CULTIVOS = {forma: cultivo for cultivo in _INFO.get('otros_cultivos', []) for forma in _formas(cultivo)}


def otro_cultivo(texto):
    """Devuelve el primer cultivo distinto de la papa que nombra el texto, o None."""
    for palabra in re.findall(r'\w+', _normalizar(texto)):
        if palabra in _OTROS_CULTIVOS:
            return _OTROS_CULTIVOS[palabra]
    return None


def terminos(texto):
    """Términos del texto presentes en el vocabulario del TfidfVectorizer (unigramas, sin palabras vacías)."""
    vec = _CACHE.setdefault('tfidf', joblib.load(os.path.join(_DIR, 'tfidf_lr.joblib'))).steps[0][1]
    return sorted({t for t in vec.build_analyzer()(texto)
                   if ' ' not in t and t in vec.vocabulary_ and t not in PALABRAS_VACIAS})


def predecir(texto, tipo=None):
    tipo = tipo or _INFO['tipo_modelo']
    respaldo = False
    try:
        p = _probabilidades([texto], tipo)[0]
    except Exception:            # si el modelo principal no carga, se usa el respaldo TF-IDF
        tipo, p, respaldo = 'tfidf', _probabilidades([texto], 'tfidf')[0], True
    k = int(np.argmax(p))

    # La clase final se elige solo entre las 3 clases de papa, con probabilidades renormalizadas.
    p9 = dict(zip(CLASES, (float(v) for v in p)))
    prob_papa = sum(p9[c] for c in CLASES_PAPA)
    p3 = {c: p9[c] / prob_papa if prob_papa > 0 else 1 / len(CLASES_PAPA) for c in CLASES_PAPA}
    clase = max(p3, key=p3.get)
    terms = terminos(texto)
    cultivo = otro_cultivo(texto)
    es_papa = prob_papa > UMBRAL_PAPA and cultivo is None
    if cultivo:
        motivo = f'el texto habla de otro cultivo ({cultivo}), no de la papa'
    elif not es_papa:
        motivo = f'la probabilidad de que trate sobre la papa ({prob_papa:.2f}) no supera el umbral ({UMBRAL_PAPA})'
    elif len(terms) < MIN_TERMINOS:
        motivo = f'tiene {len(terms)} término(s) conocido(s) por el modelo y se necesitan al menos {MIN_TERMINOS}'
    else:
        motivo = None
    return {
        'modulo': 'texto', 'texto': texto, 'clase': clase, 'probabilidad': round(p3[clase], 4),
        'probabilidades': {c: round(v, 4) for c, v in p3.items()},
        'prob_papa': round(prob_papa, 4), 'terminos': terms, 'otro_cultivo': cultivo, 'es_papa': es_papa,
        'en_dominio': motivo is None, 'motivo_fuera_de_dominio': motivo,
        'es_consulta': clase == 'buenas_practicas_papa',
        'clase_imagen': _INFO['equivalencia_imagen'].get(clase),
        'umbral_papa': UMBRAL_PAPA, 'min_terminos': MIN_TERMINOS,
        'modelo': 'TF-IDF + LR (respaldo)' if respaldo else {'tfidf': 'TF-IDF + LR', 'embeddings': 'Embeddings + LR',
                                                              'bilstm': 'BiLSTM', 'beto': 'BETO (fine-tuning)'}[tipo],
        'detalle': {'clase': CLASES[k], 'probabilidad': round(float(p[k]), 4),
                    'probabilidades': {c: round(v, 4) for c, v in p9.items()}},
    }
