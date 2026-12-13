# Progreso de AgroPapa AI

*Última actualización: 13 de diciembre de 2026 (tarde).*

## Fases

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Backend: rutas de los `predecir_*`, `servicios.py` y endpoints de cada módulo | **Hecha** |
| 2 | `fusion.py`, `recomendaciones.json`, pruebas y `POST /diagnostico` | **Hecha** |
| 3 | Gradio en `/gradio` y despliegue en el Space | **Hecha**: https://walkerrd-agropapa-ai.hf.space (SDK Gradio con ZeroGPU) |
| 4 | Frontend en React | **Hecha** (en local contra el Space; falta publicarlo en Vercel) |
| 5 | CI/CD y README final | Pendiente |

### Fase 1

- `backend/servicios.py` carga los 4 módulos una sola vez al iniciar. Si uno falla, guarda el error exacto, `/salud` muestra el estado "degradado" y su endpoint responde 503.
- `backend/app.py` ofrece `/salud`, `/imagen` (con Grad-CAM opcional), `/texto`, `/audio` y `/clima`. Los errores se devuelven en JSON y en español, y el CORS se configura con `ORIGENES_PERMITIDOS`.
- `backend/gradcam.py` reproduce exactamente las probabilidades del modelo y tarda 0.3 s por foto.
- `backend/registro.py` escribe un registro JSONL. No guarda fotos, audios ni el texto del usuario.
- `backend/requirements.txt` fija las versiones: Python 3.13, TensorFlow 2.21.0, Keras 3.15.1, transformers 5.24.1, scikit-learn 1.6.1 y torch 2.14.1 para CPU.
- Ningún `predecir_*` usaba rutas de Google Drive o Colab. Cambios hechos:
  - `predecir_serie.py`: importa `riesgo_rancha` con una ruta relativa al archivo.
  - `predecir_audio.py`: Whisper elegible por parámetro y nuevo formato de `correcciones.json`.
  - `predecir_imagen.py`: usa `modelo_imagen_f32.keras` si existe.
  - `predecir_texto.py`: nueva regla de dominio (ver más abajo).

### Fase 2

- `backend/fusion.py`: funciones puras. Pesos 0.7 para la imagen y 0.3 para el texto. El clima modula el riesgo, no el diagnóstico, y la confianza depende de la concordancia entre imagen y texto.
- `backend/recomendaciones.json`: borradores con `"verificado": false`, sin dosis ni nombres comerciales.
- `POST /diagnostico`: recibe la foto y, opcionalmente, texto y audio, y opcionalmente Grad-CAM.
- `backend/tests/test_fusion.py`: los 5 casos obligatorios y reglas adicionales. Resultado: 22 pruebas pasan.

### Fase 3

- `backend/interfaz.py`: Gradio en `/gradio` con 3 pestañas (Diagnóstico integrado, Módulos y Acerca de). La raíz `/` redirige a `/gradio/`.
- `backend/Dockerfile`: `python:3.13-slim`, ffmpeg, usuario 1000 no root, puerto 7860 y Whisper tiny precargado en el build. Se agregó `.dockerignore`.
- `backend/README.md`: encabezado YAML del Space (`sdk: docker`, `app_port: 7860`).
- `.gitattributes` (raíz y `backend/`): git-lfs para `*.keras`, `*.joblib`, otros binarios y las fotos de `modelos/` (Hugging Face rechaza binarios fuera de LFS).
- `backend/convertir_imagen.py`: pasó la verificación (60 imágenes, 100 % de concordancia, diferencia máxima 6.3e-3). Generó `modelo_imagen_f32.keras` (49 MB), que el servidor usa automáticamente.
- Probado sin Docker: las dependencias fijadas se resuelven para Linux con Python 3.13, y un audio webm/opus funciona con ffmpeg.

### Despliegue en Hugging Face (13 de diciembre, tarde)

- Space `WalkerRD/agropapa-ai` con **SDK Gradio y ZeroGPU** (en esta cuenta el SDK Docker es de pago). Python 3.12.12, Gradio 6.33.0 (`sdk_version`), torch 2.13.0 y `tensorflow-cpu` 2.21.0; ffmpeg por `packages.txt`.
- Solo la transcripción de Whisper usa la GPU (`servicios.transcribir_en_gpu`, `@spaces.GPU`, 20 s); si falla o se agota la cuota, se transcribe en CPU y la respuesta lo indica en `aviso`.
- Medido en el Space: foto con Grad-CAM, unos 250 ms; foto y audio webm de 10 s, de 1.3 a 1.7 s. Whisper tarda 435 ms en GPU (1.45 s la primera vez) y de 540 a 650 ms en CPU.
- Las peticiones sin identificar usan la cuota anónima de ZeroGPU (2 minutos al día); con la cuota agotada, el audio va a CPU.
- Los cuatro intentos de despliegue: (1) `packages.txt` con CRLF, (2) segfault al cargar torch después de TensorFlow, (3) RUNNING, pero la GPU caía porque `tensorflow` llamaba a `cuInit` antes del fork, (4) `tensorflow-cpu`: RUNNING y audio en GPU.
- **Commit de respaldo del Space** (la última versión que funcionaba antes de `tensorflow-cpu`, con audio en CPU): `5a2721e6f3a424d324652c08dfeff31605787478`. En GitHub: `95a8585`.
- `Dockerfile` y `.dockerignore` siguen en GitHub como alternativa con CPU, pero no se suben al Space.

