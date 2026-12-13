
# Índice agroclimático simplificado de riesgo de rancha (Phytophthora infestans) con datos diarios.
# Criterios: umbral de humedad de los periodos de Smith / Blitecast (90 %), rango de temperatura de
# Wallin (7.2-26.6 °C), penalización por heladas y mojado foliar por lluvia.
import numpy as np

UMBRALES = {'favorable': 0.50, 'muy_favorable': 0.75}   # mismas categorías que el SENAMHI

def _rampa(x, x0, x1):
    return np.clip((np.asarray(x, dtype=float) - x0) / (x1 - x0), 0, 1)

def indice_rancha(t_min, t_max, humedad, lluvia):
    t_med = (np.asarray(t_min, dtype=float) + np.asarray(t_max, dtype=float)) / 2
    temp = np.minimum(_rampa(t_med, 3, 7), 1 - _rampa(t_med, 22, 27))
    hum = _rampa(humedad, 70, 90)
    llu = _rampa(lluvia, 0, 5)
    ind = temp * (0.6 * hum + 0.4 * llu)
    ind = np.where(np.asarray(t_min, dtype=float) < 0, ind * 0.5, ind)
    return np.round(ind, 3)

def nivel(indice):
    indice = np.asarray(indice, dtype=float)
    return np.where(indice >= UMBRALES['muy_favorable'], 'muy_favorable',
                    np.where(indice >= UMBRALES['favorable'], 'favorable', 'poco_favorable'))
