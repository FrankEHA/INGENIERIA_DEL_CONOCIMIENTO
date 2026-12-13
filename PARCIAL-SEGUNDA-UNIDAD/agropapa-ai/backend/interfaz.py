"""Interfaz Gradio de AgroPapa AI (plan B para la defensa), montada en /gradio.

Tres pestañas: Diagnóstico integrado, Módulos y Acerca de. Llama a servicios.py directamente,
así que usa los mismos modelos ya cargados por la API.
"""
from __future__ import annotations

import base64
import difflib
import html
import io
from pathlib import Path

import gradio as gr
from PIL import Image

import servicios
from servicios import EntradaInvalida, ModuloNoDisponible

MUESTRAS = sorted(str(p) for p in (servicios.DIR_MODELOS / "imagen" / "muestras").iterdir())

NOMBRES_CLASE = {
    "tizon_tardio": "Tizón tardío (rancha)", "tizon_temprano": "Tizón temprano (alternaria)", "sana": "Hoja sana",
    "rancha_papa": "Rancha", "tizon_temprano_papa": "Tizón temprano (alternaria)",
    "buenas_practicas_papa": "Consulta de buenas prácticas",
}
NOMBRES_NIVEL = {"poco_favorable": "Poco favorable", "favorable": "Favorable", "muy_favorable": "Muy favorable", None: "Sin datos"}

AVISO = ("*Esta herramienta es un apoyo académico y **no reemplaza la visita de un agrónomo**. "
         "Las recomendaciones están en revisión contra publicaciones del INIA y SENASA.*")


# ---------------------------------------------------------------- utilidades

def _leer(ruta: str | None) -> bytes | None:
    return Path(ruta).read_bytes() if ruta else None


def _llamar(funcion, *args):
    try:
        return funcion(*args)
    except (EntradaInvalida, ModuloNoDisponible) as e:
        raise gr.Error(str(e))


def _imagen_de_data_uri(uri: str | None):
    if not uri:
        return None
    return Image.open(io.BytesIO(base64.b64decode(uri.split(",", 1)[1])))


def _porcentaje(p: float) -> str:
    return f"{p * 100:.0f} %"


def _resaltar_correcciones(original: str, corregida: str) -> str:
    """Marca en negrita las palabras que cambió el diccionario de correcciones."""
    a, b = original.split(), corregida.split()
    partes = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(a=a, b=b).get_opcodes():
        palabras = " ".join(html.escape(w) for w in b[j1:j2])
        if not palabras:
            continue
        partes.append(f"**{palabras}**" if op != "equal" else palabras)
    return " ".join(partes)


def _tabla_clima(clima: dict | None) -> list[list]:
    if not clima:
        return []
    return [[d["fecha"], d["t_min"], d["t_max"], d["humedad"], d["lluvia"], NOMBRES_NIVEL.get(d["nivel"], d["nivel"])]
            for d in clima["pronostico"]]


COLUMNAS_CLIMA = ["Fecha", "T. mín. (°C)", "T. máx. (°C)", "Humedad (%)", "Lluvia (mm)", "Riesgo de rancha"]


def _texto_md(t: dict | None) -> str:
    if not t:
        return ""
    if t["en_dominio"]:
        return (f"**Texto:** {NOMBRES_CLASE.get(t['clase'], t['clase'])} ({_porcentaje(t['probabilidad'])}). "
                f"Términos reconocidos: *{', '.join(t['terminos'])}*.")
    return f"**Texto:** fuera de tema, no se usó ({t['motivo_fuera_de_dominio']})."


def _audio_md(a: dict | None) -> str:
    if not a:
        return ""
    return (f"**Transcripción** ({a['modelo_whisper'].split('/')[-1]}, {a['duracion_s']} s), "
            f"con las correcciones en negrita:\n\n> {_resaltar_correcciones(a['transcripcion'], a['transcripcion_corregida'])}")


# ---------------------------------------------------------------- pestaña 1: diagnóstico integrado

def diagnosticar(foto, texto, audio, modelo, con_gradcam):
    if not foto:
        raise gr.Error("Sube una foto de la hoja de papa.")
    r = _llamar(servicios.diagnosticar, _leer(foto), texto, _leer(audio), modelo, bool(con_gradcam))
    rec = r["recomendacion"]
    resumen = "\n".join([
        f"## {NOMBRES_CLASE[r['diagnostico']]}",
        f"**Confianza:** {r['confianza']}  |  **Riesgo de propagación:** {r['riesgo_propagacion']}  |  "
        f"**Clima de los próximos 4 días:** {NOMBRES_NIVEL.get(r['riesgo_clima'], r['riesgo_clima'])}",
        "",
        r["mensaje"],
        "",
        "Probabilidades combinadas: " + ", ".join(f"{NOMBRES_CLASE[c]} {_porcentaje(p)}" for c, p in r["probabilidades"].items()),
        "",
        _texto_md(r["detalle"]["texto"]),
    ])
    recomendacion = "\n".join([
        f"### {rec['titulo']}", rec["texto"], "",
        *[f"- {a}" for a in rec["acciones"]], "",
        f"*Fuente: {r['fuente']}*" + ("" if rec.get("verificado") else " (texto en revisión)"),
        "", AVISO,
    ])
    return (resumen, _imagen_de_data_uri(r["detalle"]["imagen"].get("gradcam")), _audio_md(r["detalle"]["audio"]),
            _tabla_clima(r["detalle"]["clima"]), recomendacion, r)


