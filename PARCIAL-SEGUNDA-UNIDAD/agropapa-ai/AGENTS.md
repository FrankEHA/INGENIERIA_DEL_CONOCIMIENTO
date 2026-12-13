# AGENTS.md: AgroPapa AI (aplicación final)

## Contexto del proyecto

Trabajo final del curso **Ingeniería del Conocimiento (IS056B)**, UNCP, Ingeniería de Sistemas.
Línea B2: **Asistente Multimodal de Monitoreo Agrícola** para el cultivo de papa en el Valle del Mantaro (Junín, Perú).

Los cuatro modelos **ya están entrenados** en Google Colab y guardados en `backend/modelos/`. Este repositorio **no entrena nada**. Su objetivo es:

1. Una **API REST con FastAPI** que carga los 4 modelos y hace la **fusión tardía** (backend, desplegado en el Space de Hugging Face `WalkerRD/agropapa-ai` con SDK Gradio y ZeroGPU).
2. Una **interfaz Gradio sencilla** montada en la misma API (plan B para la defensa).
3. Una **página web en React** (frontend, desplegado en Vercel) que consume la API.
4. **MLOps**: pruebas automáticas del contrato de cada modelo, versiones fijadas y CI/CD con GitHub Actions.

Todo el texto visible para el usuario va **en español**. **No uses emojis** en la interfaz, en los títulos ni en la documentación. Para jerarquía visual usa negrita, cursiva y tamaños de letra.

## Estructura del repositorio

```
final-conocimiento/
├── AGENTS.md
├── PROGRESO.md                   estado de las fases, decisiones y siguiente paso
├── README.md
├── backend/                      (esto es lo que se sube al Space de Hugging Face)
│   ├── app.py                    FastAPI + Gradio montado en /gradio
│   ├── interfaz.py               interfaz Gradio (Diagnóstico integrado, Módulos, Acerca de)
│   ├── fusion.py                 lógica de fusión tardía (funciones puras, sin I/O)
│   ├── servicios.py              carga única de los 4 módulos al iniciar
│   ├── gradcam.py                Grad-CAM del modelo de imagen
│   ├── registro.py               registro JSONL de monitoreo (sin fotos ni audios)
│   ├── recomendaciones.json      recomendaciones por diagnóstico y riesgo, con fuente
│   ├── convertir_imagen.py       convierte el modelo de imagen de mixed_float16 a float32
│   ├── modelos/                  copiado desde Google Drive, NO modificar los pesos
│   │   ├── imagen/  serie/  texto/  audio/
│   ├── tests/
│   ├── packages.txt              paquetes del sistema del Space (ffmpeg)
│   ├── Dockerfile                alternativa en contenedor con CPU (solo en GitHub, no se sube al Space)
│   ├── requirements.txt          dependencias de la imagen Docker (versiones fijadas)
│   ├── requirements-dev.txt      más pytest y httpx
│   └── README.md                 con el encabezado YAML del Space (sdk: gradio, sdk_version, python_version 3.12.12, app_file: app.py)
├── frontend/                     Vite + React + Tailwind + Recharts
└── .github/workflows/            CI (pruebas) y CD (push al Space)
```

## Los cuatro módulos (ya existen en `backend/modelos/`)

Cada carpeta trae un `predecir_*.py`, un `metadata.json` y un `requirements.txt` generados en Colab. **Lee esos archivos antes de escribir código**: los nombres exactos de las clases están en los `clases.json` / `config_*.json`, no los supongas.

| Módulo | Modelo | Entrada | Salida esperada (verificar en el código) |
|---|---|---|---|
| Imagen | EfficientNetB0 (transfer learning, 224 px), entrenado con **mixed_float16**; el servidor usa la versión float32 (`modelo_imagen_f32.keras`) | foto de hoja | clase (sana / tizón temprano / tizón tardío) y probabilidades |
| Serie | GRU multivariado, ventana 60, horizonte 4 días (Tmin, Tmax, HR, precipitación) + índice de riesgo de rancha (`riesgo_rancha.py`) | descarga los datos de NASA POWER de Huayao; respaldo: `ultimos_dias.csv` | pronóstico de 4 días y nivel de riesgo |
| Texto | **TF-IDF + regresión logística** (`tfidf_lr.joblib`), decisión del equipo del 12/12/2026. El tipo, los umbrales y la lista de otros cultivos están en `texto/clases.json` | texto | clase entre las 3 de papa (rancha / tizón temprano-alternaria / buenas prácticas) con probabilidades renormalizadas, `en_dominio` y la salida original de 9 clases en `detalle` |
| Audio | Whisper (Hugging Face pipeline) + diccionario de correcciones (`correcciones.json`) + modelo de texto | archivo de voz | transcripción, transcripción corregida y la clase del texto |

