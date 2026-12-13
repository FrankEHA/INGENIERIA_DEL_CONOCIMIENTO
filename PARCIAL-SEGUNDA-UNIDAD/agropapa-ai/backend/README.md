---
title: AgroPapa AI
colorFrom: green
colorTo: yellow
sdk: gradio
sdk_version: 6.33.0
python_version: "3.12.12"
app_file: app.py
pinned: false
short_description: Monitoreo multimodal de la rancha de la papa en el Mantaro
---

# AgroPapa AI

Asistente multimodal de monitoreo agrícola para el cultivo de papa en el Valle del Mantaro (Junín, Perú).
Trabajo final del curso **Ingeniería del Conocimiento (IS056B)**, UNCP, Ingeniería de Sistemas.

Combina cuatro modelos con **fusión tardía**:

| Módulo | Modelo | Entrada |
|---|---|---|
| Imagen | EfficientNetB0 (transfer learning, 224 px), convertido a float32 | foto de la hoja |
| Serie | GRU (ventana de 60 días, horizonte de 4) e índice de riesgo de rancha | clima de NASA POWER en Huayao |
| Texto | TF-IDF + regresión logística | descripción escrita |
| Audio | Whisper tiny (o small) en ZeroGPU, con respaldo en CPU, + diccionario de correcciones + modelo de texto | nota de voz de hasta 2 minutos |

## Uso

- **Interfaz:** `/gradio` (la raíz redirige allí).
- **API:** documentación interactiva en `/docs`.

| Método y ruta | Entrada | Salida |
|---|---|---|
| `GET /salud` | ninguna | estado, versión y métricas de cada modelo |
| `POST /imagen` | `archivo` (foto), `gradcam` opcional | clase, probabilidades y Grad-CAM en base64 |
| `POST /texto` | JSON `{"texto": "..."}` | clase, probabilidad y `en_dominio` |
| `POST /audio` | `archivo` (audio), `modelo` = tiny o small | transcripción, transcripción corregida y clase |
| `GET /clima` | ninguna | pronóstico de 4 días, nivel de riesgo y fuente de datos |
| `POST /diagnostico` | `foto` y, opcionalmente, `texto` y `audio` | diagnóstico integrado |

Las fotos y los audios no se guardan. Solo se registra la fecha, las clases, la confianza y los tiempos.

## Ejecución local

```
pip install -r requirements-dev.txt
python app.py
```

Whisper se ejecuta en CPU (unos 600 ms por audio en el Space). Con la variable `WHISPER_EN_GPU=1`
se intenta la GPU de ZeroGPU (`@spaces.GPU`) y, si falla o se agota la cuota, se vuelve a la CPU. Los demás modelos corren siempre en CPU. El `Dockerfile` del
repositorio de GitHub permite correr lo mismo en un contenedor con CPU.

Variables de entorno opcionales: `ORIGENES_PERMITIDOS` (orígenes de CORS separados por comas),
`CLIMA_CACHE_S` (segundos que se guarda el pronóstico), `PRECARGAR_WHISPER_SMALL=1` y `WHISPER_EN_GPU=1`.

*Esta herramienta es un apoyo académico y no reemplaza la visita de un agrónomo.*
