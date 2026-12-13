
# Módulo de serie temporal del sistema AgroPapa AI: pronóstico de 4 días y riesgo de rancha
import json, os, sys, datetime
import numpy as np
import pandas as pd
import tensorflow as tf

_DIR = os.path.dirname(os.path.abspath(__file__))
if _DIR not in sys.path:
    sys.path.insert(0, _DIR)
from riesgo_rancha import indice_rancha, nivel
_CFG = json.load(open(os.path.join(_DIR, 'config_serie.json'), encoding='utf-8'))
_MODELO = None
_RIESGO = None
_MIN = np.array(_CFG['scaler_min'], dtype='float32')
_MAX = np.array(_CFG['scaler_max'], dtype='float32')

def _modelo():
    global _MODELO
    if _MODELO is None:
        _MODELO = tf.keras.models.load_model(os.path.join(_DIR, 'modelo_serie.keras'), compile=False)
    return _MODELO

def _modelo_riesgo():
    global _RIESGO
    if _RIESGO is None:
        _RIESGO = tf.keras.models.load_model(os.path.join(_DIR, 'modelo_riesgo.keras'), compile=False)
    return _RIESGO

def clima_reciente(dias=75):
    # Descarga los últimos días de NASA POWER; si falla, usa el respaldo local
    try:
        import requests
        fin = datetime.date.today()
        ini = fin - datetime.timedelta(days=dias)
        url = ('https://power.larc.nasa.gov/api/temporal/daily/point'
               f"?parameters={','.join(_CFG['variables_power'])}&community=AG"
               f"&longitude={_CFG['lon']}&latitude={_CFG['lat']}&start={ini:%Y%m%d}&end={fin:%Y%m%d}&format=JSON")
        datos = requests.get(url, timeout=30).json()['properties']['parameter']
        df = pd.DataFrame(datos)
        df.index = pd.to_datetime(df.index, format='%Y%m%d')
        fuente = 'NASA POWER (en línea)'
    except Exception:
        df = pd.read_csv(os.path.join(_DIR, 'ultimos_dias.csv'), index_col=0, parse_dates=True)
        fuente = 'respaldo local (ultimos_dias.csv)'
    df = df.replace(-999.0, np.nan)
    while len(df) and df.iloc[-1].isna().any():
        df = df.iloc[:-1]
    df = df.asfreq('D').interpolate(limit_direction='both')
    return df, fuente

def _preparar(df):
    f = df.copy()
    f['PRECTOTCORR'] = np.log1p(f['PRECTOTCORR'].clip(lower=0))
    doy = f.index.dayofyear
    f['doy_sin'], f['doy_cos'] = np.sin(2 * np.pi * doy / 365.25), np.cos(2 * np.pi * doy / 365.25)
    x = f[_CFG['features']].values.astype('float32')
    return (x - _MIN) / np.where(_MAX - _MIN == 0, 1, _MAX - _MIN)

def predecir(df=None):
    # df opcional: DataFrame diario con las columnas de NASA POWER e índice de fechas
    fuente = 'datos entregados'
    if df is None:
        df, fuente = clima_reciente()
    w, h = _CFG['window'], _CFG['horizon']
    if len(df) < w:
        raise ValueError(f'Se necesitan al menos {w} días de clima')
    x = _preparar(df.iloc[-w:])[None]
    y = _modelo().predict(x, verbose=0)[0]
    idx = [_CFG['features'].index(t) for t in _CFG['targets']]
    y = y * (_MAX[idx] - _MIN[idx]) + _MIN[idx]
    jp = _CFG['targets'].index('PRECTOTCORR')
    y[:, jp] = np.clip(np.expm1(y[:, jp]), 0, None)
    t = {v: y[:, _CFG['targets'].index(v)] for v in _CFG['targets']}
    ind = indice_rancha(t['T2M_MIN'], t['T2M_MAX'], t['RH2M'], t['PRECTOTCORR'])
    niv_clima = nivel(ind)
    orden = _CFG['niveles']
    metodo = _CFG.get('riesgo_fuente', 'clima')
    if metodo == 'directo':
        pr = _modelo_riesgo().predict(x, verbose=0)[0]          # (4 días, 3 niveles)
        niv = [orden[int(k)] for k in pr.argmax(-1)]
    else:
        pr, niv = None, [str(v) for v in niv_clima]
    ultimo = df.index[-1]
    pron = []
    for k in range(h):
        d = {'fecha': (ultimo + pd.Timedelta(days=k + 1)).strftime('%Y-%m-%d'),
             't_min': round(float(t['T2M_MIN'][k]), 1), 't_max': round(float(t['T2M_MAX'][k]), 1),
             'humedad': round(float(t['RH2M'][k]), 1), 'lluvia': round(float(t['PRECTOTCORR'][k]), 1),
             'nivel': niv[k], 'indice_clima': float(ind[k]), 'nivel_por_clima': str(niv_clima[k])}
        if pr is not None:
            d['prob_nivel'] = {o: round(float(p), 3) for o, p in zip(orden, pr[k])}
        pron.append(d)
    return {'modulo': 'serie', 'fuente': fuente, 'ultimo_dia_observado': ultimo.strftime('%Y-%m-%d'),
            'metodo_riesgo': metodo, 'pronostico': pron,
            'riesgo_maximo': max((p['nivel'] for p in pron), key=orden.index)}
