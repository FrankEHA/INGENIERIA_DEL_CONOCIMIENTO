import { useId, useRef, useState } from 'react'
import { useUrlObjeto } from '../useUrlObjeto'

const MAX_MB = 10
const TIPOS = ['image/jpeg', 'image/png', 'image/webp']

/** Foto de la hoja: arrastrar y soltar, elegir un archivo o (en celular) tomarla con la cámara. */
export default function SubirFoto({ foto, onCambio, etiqueta = 'Foto de la hoja' }) {
  const id = useId()
  const elegir = useRef(null)
  const camara = useRef(null)
  const [encima, setEncima] = useState(false)
  const [error, setError] = useState('')
  const vista = useUrlObjeto(foto)
  const [esTactil] = useState(() => window.matchMedia('(pointer: coarse)').matches)

  function aceptar(archivo) {
    if (!archivo) return
    if (!TIPOS.includes(archivo.type) && !archivo.type.startsWith('image/')) {
      setError('El archivo no es una imagen. Usa una foto JPG, PNG o WEBP.')
      return
    }
    if (archivo.size > MAX_MB * 1024 * 1024) {
      setError(`La foto pesa más de ${MAX_MB} MB.`)
      return
    }
    setError('')
    onCambio(archivo)
  }

  return (
    <div>
      <p id={`${id}-etiqueta`} className="mb-2 font-semibold text-tierra-900">
        {etiqueta} <span className="font-normal text-tierra-700">(obligatoria)</span>
      </p>
      <div
        onDragOver={(e) => { e.preventDefault(); setEncima(true) }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => { e.preventDefault(); setEncima(false); aceptar(e.dataTransfer.files?.[0]) }}
        className={`flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
          encima ? 'border-chacra-500 bg-chacra-50' : 'border-borde bg-lana/50'
        }`}
      >
        {vista ? (
          <img src={vista} alt="Vista previa de la foto elegida" className="max-h-64 rounded-xl object-contain" />
        ) : (
          <div className="py-4 text-tierra-700">
            <svg viewBox="0 0 48 48" className="mx-auto mb-2 h-10 w-10 text-chacra-500" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <rect x="6" y="11" width="36" height="28" rx="4" />
              <circle cx="24" cy="25" r="7" />
              <path d="M17 11l3-5h8l3 5" />
            </svg>
            <p className="hidden sm:block">Arrastra aquí una foto de la hoja afectada</p>
            <p className="text-sm">De cerca, con buena luz y una sola hoja.</p>
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className="boton boton-secundario" onClick={() => elegir.current?.click()} aria-describedby={`${id}-etiqueta`}>
            {foto ? 'Cambiar foto' : 'Elegir foto'}
          </button>
          {esTactil && (
            <button type="button" className="boton boton-secundario" onClick={() => camara.current?.click()}>
              Tomar foto con la cámara
            </button>
          )}
        </div>
        {foto && <p className="text-sm text-tierra-700">{foto.name}</p>}
      </div>
      <input ref={elegir} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true"
             onChange={(e) => { aceptar(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={camara} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true"
             onChange={(e) => { aceptar(e.target.files?.[0]); e.target.value = '' }} />
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-arcilla-700">{error}</p>}
    </div>
  )
}
