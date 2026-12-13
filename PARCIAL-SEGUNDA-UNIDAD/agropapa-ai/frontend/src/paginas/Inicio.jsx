import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { obtenerClima } from '../api'
import { NIVELES_CLIMA, fechaCorta } from '../textos'

const PASOS = [
  { titulo: 'Una foto de la hoja', texto: 'Un modelo de visión (EfficientNetB0) reconoce si la hoja está sana o tiene tizón tardío o temprano, y muestra en qué zonas se fijó.' },
  { titulo: 'Tu voz o tu texto', texto: 'Cuenta lo que ves. Whisper transcribe la nota de voz, corrige términos agrícolas y un clasificador interpreta la descripción.' },
  { titulo: 'El clima que viene', texto: 'Con datos de NASA POWER de Huayao, una red GRU pronostica cuatro días y estima si el clima favorece la rancha.' },
]

function RiesgoSemana() {
  const [clima, setClima] = useState(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    obtenerClima().then(setClima).catch(() => setError(true))
  }, [])
  if (error) return null
  return (
    <section aria-labelledby="titulo-riesgo" className="tarjeta">
      <h2 id="titulo-riesgo" className="text-xl font-semibold">Riesgo de rancha en los próximos días</h2>
      <p className="mt-1 text-sm text-pizarra">Estación de Huayao (Valle del Mantaro), según el pronóstico del modelo.</p>
      {clima ? (
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
          {clima.pronostico.map((d) => {
            const n = NIVELES_CLIMA[d.nivel] || NIVELES_CLIMA.poco_favorable
            return (
              <li key={d.fecha} className={`rounded-xl border-l-4 ${n.borde} ${n.fondo} px-3 py-2`}>
                <p className="text-xs capitalize text-pizarra">{fechaCorta(d.fecha)}</p>
                <p className={`font-semibold ${n.texto}`}>{n.nombre}</p>
                <p className="whitespace-nowrap text-xs text-pizarra">{d.t_min} a {d.t_max} °C</p>
                <p className="whitespace-nowrap text-xs text-pizarra">Humedad {Math.round(d.humedad)} %</p>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-pizarra" role="status">Consultando el pronóstico...</p>
      )}
    </section>
  )
}

export default function Inicio() {
  useEffect(() => {
    document.title = 'AgroPapa AI | Monitoreo de la rancha de la papa'
  }, [])
  return (
    <>
      <section className="oscuro relative overflow-hidden bg-noche text-niebla">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_10%,rgb(22_125_141/0.55),transparent_55%),radial-gradient(ellipse_at_10%_100%,rgb(31_111_95/0.6),transparent_50%)]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-28 h-96 w-96 rounded-full border-[40px] border-turquesa/25" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-celeste">Valle del Mantaro · Junín</p>
            <h1 className="mt-4 text-4xl text-niebla sm:text-6xl">
              Detecta la rancha <span className="text-menta">a tiempo</span> en tu chacra de papa
            </h1>
            <p className="mt-6 max-w-xl text-lg text-celeste">
              Toma una foto de la hoja, cuéntanos lo que ves y AgroPapa AI combina tu observación con el pronóstico del clima
              para decirte qué tiene tu cultivo y qué hacer.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/diagnostico" className="boton boton-claro text-lg">Diagnosticar una hoja</Link>
              <Link to="/modulos" className="boton boton-contorno-claro">Ver cómo funciona</Link>
            </div>
          </div>
          <RiesgoSemana />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="titulo-problema">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 id="titulo-problema" className="text-2xl font-semibold sm:text-3xl">El problema</h2>
            <div className="mt-4 space-y-4 text-tinta">
              <p>
                La <strong>rancha</strong> o tizón tardío, causada por <em>Phytophthora infestans</em>, es la enfermedad más
                temida de la papa en los Andes. Con lluvias, neblinas y humedad alta puede secar el follaje de una chacra en pocos
                días.
              </p>
              <p>
                En el Valle del Mantaro, la campaña grande coincide con la temporada de lluvias. Detectarla temprano y saber si
                el clima de los próximos días la favorece ayuda a actuar a tiempo y a no aplicar productos de más.
              </p>
              <p className="text-pizarra">
                El <strong>tizón temprano</strong> (<em>Alternaria solani</em>) es otra enfermedad frecuente: empieza en las
                hojas de abajo con manchas cafés de anillos concéntricos y avanza más lento.
              </p>
            </div>
          </div>
          <div>
            <h2 className="text-2xl font-semibold sm:text-3xl">Cómo te ayuda</h2>
            <ol className="mt-4 space-y-4">
              {PASOS.map((p, k) => (
                <li key={p.titulo} className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bosque font-titulo text-lg font-semibold text-white" aria-hidden="true">{k + 1}</span>
                  <div>
                    <h3 className="text-lg font-semibold">{p.titulo}</h3>
                    <p className="text-pizarra">{p.texto}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <p className="mt-10 rounded-xl border border-borde bg-celeste-50 px-4 py-3 text-sm text-pizarra">
          AgroPapa AI es un trabajo académico y <strong className="text-tinta">no reemplaza la visita de un agrónomo</strong>.
          Ante una infección fuerte, consulta a la agencia agraria de tu zona.
        </p>
      </section>
    </>
  )
}
