import { useEffect } from 'react'
import { useSalud } from '../salud'

const DATOS = [
  {
    nombre: 'Irish Potato Imagery Dataset',
    uso: 'Entrenamiento del modelo de imagen (unas 19 500 fotos de hojas sanas y con tizón tardío o temprano).',
    fuente: 'Laizer y Mduma (2025), publicado en Hugging Face como Project-AgML/potato_leaf_blight.',
    licencia: 'CC BY 4.0',
  },
  {
    nombre: 'Fotos de papa de Cajamarca',
    uso: 'Prueba externa del modelo de imagen con fotos de campo del Perú.',
    fuente: 'Mendeley Data, DOI 10.17632/kh8xjh2zyh.1.',
    licencia: 'La indicada en Mendeley Data para ese conjunto.',
  },
  {
    nombre: 'NASA POWER (datos diarios MERRA-2)',
    uso: 'Clima diario de Huayao desde el año 2000 para el pronóstico de 4 días y el riesgo de rancha.',
    fuente: 'NASA Langley Research Center, proyecto POWER.',
    licencia: 'Datos abiertos de la NASA, de uso libre con atribución.',
  },
  {
    nombre: 'Corpus de textos agrícolas',
    uso: 'Entrenamiento del clasificador de texto (1027 textos, 9 clases).',
    fuente: 'Elaboración propia a partir de boletines del SENAMHI, la guía de buenas prácticas en papa del SENASA y documentos técnicos del INIA.',
    licencia: 'Uso académico; los derechos de los documentos originales pertenecen a sus autores.',
  },
  {
    nombre: 'Notas de voz',
    uso: 'Evaluación de Whisper y del diccionario de correcciones (166 audios, unos 90 minutos).',
    fuente: 'Fragmentos de videos públicos de instituciones y canales agrícolas.',
    licencia: 'Uso académico.',
  },
]

const LIMITACIONES = [
  'El modelo de imagen se entrenó con fotos de otro país; con fotos de campo de Cajamarca su exactitud baja a cerca del 62 %.',
  'Solo reconoce tres estados de la hoja: sana, tizón tardío y tizón temprano. Otras plagas o deficiencias pueden confundirse con ellos.',
  'El pronóstico del clima tiene errores de 1 a 3 °C en la temperatura y casi no predice la cantidad de lluvia.',
  'El clasificador de texto acierta alrededor de 3 de cada 4 textos y puede confundir la rancha con el tizón temprano.',
  'Las recomendaciones son borradores en revisión contra las publicaciones del INIA y del SENASA; no incluyen dosis ni productos.',
]

export default function AcercaDe() {
  const { salud } = useSalud()
  useEffect(() => {
    document.title = 'Acerca de | AgroPapa AI'
  }, [])

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <h1 className="text-3xl font-semibold sm:text-4xl">Acerca de AgroPapa AI</h1>
      <p className="mt-3 text-lg text-tierra-700">
        Asistente multimodal de monitoreo de la papa para el Valle del Mantaro (Junín, Perú). Trabajo final del curso
        <strong className="text-tierra-900"> Ingeniería del Conocimiento (IS056B)</strong> de la Escuela de Ingeniería de Sistemas
        de la Universidad Nacional del Centro del Perú.
      </p>

      <div role="note" className="mt-6 rounded-xl border-l-4 border-arcilla-500 bg-arcilla-100 px-4 py-3 text-tierra-900">
        <p className="font-semibold">No reemplaza a un agrónomo</p>
        <p className="text-sm">
          Los resultados son una ayuda para decidir cuándo revisar la chacra con más cuidado. Ante una infección fuerte o dudas sobre
          productos y dosis, consulta a un ingeniero agrónomo o a la agencia agraria de tu zona.
        </p>
      </div>

      <section className="mt-10" aria-labelledby="titulo-datos">
        <h2 id="titulo-datos" className="text-2xl font-semibold">Datos utilizados</h2>
        <ul className="mt-4 space-y-3">
          {DATOS.map((d) => (
            <li key={d.nombre} className="tarjeta">
              <h3 className="text-lg font-semibold">{d.nombre}</h3>
              <p className="mt-1 text-tierra-900">{d.uso}</p>
              <dl className="mt-2 grid gap-1 text-sm text-tierra-700 sm:grid-cols-[6rem_1fr]">
                <dt className="font-semibold">Fuente</dt><dd>{d.fuente}</dd>
                <dt className="font-semibold">Licencia</dt><dd>{d.licencia}</dd>
              </dl>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10" aria-labelledby="titulo-limitaciones">
        <h2 id="titulo-limitaciones" className="text-2xl font-semibold">Limitaciones</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-tierra-900 marker:text-ocre-500">
          {LIMITACIONES.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </section>

      <section className="mt-10" aria-labelledby="titulo-equipo">
        <h2 id="titulo-equipo" className="text-2xl font-semibold">Equipo</h2>
        <p className="mt-3 text-tierra-700"><em>Por completar con los nombres del equipo.</em></p>
      </section>

      <section className="mt-10" aria-labelledby="titulo-versiones">
        <h2 id="titulo-versiones" className="text-2xl font-semibold">Versiones de los modelos</h2>
        {salud ? (
          <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            {Object.entries(salud.modulos).map(([m, v]) => (
              <li key={m} className="rounded-xl bg-lana/70 px-3 py-2">
                <span className="font-semibold capitalize text-tierra-900">{m}</span>
                <span className="text-tierra-700">: versión {v.version}, entrenado el {v.fecha?.slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-tierra-700">Se muestran cuando el servidor responde.</p>
        )}
      </section>
    </div>
  )
}
