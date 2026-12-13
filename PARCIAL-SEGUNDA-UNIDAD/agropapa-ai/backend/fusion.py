"""Fusión tardía de AgroPapa AI: funciones puras, sin entrada ni salida de archivos.

Reglas (AGENTS.md):
1. Espacio común de clases: tizon_tardio (= rancha), tizon_temprano (= alternaria), sana.
   La clase de texto "buenas prácticas" es una consulta, no un síntoma.
2. Combinación ponderada de probabilidades (imagen 0.7, texto 0.3). El texto fuera de dominio se ignora.
3. El clima modula el riesgo de propagación, no el diagnóstico.
4. Confianza por concordancia: alta si imagen y texto coinciden, media con una sola fuente,
   baja si se contradicen (se pide otra foto más cercana).
5. La recomendación sale de recomendaciones.json y siempre incluye su fuente.
"""
from __future__ import annotations

# ---------------------------------------------------------------- constantes configurables

PESO_IMAGEN = 0.7
PESO_TEXTO = 0.3
CLASES = ("tizon_tardio", "tizon_temprano", "sana")
NIVELES_CLIMA_ALTO = ("favorable", "muy_favorable")   # niveles del módulo de serie que cuentan como riesgo alto

NOMBRES = {
    "tizon_tardio": "tizón tardío (rancha)",
    "tizon_temprano": "tizón temprano (alternaria)",
    "sana": "hoja sana",
}

# Estado del texto dentro de la fusión
TEXTO_USADO = "usado"
TEXTO_CONSULTA = "consulta"
TEXTO_FUERA = "fuera_de_tema"
TEXTO_AUSENTE = "ausente"


# ---------------------------------------------------------------- piezas

def estado_texto(texto: dict | None) -> str:
    """Decide si la salida del módulo de texto entra en la fusión como síntoma."""
    if not texto:
        return TEXTO_AUSENTE
    if not (texto.get("es_papa") and texto.get("en_dominio")):
        return TEXTO_FUERA
    if texto.get("clase_imagen") is None:          # buenas prácticas: consulta, no síntoma
        return TEXTO_CONSULTA
    return TEXTO_USADO


def distribucion_texto(texto: dict) -> dict:
    """Lleva las probabilidades del texto al espacio común (solo las clases con síntoma).

    El texto que describe síntomas no aporta evidencia de "sana": esa clase recibe 0.
    """
    p_tardio = float(texto["probabilidades"].get("rancha_papa", 0.0))
    p_temprano = float(texto["probabilidades"].get("tizon_temprano_papa", 0.0))
    total = p_tardio + p_temprano
    if total <= 0:
        destino = texto["clase_imagen"]
        return {c: float(c == destino) for c in CLASES}
    return {"tizon_tardio": p_tardio / total, "tizon_temprano": p_temprano / total, "sana": 0.0}


def combinar(p_imagen: dict | None, p_texto: dict | None,
             peso_imagen: float = PESO_IMAGEN, peso_texto: float = PESO_TEXTO) -> dict:
    """Promedio ponderado; si falta una fuente, la otra se usa sola. Resultado normalizado."""
    fuentes = [(p, w) for p, w in ((p_imagen, peso_imagen), (p_texto, peso_texto)) if p]
    if not fuentes:
        raise ValueError("Se necesita al menos la imagen o un texto dentro del dominio.")
    suma_pesos = sum(w for _, w in fuentes)
    return {c: round(sum(float(p.get(c, 0.0)) * w for p, w in fuentes) / suma_pesos, 4) for c in CLASES}


def confianza(clase_imagen: str | None, clase_texto: str | None) -> str:
    if clase_imagen and clase_texto:
        return "alta" if clase_imagen == clase_texto else "baja"
    return "media"


def nivel_clima(clima: dict | None) -> str | None:
    """Nivel de riesgo del módulo de serie (el peor de los 4 días) o None si no hay clima."""
    return clima.get("riesgo_maximo") if clima else None


def riesgo_propagacion(diagnostico: str, nivel: str | None) -> str:
    alto = nivel in NIVELES_CLIMA_ALTO
    if diagnostico == "tizon_tardio":
        return "alta" if alto else "media"
    if diagnostico == "tizon_temprano":
        return "media" if alto else "baja"
    return "media" if alto else "baja"                 # sana: con clima de riesgo, mensaje preventivo


