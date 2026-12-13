"""Reglas de dominio del módulo de texto (TF-IDF + LR, liviano: no necesita TensorFlow ni torch)."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "modelos" / "texto"))
import predecir_texto as pt  # noqa: E402


def test_umbrales_de_clases_json():
    assert pt.UMBRAL_PAPA == 0.7
    assert pt.MIN_TERMINOS == 2


def test_manchas_cafes_sigue_en_dominio():
    """'café' como color no debe activar la regla de otros cultivos."""
    r = pt.predecir("manchas cafés con anillos concéntricos en las hojas de abajo")
    assert r["otro_cultivo"] is None
    assert r["en_dominio"] is True
    assert r["clase"] == "tizon_temprano_papa"


@pytest.mark.parametrize("frase, cultivo", [
    ("El arroz tiene manchas en forma de rombo en las hojas", "arroz"),
    ("Los mangos tienen manchas negras hundidas en la fruta", "mango"),
    ("Las uvas tienen un polvo blanco como ceniza", "uva"),
    ("La vid tiene oídio", "vid"),
    ("Las frutillas se pudren con moho gris", "frutilla"),
    ("Mis arándanos tienen moho gris", "arándano"),
    ("El cafetal tiene roya en las hojas", "cafetal"),
    ("Los maíces tienen manchas en las hojas", "maíz"),
])
def test_otros_cultivos_fuera_de_dominio(frase, cultivo):
    r = pt.predecir(frase)
    assert r["otro_cultivo"] == cultivo
    assert r["en_dominio"] is False and r["es_papa"] is False
    assert cultivo in r["motivo_fuera_de_dominio"]


@pytest.mark.parametrize("frase", ["Hola", "hola qué tal", "Gracias por la ayuda", "Quiero saber el precio del dólar hoy"])
def test_saludos_y_temas_ajenos_fuera_de_dominio(frase):
    assert pt.predecir(frase)["en_dominio"] is False


def test_salida_de_papa():
    r = pt.predecir("Hay una pelusilla blanca en el envés de las hojas de mi papa")
    assert r["en_dominio"] is True and r["clase"] == "rancha_papa" and r["clase_imagen"] == "tizon_tardio"
    assert set(r["probabilidades"]) == set(pt.CLASES_PAPA)
    assert sum(r["probabilidades"].values()) == pytest.approx(1, abs=1e-3)
    assert len(r["detalle"]["probabilidades"]) == 9