def _pestana_diagnostico():
    with gr.Row():
        with gr.Column(scale=1):
            foto = gr.Image(type="filepath", label="Foto de la hoja", sources=["upload", "webcam"], height=300)
            texto = gr.Textbox(label="Describe lo que ves (opcional)", lines=3,
                               placeholder="Por ejemplo: las hojas tienen manchas negras y una pelusilla blanca en el envés")
            audio = gr.Audio(sources=["microphone", "upload"], type="filepath", label="O cuéntalo con tu voz (opcional, hasta 2 minutos)")
            with gr.Row():
                modelo = gr.Radio(["tiny", "small"], value="tiny", label="Modelo de voz (Whisper)")
                gradcam = gr.Checkbox(value=True, label="Mostrar dónde mira el modelo (Grad-CAM)")
            boton = gr.Button("Diagnosticar", variant="primary")
            gr.Examples(examples=[[m] for m in MUESTRAS], inputs=[foto], label="Fotos de ejemplo")
        with gr.Column(scale=1):
            resumen = gr.Markdown()
            mapa = gr.Image(label="Grad-CAM: zonas que más influyeron", interactive=False, height=300)
            transcripcion = gr.Markdown()
            clima = gr.Dataframe(headers=COLUMNAS_CLIMA, label="Pronóstico de 4 días en Huayao", interactive=False)
            recomendacion = gr.Markdown()
            with gr.Accordion("Respuesta completa (JSON)", open=False):
                detalle = gr.JSON()
    boton.click(diagnosticar, [foto, texto, audio, modelo, gradcam],
                [resumen, mapa, transcripcion, clima, recomendacion, detalle])


# ---------------------------------------------------------------- pestaña 2: módulos

def modulo_imagen(foto):
    if not foto:
        raise gr.Error("Sube una foto de la hoja de papa.")
    r = _llamar(servicios.predecir_imagen, _leer(foto), True)
    etiquetas = {NOMBRES_CLASE[c]: p for c, p in r["probabilidades"].items()}
    return etiquetas, _imagen_de_data_uri(r.get("gradcam")), f"{r['descripcion']}. Tiempo: {r['tiempo_ms']} ms."


def modulo_texto(texto):
    r = _llamar(servicios.predecir_texto, texto)
    etiquetas = {NOMBRES_CLASE.get(c, c): p for c, p in r["probabilidades"].items()}
    return etiquetas, _texto_md(r) + f"\n\nProbabilidad de que trate sobre la papa: {_porcentaje(r['prob_papa'])}.", r


def modulo_audio(audio, modelo):
    if not audio:
        raise gr.Error("Graba o sube un audio.")
    r = _llamar(servicios.predecir_audio, _leer(audio), modelo)
    return _audio_md(r) + "\n\n" + _texto_md(r.get("texto")) + f"\n\nTiempo: {r['tiempo_ms']} ms.", r


def modulo_clima():
    r = _llamar(servicios.obtener_clima)
    md = (f"**Riesgo máximo de rancha en los próximos 4 días:** {NOMBRES_NIVEL.get(r['riesgo_maximo'])}. "
          f"Fuente de los datos: {r['fuente']} (último día observado: {r['ultimo_dia_observado']}).")
    return md, _tabla_clima(r)


def _metricas_md() -> str:
    m = servicios.metricas()
    im, se, te, au = m["imagen"], m["serie"], m["texto"], m["audio"]
    filas_serie = "\n".join(f"| {v} | {d['MAE']} | {d['R2']} |" for v, d in se["test"].items())
    whisper = "\n".join(f"| {w['modelo']} | {w['WER relativo (%)']} |" for w in au["whisper"])
    return f"""
### Métricas (leídas de los metadata.json)

**Imagen, {im['modelo']}.** Exactitud en test {_porcentaje(im['test']['accuracy'])}, F1 macro {im['test']['f1_macro']}.
En fotos externas de Cajamarca la exactitud baja a {_porcentaje(im['externo_cajamarca']['accuracy'])} ({im['externo_cajamarca']['n']} fotos).

**Serie temporal, {se['modelo']}.** Error en test por variable:

| Variable | MAE | R² |
|---|---|---|
{filas_serie}

Riesgo de rancha (método {se['metodo_riesgo']}): exactitud {se['riesgo']['Exactitud']}, F1 macro {se['riesgo']['F1 macro']}.

**Texto, {te['modelo']}.** F1 macro en test {te['test']['Test F1 macro']}, exactitud {te['test']['Test accuracy']}.
Fuera de dominio si la probabilidad de papa no supera {te['umbral_papa']}, si tiene menos de {te['min_terminos']} términos conocidos o si nombra otro cultivo.

**Audio.** Error de transcripción (WER) relativo a whisper-large-v3-turbo:

| Modelo | WER relativo (%) |
|---|---|
{whisper}
"""


