// Cliente de la API de AgroPapa AI (FastAPI en el Space de Hugging Face).
// Formatos verificados en /openapi.json del Space.

export const API_URL = (import.meta.env.VITE_API_URL || 'https://walkerrd-agropapa-ai.hf.space').replace(/\/$/, '')

export class ErrorApi extends Error {
  constructor(mensaje, estado) {
    super(mensaje)
    this.estado = estado
  }
}

async function pedir(ruta, opciones = {}, tiempoMaximoMs = 120000) {
  const control = new AbortController()
  const temporizador = setTimeout(() => control.abort(), tiempoMaximoMs)
  let respuesta
  try {
    respuesta = await fetch(`${API_URL}${ruta}`, { ...opciones, signal: control.signal })
  } catch (e) {
    if (e.name === 'AbortError') {
      throw new ErrorApi('El servidor tardó demasiado en responder. Inténtalo de nuevo.', 0)
    }
    throw new ErrorApi('No se pudo conectar con el servidor. Revisa tu conexión a internet.', 0)
  } finally {
    clearTimeout(temporizador)
  }
  let datos = null
  try {
    datos = await respuesta.json()
  } catch {
    // respuesta sin JSON (por ejemplo, el proxy de Hugging Face mientras el Space despierta)
  }
  if (!respuesta.ok) {
    const mensaje = datos?.error
      ? [datos.error, ...(datos.detalle || [])].join(' ')
      : `El servidor respondió con un error (${respuesta.status}).`
    throw new ErrorApi(mensaje, respuesta.status)
  }
  return datos
}

/** GET /salud: estado, versión y métricas de cada modelo. */
export function obtenerSalud(tiempoMaximoMs = 15000) {
  return pedir('/salud', {}, tiempoMaximoMs)
}

/** GET /clima: pronóstico de 4 días y riesgo de rancha. */
export function obtenerClima() {
  return pedir('/clima')
}

/** POST /texto, JSON { texto }. */
export function clasificarTexto(texto) {
  return pedir('/texto', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texto }),
  })
}

/** POST /imagen, multipart: archivo, gradcam. */
export function clasificarImagen(foto, gradcam = true) {
  const datos = new FormData()
  datos.append('archivo', foto)
  datos.append('gradcam', String(gradcam))
  return pedir('/imagen', { method: 'POST', body: datos })
}

/** POST /audio, multipart: archivo, modelo (tiny o small). */
export function transcribirAudio(audio, modelo = 'tiny') {
  const datos = new FormData()
  datos.append('archivo', audio, audio.name || nombreAudio(audio.type))
  datos.append('modelo', modelo)
  return pedir('/audio', { method: 'POST', body: datos }, 180000)
}

/** POST /diagnostico, multipart: foto (obligatoria), audio y texto opcionales, gradcam. */
export function diagnosticar({ foto, audio, texto, gradcam = true }) {
  const datos = new FormData()
  datos.append('foto', foto)
  if (audio) datos.append('audio', audio, audio.name || nombreAudio(audio.type))
  if (texto && texto.trim()) datos.append('texto', texto.trim())
  datos.append('gradcam', String(gradcam))
  return pedir('/diagnostico', { method: 'POST', body: datos }, 180000)
}

export function nombreAudio(tipo = '') {
  if (tipo.includes('mp4') || tipo.includes('aac')) return 'grabacion.m4a'
  if (tipo.includes('ogg')) return 'grabacion.ogg'
  if (tipo.includes('wav')) return 'grabacion.wav'
  return 'grabacion.webm'
}