Detalles importantes:
- `predecir_audio.py` importa `../texto/predecir_texto`: **mantén las carpetas como hermanas** o ajusta la importación con rutas relativas a `__file__`, nunca a rutas de Google Drive (`/content/drive/...`). Si algún `predecir_*.py` tiene rutas de Drive o de Colab, adáptalo para que use `Path(__file__).parent`.
- **No cargues `texto/modelo_bert/`** (BETO, unos 440 MB) ni el modelo de embeddings (MiniLM). Ya no se usan.
- **Texto en dominio** solo si: (a) la suma de probabilidades de las 3 clases de papa supera `umbral_papa` (0.7), (b) tiene al menos `min_terminos` (2) términos del vocabulario TF-IDF, sin contar palabras vacías, y (c) no nombra otro cultivo de `otros_cultivos` (arroz, mango, vid, uva, fresa, frutilla, arándano, cafeto, cafetal, cacao, maíz). "Café" no está en la lista porque se usa como color ("manchas cafés").
- Whisper por defecto: **`openai/whisper-tiny`**, con opción de `small` por parámetro. En CPU, small tarda de 10 a 20 s por audio y casi no mejora el resultado final. Duración máxima del audio: **2 minutos** (`audio/config_audio.json`).
- Los modelos se cargan **una sola vez** al iniciar el servidor (lifespan de FastAPI), nunca por petición.

## Conversión del modelo de imagen (hecha: `modelo_imagen_f32.keras`)

El modelo se guardó con política `mixed_float16`. En la CPU del servidor conviene float32. `convertir_imagen.py` debe:
1. Fijar la política global en `float32`.
2. Reconstruir la arquitectura (aumentación, preprocesado, base EfficientNetB0 envuelta como `tf.keras.Model(..., name='base')`, GAP, dropout y salida softmax) y copiar los pesos capa por capa con `set_weights`. **No renombres capas**: un intento previo falló porque cambió el nombre de la capa de normalización.
3. Verificar con imágenes de prueba que coincide con el original (concordancia de clase de al menos 99 % y diferencia máxima de probabilidad menor que 1e-2).
4. Guardarlo como `modelo_imagen_f32.keras` **solo si pasa la verificación**. Si falla, el servidor usa el original.

Nota: después de `set_weights` hay que llamar a `finalize_state()` en cada capa; si no, la capa Normalization de EfficientNet no aplica su media y varianza.

## Lógica de fusión (`fusion.py`)

Funciones puras, fáciles de probar:

1. **Espacio común de clases**: `tizon_tardio` (= rancha), `tizon_temprano` (= alternaria), `sana`. La clase de texto "buenas prácticas" se trata como **consulta**, no como síntoma.
2. **Combinación ponderada** de probabilidades: imagen con peso 0.7 y texto con 0.3 (constantes configurables arriba del archivo). Si el texto está fuera de dominio, se ignora y se informa como "fuera de tema".
3. **El clima modula el riesgo de propagación, no el diagnóstico.** Con riesgo alto o muy favorable y diagnóstico de tizón tardío, la alerta es "alta". Con foto sana y riesgo alto, el mensaje es preventivo: "por ahora no hay síntomas, pero vigila tu chacra los próximos días".
4. **Confianza por concordancia**: es alta si imagen y texto coinciden, media si hay una sola fuente y baja si se contradicen. En ese caso se pide otra foto más cercana.
5. La recomendación sale de `recomendaciones.json` y siempre incluye el campo `fuente`.

El resultado de `/diagnostico` es un JSON con: `diagnostico`, `confianza`, `riesgo_propagacion`, `mensaje`, `recomendacion`, `fuente`, `detalle` (las salidas crudas de cada módulo) y `versiones` (de `metadata.json`).

Casos de prueba obligatorios en `tests/test_fusion.py`: (a) las tres señales coinciden, (b) foto sana con clima de riesgo alto, (c) foto y texto se contradicen, (d) texto fuera de dominio, (e) solo foto, sin texto ni audio.

**`recomendaciones.json`**: crea la estructura y textos de borrador marcados con `"verificado": false`. **No inventes dosis ni nombres comerciales de fungicidas.** El equipo verificará cada texto contra las publicaciones del INIA (hoja volante sobre la rancha; compendio de papa, 2002) y SENASA.

## Endpoints de la API

| Método y ruta | Entrada | Salida |
|---|---|---|
| `GET /salud` | ninguna | estado y versión de cada modelo |
| `POST /imagen` | `multipart`: archivo de foto; `gradcam` opcional | clase, probabilidades y Grad-CAM opcional en base64 |
| `POST /texto` | JSON `{ "texto": "..." }` | clase, probabilidad y `en_dominio` |
| `POST /audio` | `multipart`: archivo de audio; `modelo` = tiny o small | transcripción, transcripción corregida y clase |
| `GET /clima` | ninguna | pronóstico de 4 días, nivel de riesgo y fuente de datos (NASA en vivo o respaldo) |
| `POST /diagnostico` | `multipart`: foto, y opcionalmente audio o texto | diagnóstico integrado (ver arriba) |

