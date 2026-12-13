# AgroPapa AI en un contenedor con CPU (alternativa al Space ZeroGPU de Hugging Face).
FROM python:3.13-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    TF_CPP_MIN_LOG_LEVEL=2 \
    GRADIO_ANALYTICS_ENABLED=False

# ffmpeg: el audio del navegador llega en webm/opus
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# Hugging Face Spaces ejecuta el contenedor con el usuario 1000 (no root)
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    HF_HOME=/home/user/.cache/huggingface
WORKDIR /home/user/app

COPY --chown=user requirements.txt .
# torch para CPU (sin los binarios de CUDA) y Gradio, que en el Space instala Hugging Face
RUN pip install --user torch==2.13.0 --index-url https://download.pytorch.org/whl/cpu \
    && pip install --user -r requirements.txt gradio==6.33.0

# Precarga de Whisper tiny durante el build: la primera petición de audio no espera la descarga
RUN python -c "from transformers import pipeline; pipeline('automatic-speech-recognition', model='openai/whisper-tiny')"

COPY --chown=user . .

EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860"]
