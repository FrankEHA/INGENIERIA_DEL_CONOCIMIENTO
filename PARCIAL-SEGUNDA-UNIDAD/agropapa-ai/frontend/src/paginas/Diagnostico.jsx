import { useEffect, useRef, useState } from 'react'
import { diagnosticar } from '../api'
import GrabadorAudio from '../componentes/GrabadorAudio'
import Resultado, { Aviso } from '../componentes/Resultado'
import SubirFoto from '../componentes/SubirFoto'

const MAX_TEXTO = 2000

export default function Diagnostico() {
  const [foto, setFoto] = useState(null)
  const [audio, setAudio] = useState(null)
  const [texto, setTexto] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [resultado, setResultado] = useState(null)
  const [fotoResultado, setFotoResultado] = useState(null)
  const zonaResultado = useRef(null)

  useEffect(() => {
    document.title = 'Diagnóstico | AgroPapa AI'
  }, [])

  useEffect(() => {
    if (resultado) zonaResultado.current?.focus()
  }, [resultado])

  async function enviar(e) {
    e.preventDefault()
    if (!foto) {
      setError('Sube una foto de la hoja de papa para hacer el diagnóstico.')
      return
    }
    setError('')
    setCargando(true)
    try {
      const r = await diagnosticar({ foto, audio, texto })
      setFotoResultado(foto)
      setResultado(r)
    } catch (err) {
      setError(err.message)
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <h1 className="text-3xl font-semibold sm:text-4xl">Diagnóstico de la hoja</h1>
      <p className="mt-2 max-w-2xl text-tierra-700">
        Sube una foto de la hoja. Si quieres, cuéntanos con tu voz o por escrito lo que ves: el sistema combina las dos fuentes
        con el pronóstico del clima de los próximos días.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <form onSubmit={enviar} className="tarjeta h-fit space-y-6" noValidate aria-describedby={error ? 'error-diagnostico' : undefined}>
          <SubirFoto foto={foto} onCambio={setFoto} />

          <fieldset className="space-y-4">
            <legend className="font-semibold text-tierra-900">
              Describe lo que ves <span className="font-normal text-tierra-700">(opcional)</span>
            </legend>
            <GrabadorAudio audio={audio} onCambio={setAudio} />
            <div>
              <label htmlFor="texto" className="mb-1 block text-sm font-semibold text-tierra-900">O escríbelo</label>
              <textarea
                id="texto"
                rows={3}
                maxLength={MAX_TEXTO}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Por ejemplo: las hojas tienen manchas negras y una pelusilla blanca en el envés"
                className="w-full rounded-xl border border-borde bg-white px-3 py-2 text-tierra-900 placeholder:text-tierra-500 focus:border-chacra-500"
              />
              <p className="mt-1 text-right text-xs text-tierra-700">{texto.length} / {MAX_TEXTO}</p>
            </div>
          </fieldset>

          <button type="submit" className="boton boton-primario w-full" disabled={cargando}>
            {cargando ? (
              <>
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
                Analizando...
              </>
            ) : (
              'Diagnosticar'
            )}
          </button>
          <p className="sr-only" aria-live="polite">{cargando ? 'Analizando la foto, espera unos segundos.' : ''}</p>
          {error && (
            <div id="error-diagnostico" role="alert">
              <Aviso tono="arcilla" titulo="No se pudo hacer el diagnóstico">{error}</Aviso>
            </div>
          )}
        </form>

        <div ref={zonaResultado} tabIndex={-1} className="min-w-0 outline-none" aria-live="polite">
          {resultado ? (
            <Resultado r={resultado} foto={fotoResultado} />
          ) : (
            <div className="flex h-full min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-borde p-8 text-center text-tierra-700">
              <p className="font-serif text-xl text-chacra-900">Aquí aparecerá el resultado</p>
              <p className="mt-2 max-w-sm text-sm">
                Verás el diagnóstico con su confianza, las zonas de la hoja que más influyeron, el riesgo de rancha de los próximos
                cuatro días y qué hacer.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
