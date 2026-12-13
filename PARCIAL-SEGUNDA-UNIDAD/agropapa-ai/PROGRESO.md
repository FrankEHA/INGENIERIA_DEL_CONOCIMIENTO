# Progreso de AgroPapa AI

*Última actualización: 12 de diciembre de 2026.*

## Fases

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Backend: rutas de los `predecir_*`, `servicios.py` y endpoints de cada módulo | **Hecha** |
| 2 | `fusion.py`, `recomendaciones.json`, pruebas y `POST /diagnostico` | **Hecha** |
| 3 | Gradio en `/gradio`, Dockerfile y prueba local con Docker | Pendiente |
| 4 | Frontend en React | Pendiente |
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

- **Fijar los umbrales del texto.** En `clases.json` siguen los provisionales: `umbral_papa` 0.5 y `min_terminos` 2. Se propuso 0.7 y 2, que dio 25 aciertos de dominio en 27 frases de prueba frente a 24 con 0.5.
- **Textos de otros cultivos que pasan como papa** ("el arroz tiene manchas en forma de rombo", "los mangos tienen manchas negras"). Los umbrales no lo resuelven. Opción en evaluación: una lista de nombres de otros cultivos.
- **El modelo de texto confunde clases:** acierta 8 de 13 frases de papa y confunde sobre todo rancha con tizón temprano.
- **Verificar `recomendaciones.json`** contra el INIA (hoja volante sobre la rancha; compendio de papa, 2002) y SENASA, y cambiar `verificado` a `true`.
- **`convertir_imagen.py`** (conversión de mixed_float16 a float32): no está escrito.
- **Quitar `sentence-transformers` de `requirements.txt`**, porque ya no se usa MiniLM.
- **Actualizar `AGENTS.md`** con las decisiones de hoy: audio de 2 minutos, TF-IDF en lugar de embeddings y que ya no se precarga MiniLM.
- **`tests/test_contratos.py`** (fase 5).

## Siguiente paso exacto

Empezar la **fase 3**:

1. Montar la interfaz Gradio en `/gradio`, dentro de `backend/app.py`, reutilizando `servicios.diagnosticar()`.
2. Escribir `backend/Dockerfile`: `python:3.13-slim`, ffmpeg, usuario no root, puerto 7860 y precarga de Whisper tiny en el build.
3. Escribir `backend/README.md` con el encabezado YAML de Hugging Face (`sdk: docker`, `app_port: 7860`).
4. Construir la imagen y probar `/diagnostico` con un audio `webm`, que en local no funciona sin ffmpeg.

## Cómo correr el backend en local

```
cd backend
.venv/Scripts/python -m uvicorn app:app --port 7860
```

La documentación interactiva queda en http://127.0.0.1:7860/docs. Las pruebas se corren con `.venv/Scripts/python -m pytest`.