- Validar tamaño y tipo de archivo (foto de hasta 10 MB, audio de hasta 2 minutos). Los errores se devuelven en JSON y en español.
- **CORS** habilitado para el dominio de Vercel y `http://localhost:5173` (orígenes en una variable de entorno `ORIGENES_PERMITIDOS`).
- **No guardar fotos ni audios.** Solo un registro (CSV o JSONL) con fecha, clases, confianza y tiempos, como monitoreo básico.
- El audio del navegador llega en `webm`: `packages.txt` instala **ffmpeg** en el Space (y el Dockerfile, en el contenedor).

## Despliegue del backend (Hugging Face Spaces, SDK Gradio con ZeroGPU)

En la cuenta del equipo el SDK Docker es de pago, así que el Space usa el **SDK Gradio** con hardware **ZeroGPU**:

- README del Space: `sdk: gradio`, `sdk_version` fijo (la versión de Gradio de `requirements-dev.txt`), `python_version: "3.12.12"` (ZeroGPU solo admite 3.10.13 y 3.12.12) y `app_file: app.py`. Sin `app_port`.
- `app.py` importa `spaces` antes que torch y que Gradio, monta Gradio con `gr.mount_gradio_app(app, demo, path="/gradio")`, marca `app.zerogpu = True` y, en `__main__`, levanta uvicorn en el puerto 7860.
- ZeroGPU exige al menos una función `@spaces.GPU`: es la transcripción de Whisper (`servicios.transcribir_en_gpu`), que copia el modelo a `cuda` dentro de la función. Si falla o se agota la cuota, se transcribe en CPU. TensorFlow corre siempre en CPU (`tf.config.set_visible_devices([], "GPU")`).
- `requirements.txt` sin Gradio (lo instala `sdk_version`), con `spaces` sin versión fija (Hugging Face impone la suya), un torch admitido por ZeroGPU (2.13.0) y **`tensorflow-cpu`** (el paquete `tensorflow` de Linux llama a `cuInit` y el proceso que ZeroGPU crea con fork para `@spaces.GPU` cae con segfault). Todas las versiones deben tener paquetes para Python 3.12.
- Whisper (torch) se carga antes que TensorFlow. Fines de línea LF en todo (`* text=auto eol=lf`; `tests/test_archivos.py` lo comprueba, porque `upload_folder` sube los archivos tal cual).
- Subida con `HfApi().upload_folder(repo_id="WalkerRD/agropapa-ai", repo_type="space", ...)` desde Python (no usar el comando `hf`), sin `Dockerfile` ni `.dockerignore`.
- Los archivos binarios van con **git-lfs** (`*.keras`, `*.joblib` y las fotos de `modelos/`).

## Frontend (React, Vercel)

- Vite + React + Tailwind + Recharts. La URL del backend va en `VITE_API_URL` (plantilla en `frontend/.env.example`). `npm run capturas` prueba la página contra el Space y guarda capturas en `frontend/capturas/`.
- Páginas: **Inicio** (el problema de la rancha en el Valle del Mantaro y un botón para diagnosticar), **Diagnóstico** (foto por arrastre, grabación con el micrófono mediante MediaRecorder o texto escrito; resultados en tarjetas: diagnóstico y confianza, Grad-CAM junto a la foto, transcripción con las correcciones resaltadas, gráfico de 4 días con el nivel de riesgo, recomendación con su fuente), **Módulos** (cada modelo por separado, con sus métricas) y **Acerca de** (datasets con fuente y licencia, equipo, limitaciones y el aviso de que no reemplaza a un agrónomo).
- Al cargar, llama a `/salud`. Si tarda, muestra "Despertando el servidor, puede tardar hasta un minuto".
- Diseño limpio, sobrio y responsive (se probará en celular). Paleta inspirada en el campo andino, sin emojis.

## MLOps y CI/CD

- `tests/test_contratos.py`: verifica que cada `predecir_*` devuelve las claves y tipos esperados.
- `.github/workflows/ci.yml`: en cada push corre `pytest` (las pruebas de fusión sin modelos; las de contrato se pueden marcar como lentas).
- `.github/workflows/deploy.yml`: si las pruebas pasan en `main`, sube `backend/` al Space con el secreto `HF_TOKEN`.
- Las métricas que muestran `/salud` y la página "Módulos" se leen de los `metadata.json`, no se escriben a mano.

## Forma de trabajar

- Avanza **por fases** y detente al final de cada una para que el equipo revise:
  1. Backend: estructura, adaptación de rutas de los `predecir_*`, `servicios.py`, endpoints de cada módulo y prueba local.
  2. `fusion.py` + `recomendaciones.json` + pruebas + `/diagnostico`.
  3. Gradio en `/gradio` y despliegue en el Space (SDK Gradio con ZeroGPU).
  4. Frontend en React.
  5. CI/CD y README final.
- Antes de suponer el formato de un archivo de modelo, ábrelo e inspecciónalo.
- No modifiques los pesos de los modelos ni los `metadata.json` originales.
- Si algo no carga por versiones de librerías, informa del error exacto en vez de cambiar de modelo.
