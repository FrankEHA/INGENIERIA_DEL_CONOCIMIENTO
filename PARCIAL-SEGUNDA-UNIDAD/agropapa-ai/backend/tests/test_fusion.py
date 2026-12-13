"""Pruebas de la fusión tardía (sin modelos): las salidas de los módulos se simulan con su forma real."""
import json
from pathlib import Path

import pytest

import fusion

RECS = json.loads((Path(__file__).resolve().parent.parent / "recomendaciones.json").read_text(encoding="utf-8"))


# ---------------------------------------------------------------- salidas simuladas

def salida_imagen(clase, p):
    resto = (1 - p) / 2
    probs = {c: (p if c == clase else resto) for c in ("sana", "tizon_tardio", "tizon_temprano")}
    return {"modulo": "imagen", "clase": clase, "probabilidad": p, "probabilidades": probs,
            "confiable": p >= 0.6, "clase_texto": None, "descripcion": ""}


def salida_texto(clase, p, en_dominio=True, es_papa=True):
    equivalencia = {"rancha_papa": "tizon_tardio", "tizon_temprano_papa": "tizon_temprano"}
    clases = ("buenas_practicas_papa", "rancha_papa", "tizon_temprano_papa")
    resto = (1 - p) / 2
    return {"modulo": "texto", "texto": "...", "clase": clase, "probabilidad": p,
            "probabilidades": {c: (p if c == clase else resto) for c in clases},
            "prob_papa": 0.9 if es_papa else 0.2, "terminos": ["hojas", "manchas"],
            "es_papa": es_papa, "en_dominio": en_dominio,
            "motivo_fuera_de_dominio": None if en_dominio else "fuera de tema",
            "es_consulta": clase == "buenas_practicas_papa", "clase_imagen": equivalencia.get(clase),
            "modelo": "TF-IDF + LR", "detalle": {}}


def salida_clima(nivel):
    return {"modulo": "serie", "fuente": "respaldo local (ultimos_dias.csv)", "riesgo_maximo": nivel,
            "pronostico": [{"nivel": nivel}] * 4}


CLAVES = {"diagnostico", "confianza", "riesgo_propagacion", "mensaje", "recomendacion", "fuente", "detalle", "versiones"}


# ---------------------------------------------------------------- los 5 casos obligatorios

def test_a_tres_senales_coinciden():
    r = fusion.fusionar(salida_imagen("tizon_tardio", 0.92), salida_texto("rancha_papa", 0.8),
                        salida_clima("muy_favorable"), RECS)
    assert CLAVES <= r.keys()
    assert r["diagnostico"] == "tizon_tardio"
    assert r["confianza"] == "alta"
    assert r["riesgo_propagacion"] == "alta"
    assert r["fuentes_usadas"] == ["imagen", "texto"]
    assert r["fuente"] and r["recomendacion"]["fuente"] == r["fuente"]


def test_b_foto_sana_clima_riesgo_alto():
    r = fusion.fusionar(salida_imagen("sana", 0.95), None, salida_clima("favorable"), RECS)
    assert r["diagnostico"] == "sana"
    assert r["riesgo_propagacion"] == "media"
    assert "por ahora no hay síntomas, pero vigila tu chacra los próximos días" in r["mensaje"].lower()
    assert r["recomendacion"]["titulo"].startswith("Sin síntomas, pero")


def test_c_foto_y_texto_se_contradicen():
    r = fusion.fusionar(salida_imagen("sana", 0.9), salida_texto("rancha_papa", 0.85),
                        salida_clima("poco_favorable"), RECS)
    assert r["confianza"] == "baja"
    assert "otra foto más cercana" in r["mensaje"]
    # la imagen pesa 0.7: domina el diagnóstico aunque el texto diga rancha
    assert r["diagnostico"] == "sana"
    assert r["estado_texto"] == fusion.TEXTO_USADO


def test_d_texto_fuera_de_dominio():
    texto = salida_texto("rancha_papa", 0.6, en_dominio=False, es_papa=False)
    r = fusion.fusionar(salida_imagen("tizon_temprano", 0.88), texto, salida_clima("poco_favorable"), RECS)
    assert r["estado_texto"] == fusion.TEXTO_FUERA
    assert r["fuentes_usadas"] == ["imagen"]
    assert r["confianza"] == "media"
    assert r["diagnostico"] == "tizon_temprano"
    assert "fuera de tema" in r["mensaje"]
    assert r["probabilidades"]["tizon_temprano"] == pytest.approx(0.88, abs=1e-4)   # el texto no influye
    assert r["detalle"]["texto"] is texto                                             # pero se informa


def test_e_solo_foto():
    r = fusion.fusionar(salida_imagen("tizon_tardio", 0.75), None, salida_clima("poco_favorable"), RECS)
    assert r["diagnostico"] == "tizon_tardio"
    assert r["confianza"] == "media"
    assert r["riesgo_propagacion"] == "media"
    assert r["estado_texto"] == fusion.TEXTO_AUSENTE
    assert r["detalle"]["texto"] is None and r["detalle"]["audio"] is None


# ---------------------------------------------------------------- reglas adicionales

def test_pesos_de_la_combinacion():
    p_img = {"tizon_tardio": 0.4, "tizon_temprano": 0.5, "sana": 0.1}
    p_txt = {"tizon_tardio": 1.0, "tizon_temprano": 0.0, "sana": 0.0}
    p = fusion.combinar(p_img, p_txt)
    assert p["tizon_tardio"] == pytest.approx(0.7 * 0.4 + 0.3 * 1.0)
    assert sum(p.values()) == pytest.approx(1.0, abs=1e-3)


def test_texto_puede_cambiar_un_diagnostico_dudoso():
    r = fusion.fusionar(salida_imagen("tizon_temprano", 0.45), salida_texto("rancha_papa", 0.9),
                        salida_clima("favorable"), RECS)
    assert r["diagnostico"] == "tizon_tardio"
    assert r["confianza"] == "baja"


def test_consulta_no_es_sintoma():
    r = fusion.fusionar(salida_imagen("sana", 0.9), salida_texto("buenas_practicas_papa", 0.8),
                        salida_clima("poco_favorable"), RECS)
    assert r["estado_texto"] == fusion.TEXTO_CONSULTA
    assert r["fuentes_usadas"] == ["imagen"]
    assert r["confianza"] == "media"
    assert r["recomendacion"]["titulo"].startswith("Buenas prácticas")


def test_sin_clima():
    r = fusion.fusionar(salida_imagen("tizon_tardio", 0.9), None, None, RECS)
    assert r["riesgo_clima"] is None
    assert r["riesgo_propagacion"] == "media"
    assert "No se pudo consultar" in r["mensaje"]


def test_sin_fuentes_validas():
    with pytest.raises(ValueError):
        fusion.fusionar(None, salida_texto("rancha_papa", 0.6, en_dominio=False), None, RECS)


@pytest.mark.parametrize("diag", fusion.CLASES)
@pytest.mark.parametrize("nivel", ["poco_favorable", "favorable", "muy_favorable", None])
def test_toda_recomendacion_tiene_fuente_y_es_borrador(diag, nivel):
    rec = fusion.elegir_recomendacion(RECS, diag, nivel, fusion.TEXTO_AUSENTE)
    assert rec["fuente"] and rec["texto"] and rec["acciones"]
    assert rec["verificado"] is False
