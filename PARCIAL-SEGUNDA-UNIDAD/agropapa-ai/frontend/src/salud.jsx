import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { obtenerSalud } from './api'

// Estado del servidor: 'cargando' -> 'listo', o 'despertando' si tarda más de 3 s
// (el Space de Hugging Face se duerme sin uso), con reintentos hasta 'error'.
const ContextoSalud = createContext(null)

const AVISO_MS = 3000
const REINTENTO_MS = 5000
const LIMITE_MS = 120000

export function ProveedorSalud({ children }) {
  const [estado, setEstado] = useState('cargando')
  const [salud, setSalud] = useState(null)
  const [intentos, setIntentos] = useState(0)
  const activo = useRef(true)

  const consultar = useCallback(async () => {
    activo.current = true
    setEstado('cargando')
    setIntentos(0)
    const inicio = Date.now()
    const aviso = setTimeout(() => activo.current && setEstado((e) => (e === 'cargando' ? 'despertando' : e)), AVISO_MS)
    let n = 0
    while (activo.current) {
      n += 1
      setIntentos(n)
      try {
        const datos = await obtenerSalud(20000)
        if (!activo.current) break
        clearTimeout(aviso)
        setSalud(datos)
        setEstado('listo')
        return
      } catch {
        if (Date.now() - inicio > LIMITE_MS) {
          clearTimeout(aviso)
          setEstado('error')
          return
        }
        setEstado('despertando')
        await new Promise((r) => setTimeout(r, REINTENTO_MS))
      }
    }
    clearTimeout(aviso)
  }, [])

  useEffect(() => {
    consultar()
    return () => {
      activo.current = false
    }
  }, [consultar])

  return (
    <ContextoSalud.Provider value={{ estado, salud, intentos, reintentar: consultar }}>
      {children}
    </ContextoSalud.Provider>
  )
}

export function useSalud() {
  return useContext(ContextoSalud)
}

export function AvisoServidor() {
  const { estado, intentos, reintentar } = useSalud()
  if (estado === 'listo' || estado === 'cargando') return null
  if (estado === 'error') {
    return (
      <div role="alert" className="border-b border-arcilla-500 bg-arcilla-100 text-arcilla-700">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
          <p>
            <strong>No se pudo conectar con el servidor.</strong> Puede estar en mantenimiento o sin conexión.
          </p>
          <button type="button" onClick={reintentar} className="boton boton-secundario !min-h-0 !py-1.5 text-sm">
            Reintentar
          </button>
        </div>
      </div>
    )
  }
  return (
    <div role="status" aria-live="polite" className="border-b border-ocre-300 bg-ocre-100 text-tierra-900">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 text-sm">
        <span className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-ocre-700 border-t-transparent" aria-hidden="true" />
        <p>
          <strong>Despertando el servidor, puede tardar hasta un minuto.</strong>{' '}
          <span className="text-tierra-700">Intento {intentos}.</span>
        </p>
      </div>
    </div>
  )
}
