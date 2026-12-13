import { useEffect, useRef, useState } from 'react'
import { nombreAudio } from '../api'
import { useUrlObjeto } from '../useUrlObjeto'

const LIMITE_S = 120 // el servidor acepta hasta 2 minutos

function formato(s) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

function tipoSoportado() {
  if (typeof MediaRecorder === 'undefined') return null
  const tipos = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  return tipos.find((t) => MediaRecorder.isTypeSupported?.(t)) || ''
}

/** Graba una nota de voz con MediaRecorder, con temporizador y límite de 2 minutos. */
export default function GrabadorAudio({ audio, onCambio }) {
  const [estado, setEstado] = useState('inactivo') // inactivo | pidiendo | grabando
  const [segundos, setSegundos] = useState(0)
  const [error, setError] = useState('')
  const url = useUrlObjeto(audio)
  const grabadora = useRef(null)
  const trozos = useRef([])
  const reloj = useRef(null)
  const inicio = useRef(0)
  const soportado = typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && tipoSoportado() !== null

  useEffect(() => () => detener(true), []) // eslint-disable-line react-hooks/exhaustive-deps

  async function grabar() {
    setError('')
    setEstado('pidiendo')
    let flujo
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      setEstado('inactivo')
      setError('No se pudo usar el micrófono. Revisa el permiso del navegador o escribe lo que ves.')
      return
    }
    const tipo = tipoSoportado()
    const rec = new MediaRecorder(flujo, tipo ? { mimeType: tipo } : undefined)
    trozos.current = []
    rec.ondataavailable = (e) => e.data.size && trozos.current.push(e.data)
    rec.onstop = () => {
      flujo.getTracks().forEach((t) => t.stop())
      const tipoFinal = rec.mimeType || tipo || 'audio/webm'
      const blob = new Blob(trozos.current, { type: tipoFinal })
      if (blob.size > 0) onCambio(new File([blob], nombreAudio(tipoFinal), { type: tipoFinal }))
    }
    grabadora.current = rec
    rec.start(250)
    inicio.current = Date.now()
    setSegundos(0)
    setEstado('grabando')
    reloj.current = setInterval(() => {
      const s = (Date.now() - inicio.current) / 1000
      setSegundos(s)
      if (s >= LIMITE_S) detener()
    }, 200)
  }

  function detener(silencioso = false) {
    clearInterval(reloj.current)
    if (grabadora.current?.state === 'recording') grabadora.current.stop()
    grabadora.current = null
    if (!silencioso) setEstado('inactivo')
  }

  if (!soportado) {
    return <p className="text-sm text-tierra-700">Este navegador no permite grabar audio. Puedes escribir lo que ves.</p>
  }

  const restante = Math.max(0, LIMITE_S - segundos)
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        {estado === 'grabando' ? (
          <button type="button" onClick={() => detener()} className="boton bg-arcilla-700 text-white hover:bg-arcilla-500">
            <span className="inline-block h-3 w-3 rounded-sm bg-white" aria-hidden="true" />
            Detener grabación
          </button>
        ) : (
          <button type="button" onClick={grabar} disabled={estado === 'pidiendo'} className="boton boton-secundario">
            <span className="inline-block h-3 w-3 rounded-full bg-arcilla-500" aria-hidden="true" />
            {audio ? 'Grabar de nuevo' : 'Grabar nota de voz'}
          </button>
        )}
        {audio && estado !== 'grabando' && (
          <button type="button" onClick={() => onCambio(null)} className="text-sm font-semibold text-arcilla-700 underline underline-offset-4">
            Borrar grabación
          </button>
        )}
      </div>

      {estado === 'grabando' && (
        <div className="mt-3" role="timer" aria-live="off">
          <div className="flex justify-between text-sm">
            <span className="flex items-center gap-2 font-semibold text-arcilla-700">
              <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-arcilla-500" aria-hidden="true" />
              Grabando {formato(segundos)}
            </span>
            <span className="text-tierra-700">quedan {formato(restante)}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-lana" aria-hidden="true">
            <div className="h-full rounded-full bg-arcilla-500" style={{ width: `${(segundos / LIMITE_S) * 100}%` }} />
          </div>
          <p className="sr-only" aria-live="polite">Grabando. Límite de 2 minutos.</p>
        </div>
      )}

      {url && estado !== 'grabando' && (
        <div className="mt-3">
          <audio controls src={url} className="w-full max-w-md" aria-label="Escuchar la grabación" />
        </div>
      )}
      <p className="mt-2 text-xs text-tierra-700">Cuenta qué ves en las hojas y desde cuándo. Máximo 2 minutos.</p>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-arcilla-700">{error}</p>}
    </div>
  )
}
