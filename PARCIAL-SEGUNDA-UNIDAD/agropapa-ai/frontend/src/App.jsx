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

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#2f5d3a" />
      <path d="M16 26c0-7 2-12 8-16-7 1-12 5-12 11 0 1 0 3 1 5h3z" fill="#e8c46a" />
      <path d="M14 26c-1-5-4-8-8-9 3 3 4 6 5 9h3z" fill="#a7c49a" />
    </svg>
  )
}

function Cabecera() {
  const [abierto, setAbierto] = useState(false)
  const clase = ({ isActive }) =>
    `block rounded-lg px-3 py-2 font-semibold ${isActive ? 'bg-chacra-50 text-chacra-900' : 'text-tierra-700 hover:text-chacra-700'}`
  return (
    <header className="sticky top-0 z-20 border-b border-borde bg-crema/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <NavLink to="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="font-serif text-xl font-semibold text-chacra-900">AgroPapa AI</span>
        </NavLink>
        <button
          type="button"
          className="rounded-lg border border-borde px-3 py-2 text-sm font-semibold text-chacra-700 md:hidden"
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
      <a href="#contenido" className="sr-only z-30 rounded-lg bg-chacra-700 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Saltar al contenido
      </a>
      <Cabecera />
      <main id="contenido" tabIndex={-1} className="flex-1 outline-none">
        <Suspense fallback={<p role="status" className="mx-auto max-w-6xl px-4 py-10 text-tierra-700">Cargando...</p>}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/diagnostico" element={<Diagnostico />} />
          <Route path="/modulos" element={<Modulos />} />
          <Route path="/acerca" element={<AcercaDe />} />
          <Route path="*" element={
            <div className="mx-auto max-w-6xl px-4 py-16">
              <h1 className="text-3xl font-semibold">Página no encontrada</h1>
              <NavLink to="/" className="mt-4 inline-block font-semibold text-chacra-700 underline">Volver al inicio</NavLink>
            </div>
          } />
        </Routes>
        </Suspense>
      </main>
      <footer className="border-t border-borde bg-lana/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-6 text-sm text-tierra-700 sm:flex-row sm:justify-between">
          <p>AgroPapa AI · Ingeniería del Conocimiento (IS056B), UNCP</p>
          <p>Apoyo académico: no reemplaza la visita de un agrónomo.</p>
        </div>
      </footer>
    </div>
  )
}