def construir_mensaje(diagnostico: str, nivel: str | None, conf: str, est_texto: str) -> str:
    alto = nivel in NIVELES_CLIMA_ALTO
    if diagnostico == "tizon_tardio":
        partes = ["Se detectó tizón tardío (rancha)."]
        partes.append("El clima de los próximos días favorece su propagación: actúa cuanto antes."
                      if alto else "El clima de los próximos días es poco favorable para su avance, pero conviene actuar.")
    elif diagnostico == "tizon_temprano":
        partes = ["Se detectó tizón temprano (alternaria)."]
        if alto:
            partes.append("Además, el clima de los próximos días favorece la rancha: vigila tu chacra.")
    else:
        partes = (["Por ahora no hay síntomas, pero vigila tu chacra los próximos días: el clima favorece la rancha."]
                  if alto else ["No se observan síntomas y el clima de los próximos días es poco favorable para la rancha."])
    if nivel is None:
        partes.append("No se pudo consultar el pronóstico del clima.")
    if conf == "baja":
        partes.append("La foto y la descripción no coinciden: toma otra foto más cercana de la hoja afectada, con buena luz.")
    if est_texto == TEXTO_FUERA:
        partes.append("Tu texto parece fuera de tema, así que no se usó en el diagnóstico.")
    elif est_texto == TEXTO_CONSULTA:
        partes.append("Tu mensaje es una consulta de manejo del cultivo, no una descripción de síntomas.")
    return " ".join(partes)


def elegir_recomendacion(recomendaciones: dict, diagnostico: str, nivel: str | None, est_texto: str) -> dict:
    """Busca la recomendación por diagnóstico y riesgo. Siempre devuelve el campo 'fuente'."""
    tabla = recomendaciones["recomendaciones"]
    if diagnostico == "sana" and est_texto == TEXTO_CONSULTA:
        rec = tabla["consulta_buenas_practicas"]
    else:
        rec = tabla[diagnostico]["alto" if nivel in NIVELES_CLIMA_ALTO else "bajo"]
    if not rec.get("fuente"):
        raise ValueError(f"La recomendación de '{diagnostico}' no tiene fuente.")
    return dict(rec)


# ---------------------------------------------------------------- fusión completa

def fusionar(imagen: dict | None, texto: dict | None, clima: dict | None, recomendaciones: dict,
             audio: dict | None = None, versiones: dict | None = None) -> dict:
    """Combina las salidas crudas de los módulos en el diagnóstico integrado de /diagnostico."""
    est = estado_texto(texto)
    p_img = {c: float(imagen["probabilidades"][c]) for c in CLASES} if imagen else None
    p_txt = distribucion_texto(texto) if est == TEXTO_USADO else None
    if p_img is None and p_txt is None:
        raise ValueError("Se necesita una foto o un texto que describa síntomas en la papa.")

    probs = combinar(p_img, p_txt)
    diagnostico = max(probs, key=probs.get)
    clase_img = imagen["clase"] if imagen else None
    clase_txt = texto["clase_imagen"] if est == TEXTO_USADO else None
    conf = confianza(clase_img, clase_txt)
    nivel = nivel_clima(clima)
    rec = elegir_recomendacion(recomendaciones, diagnostico, nivel, est)

    return {
        "diagnostico": diagnostico,
        "diagnostico_nombre": NOMBRES[diagnostico],
        "confianza": conf,
        "riesgo_propagacion": riesgo_propagacion(diagnostico, nivel),
        "riesgo_clima": nivel,
        "mensaje": construir_mensaje(diagnostico, nivel, conf, est),
        "recomendacion": rec,
        "fuente": rec["fuente"],
        "probabilidades": probs,
        "fuentes_usadas": [f for f, p in (("imagen", p_img), ("texto", p_txt)) if p],
        "estado_texto": est,
        "pesos": {"imagen": PESO_IMAGEN, "texto": PESO_TEXTO},
        "detalle": {"imagen": imagen, "texto": texto, "audio": audio, "clima": clima},
        "versiones": versiones or {},
    }