def _pestana_modulos():
    with gr.Tab("Imagen"):
        with gr.Row():
            foto = gr.Image(type="filepath", label="Foto de la hoja", height=280)
            with gr.Column():
                etiquetas = gr.Label(label="Clase", num_top_classes=3)
                mapa = gr.Image(label="Grad-CAM", interactive=False, height=280)
                info = gr.Markdown()
        gr.Examples(examples=[[m] for m in MUESTRAS], inputs=[foto], label="Fotos de ejemplo")
        gr.Button("Clasificar foto", variant="primary").click(modulo_imagen, [foto], [etiquetas, mapa, info])
    with gr.Tab("Texto"):
        texto = gr.Textbox(label="Texto", lines=3)
        gr.Examples(examples=[["Hay una pelusilla blanca en el envés de las hojas de mi papa"],
                              ["manchas cafés con anillos concéntricos en las hojas de abajo"],
                              ["Cuándo debo hacer el aporque de la papa"],
                              ["El arroz tiene manchas en forma de rombo"]], inputs=[texto], label="Ejemplos")
        etiquetas_t, info_t = gr.Label(label="Clase (entre las 3 de papa)"), gr.Markdown()
        with gr.Accordion("Salida completa (JSON)", open=False):
            json_t = gr.JSON()
        gr.Button("Clasificar texto", variant="primary").click(modulo_texto, [texto], [etiquetas_t, info_t, json_t])
    with gr.Tab("Audio"):
        audio = gr.Audio(sources=["microphone", "upload"], type="filepath", label="Nota de voz (hasta 2 minutos)")
        modelo = gr.Radio(["tiny", "small"], value="tiny", label="Modelo de voz (Whisper)")
        info_a = gr.Markdown()
        with gr.Accordion("Salida completa (JSON)", open=False):
            json_a = gr.JSON()
        gr.Button("Transcribir y clasificar", variant="primary").click(modulo_audio, [audio, modelo], [info_a, json_a])
    with gr.Tab("Clima"):
        info_c = gr.Markdown()
        tabla = gr.Dataframe(headers=COLUMNAS_CLIMA, interactive=False)
        gr.Button("Consultar pronóstico", variant="primary").click(modulo_clima, [], [info_c, tabla])
    with gr.Tab("Métricas"):
        gr.Markdown(_metricas_md())


# ---------------------------------------------------------------- pestaña 3: acerca de

def _acerca_md() -> str:
    md = servicios.METADATA
    return f"""
## AgroPapa AI

Asistente multimodal de monitoreo de la papa en el Valle del Mantaro (Junín, Perú). Combina una foto de la hoja,
una descripción escrita o hablada y el pronóstico del clima para estimar el riesgo de **rancha** (tizón tardío).

Trabajo final del curso **Ingeniería del Conocimiento (IS056B)**, Universidad Nacional del Centro del Perú,
Ingeniería de Sistemas.

### Datos

- **Imágenes:** {md['imagen']['dataset']['principal']}. Prueba externa: {md['imagen']['dataset']['externo']}.
- **Clima:** {md['serie']['dataset']['fuente']}, estación de Huayao ({md['serie']['dataset']['periodo']}).
- **Texto:** {md['texto']['dataset']['descripcion']}.
- **Audio:** {md['audio']['dataset']['fuente']}.

### Equipo

*Por completar.*

### Limitaciones

- El modelo de imagen se entrenó con fotos de otro país; con fotos de Cajamarca su exactitud baja a cerca del 62 %.
- El pronóstico del clima tiene errores de 1 a 3 °C y casi no predice la cantidad de lluvia.
- El modelo de texto acierta alrededor de 3 de cada 4 textos y puede confundir rancha con tizón temprano.
- Las recomendaciones son borradores en revisión contra publicaciones del INIA y SENASA.

{AVISO}
"""


# ---------------------------------------------------------------- armado

TEMA = gr.themes.Soft(primary_hue="green", secondary_hue="amber", neutral_hue="stone")


def crear() -> gr.Blocks:
    with gr.Blocks(title="AgroPapa AI") as demo:
        gr.Markdown("# AgroPapa AI\n*Monitoreo de la rancha de la papa en el Valle del Mantaro*")
        with gr.Tab("Diagnóstico integrado"):
            _pestana_diagnostico()
        with gr.Tab("Módulos"):
            _pestana_modulos()
        with gr.Tab("Acerca de"):
            gr.Markdown(_acerca_md())
    return demo