### Audio en CPU por defecto (13 de diciembre, noche)

- `WHISPER_EN_GPU` (por defecto "0"): Whisper se ejecuta en CPU (unos 560 ms en el Space); solo con "1" se intenta la función `@spaces.GPU`, que sigue definida porque ZeroGPU la exige. Space `d1249f8`.
- Variable `ORIGENES_PERMITIDOS` definida en el Space (`http://localhost:5173`); hay que agregar el dominio de Vercel.

### Fase 4: frontend (`frontend/`)

- Vite 8, React 19, Tailwind 4, Recharts 3 y React Router 7. `VITE_API_URL` en `.env.example`; el `.env` real está en `.gitignore`.
- Páginas: Inicio (el problema y el riesgo de rancha de la semana en vivo), Diagnóstico (foto por arrastre, elección o cámara; grabación con MediaRecorder hasta 2 minutos; texto; resultado en tarjetas), Módulos (métricas de `/salud` y una prueba de cada modelo) y Acerca de.
- Probado contra el Space: diagnóstico solo con foto, con foto y audio grabado, con foto y texto, y con confianza baja. También el aviso de servidor dormido, el teclado y el ancho de celular. Capturas en `frontend/capturas/` (`npm run capturas`).

## Decisiones del 13 de diciembre

1. Umbrales del texto: `umbral_papa` = 0.7 y `min_terminos` = 2.
2. Lista de otros cultivos como regla de fuera de dominio: arroz, mango, vid, uva, fresa, frutilla, arándano, cafeto, cafetal, cacao y maíz, también en plural. "Café" no está en la lista porque se usa como color. Con esto, las 27 frases de prueba se clasifican bien en dominio.
3. Se quitó `sentence-transformers`. Las dependencias de prueba pasaron a `requirements-dev.txt`.

## Decisiones del 12 de diciembre

1. **Modelo de texto: TF-IDF + LR**, en lugar de embeddings. Tiene mejor F1 macro en test (0.78) y no confunde "manchas cafés con anillos concéntricos" con roya del café.
2. **Regla de dominio del texto:** el texto está en dominio si la suma de probabilidades de las 3 clases de papa supera `umbral_papa` y tiene al menos `min_terminos` términos del vocabulario TF-IDF, sin contar palabras vacías. La clase final es la de mayor probabilidad entre las 3 de papa, renormalizadas. La salida de 9 clases queda en `detalle`.
3. **Metadatos corregidos en la copia del repositorio**, cada uno con un campo `corregido`:
   - `texto/metadata.json`: modelo desplegado TF-IDF + LR, con sus métricas. El reporte por clase anterior era de BETO y se renombró a `reporte_test_beto`.
   - `serie/metadata.json`: ventana de 60 días.
4. **Audio:** Whisper tiny por defecto y un máximo de 2 minutos (`config_audio.json`).
5. **`correcciones.json` versión 2:** se agregó la regla `\bemb[eé]s\b` → envés. El archivo ahora tiene el formato `{"version", "reglas"}`.
6. **Archivos borrados:** `modelo_imagen_entrenamiento.keras` (era un duplicado) y los `__pycache__`. Los dos están en `.gitignore`.
7. **Riesgo de propagación:** se considera clima de riesgo alto cuando el nivel es `favorable` o `muy_favorable`.

## Pendiente

- **Publicar el frontend en Vercel** y agregar su dominio a `ORIGENES_PERMITIDOS` del Space.
- **Métrica de audio en `/salud`:** `servicios.metricas()` elige la fila de la tabla voz-a-clase de "Embeddings + LR" (el `metadata.json` de audio guarda ese modelo); debe usar el modelo de texto desplegado (TF-IDF + LR, F1 0.686 con correcciones). Es un cambio de una línea, pero requiere subir el Space.
- **"El café tiene polvo anaranjado"** queda fuera de dominio solo porque su probabilidad (0.70) no supera el umbral 0.7. Está en el límite.
- **El modelo de texto confunde rancha con tizón temprano:** acierta 8 de 13 frases de papa.
- **Verificar `recomendaciones.json`** contra el INIA y SENASA, y cambiar `verificado` a `true`.
- **Completar el equipo** en "Acerca de" (`frontend/src/paginas/AcercaDe.jsx` y `backend/interfaz.py`).
- **Docker:** el `Dockerfile` (alternativa con CPU) nunca se construyó, porque Docker no está instalado en esta máquina.
- **Fase 5:** `tests/test_contratos.py` y CI/CD. GitHub Actions solo lee `.github/workflows/` en la raíz del repositorio de GitHub.

## Siguiente paso exacto

1. Publicar `frontend/` en Vercel (directorio raíz `frontend`, variable `VITE_API_URL`) y agregar su dominio a `ORIGENES_PERMITIDOS` en el Space.
2. **Fase 5:** pruebas de contrato, CI con GitHub Actions y README final.

## Cómo correr el backend en local

```
cd backend
.venv/Scripts/python app.py
```

La documentación interactiva queda en http://127.0.0.1:7860/docs. Las pruebas se corren con `.venv/Scripts/python -m pytest`.
