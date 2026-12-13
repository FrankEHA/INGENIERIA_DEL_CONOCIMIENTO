import { Suspense, lazy, useEffect, useState } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router'
import { AvisoServidor } from './salud'
import AcercaDe from './paginas/AcercaDe'
import Inicio from './paginas/Inicio'

// Diagnóstico y Módulos usan Recharts: se cargan solo al visitarlas.
const Diagnostico = lazy(() => import('./paginas/Diagnostico'))
const Modulos = lazy(() => import('./paginas/Modulos'))

const ENLACES = [
  ['/', 'Inicio'],
  ['/diagnostico', 'Diagnóstico'],
  ['/modulos', 'Módulos'],
  ['/acerca', 'Acerca de'],
]

/** Logo del equipo (public/logo-papa.png, optimizado a WebP). Tiene texto verde oscuro: va sobre fondo claro. */
function Logo({ className = 'h-10' }) {
  return (
    <img
      src="/logo-agropapa.webp"
      srcSet="/logo-agropapa.webp 1x, /logo-agropapa@2x.webp 2x"
      alt="AgroPapa AI"
      width="438"
      height="112"
      className={`${className} w-auto`}
    />
  )
}

function Cabecera() {
  const [abierto, setAbierto] = useState(false)
  const clase = ({ isActive }) =>
    `block rounded-full px-4 py-2 text-[0.95rem] font-semibold transition-colors ${isActive ? 'bg-celeste text-noche' : 'text-tinta hover:bg-celeste-50 hover:text-bosque'}`
  return (
    <header className="sticky top-0 z-20 border-b border-borde bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2.5">
        <NavLink to="/" aria-label="AgroPapa AI, ir al inicio" className="rounded-lg">
          <Logo className="h-9 sm:h-11" />
        </NavLink>
        <button
          type="button"
          className="rounded-full border border-bosque px-4 py-2 text-sm font-semibold text-bosque md:hidden"
          aria-expanded={abierto}
          aria-controls="menu-principal"
          onClick={() => setAbierto((a) => !a)}
        >
          {abierto ? 'Cerrar' : 'Menú'}
        </button>
        <nav aria-label="Principal" className="hidden md:block">
          <ul className="flex gap-1">
            {ENLACES.map(([a, n]) => <li key={a}><NavLink to={a} end className={clase}>{n}</NavLink></li>)}
          </ul>
        </nav>
      </div>
      {abierto && (
        <nav id="menu-principal" aria-label="Principal" className="border-t border-borde px-4 pb-3 md:hidden">
          <ul className="pt-2">
            {ENLACES.map(([a, n]) => <li key={a}><NavLink to={a} end className={clase} onClick={() => setAbierto(false)}>{n}</NavLink></li>)}
          </ul>
        </nav>
      )}
      <AvisoServidor />
    </header>
  )
}

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#contenido" className="sr-only z-30 rounded-full bg-bosque px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Saltar al contenido
      </a>
      <Cabecera />
      <main id="contenido" tabIndex={-1} className="flex-1 outline-none">
        <Suspense fallback={<p role="status" className="mx-auto max-w-6xl px-4 py-10 text-pizarra">Cargando...</p>}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/diagnostico" element={<Diagnostico />} />
          <Route path="/modulos" element={<Modulos />} />
          <Route path="/acerca" element={<AcercaDe />} />
          <Route path="*" element={
            <div className="mx-auto max-w-6xl px-4 py-16">
              <h1 className="text-3xl font-semibold">Página no encontrada</h1>
              <NavLink to="/" className="mt-4 inline-block font-semibold text-bosque underline">Volver al inicio</NavLink>
            </div>
          } />
        </Routes>
        </Suspense>
      </main>
      <footer className="oscuro bg-noche text-niebla">
        <div className="h-1 bg-gradient-to-r from-bosque via-jade to-turquesa" aria-hidden="true" />
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="inline-block rounded-2xl bg-white px-4 py-2.5">
              <Logo className="h-9" />
            </div>
            <p className="mt-4 max-w-md text-sm text-celeste">
              Asistente multimodal de monitoreo de la rancha de la papa en el Valle del Mantaro. Ingeniería del Conocimiento
              (IS056B), Universidad Nacional del Centro del Perú.
            </p>
          </div>
          <p className="self-end text-sm text-celeste sm:text-right">
            Apoyo académico: <strong className="text-menta">no reemplaza la visita de un agrónomo.</strong>
          </p>
        </div>
      </footer>
    </div>
  )
}
