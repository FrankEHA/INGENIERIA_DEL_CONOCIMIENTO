import { useUrlObjeto } from '../useUrlObjeto'
import GraficoClima from './GraficoClima'
import { diferenciasPorPalabra } from '../diferencias'
import { CLASES, CONFIANZA, NIVELES_CLIMA, RIESGO_PROPAGACION, porcentaje } from '../textos'

function Tarjeta({ titulo, children, className = '' }) {
  return (
    <section className={`tarjeta ${className}`} aria-label={titulo}>
      <h3 className="mb-3 text-lg font-semibold">{titulo}</h3>
      {children}
    </section>
  )
}

export function Aviso({ tono = 'ocre', titulo, children }) {
  const estilos = {
    ocre: 'border-ocre-500 bg-ocre-100 text-tierra-900',
    arcilla: 'border-arcilla-500 bg-arcilla-100 text-tierra-900',
  }
  return (
    <div role="note" className={`rounded-xl border-l-4 px-4 py-3 text-sm ${estilos[tono]}`}>
      {titulo && <p className="font-semibold">{titulo}</p>}
      <div>{children}</div>
    </div>
  )
}

/** Diagnóstico integrado con barra de confianza y probabilidades combinadas. */
export function TarjetaDiagnostico({ r }) {
  const conf = CONFIANZA[r.confianza] || CONFIANZA.media
  const p = r.probabilidades[r.diagnostico]
  const riesgo = RIESGO_PROPAGACION[r.riesgo_propagacion] || RIESGO_PROPAGACION.media
  const clima = NIVELES_CLIMA[r.riesgo_clima]
  return (
    <section className="tarjeta border-t-4 border-t-chacra-700" aria-labelledby="titulo-diagnostico">
      <p className="etiqueta">Diagnóstico</p>
      <h2 id="titulo-diagnostico" className="mt-1 text-3xl font-semibold">{CLASES[r.diagnostico]}</h2>
      <p className="mt-3 text-base text-tierra-900">{r.mensaje}</p>

      <div className="mt-5">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-semibold text-tierra-900">
            Confianza: <span className={conf.texto}>{conf.nombre}</span>
          </span>
          <span className="text-tierra-700">Probabilidad combinada {porcentaje(p)}</span>
        </div>
        <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-lana" role="meter" aria-valuemin={0} aria-valuemax={100}
             aria-valuenow={Math.round(p * 100)} aria-label={`Probabilidad del diagnóstico: ${porcentaje(p)}, confianza ${conf.nombre}`}>
          <div className={`h-full rounded-full ${conf.color}`} style={{ width: `${p * 100}%` }} />
        </div>
        <p className="mt-1 text-xs text-tierra-700">{conf.descripcion}</p>
      </div>

      <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
        <div className={`rounded-xl border px-3 py-2 ${riesgo.clase}`}>
          <dt className="text-xs font-semibold uppercase tracking-wide">Riesgo de propagación</dt>
          <dd className="text-lg font-semibold">{riesgo.nombre}</dd>
        </div>
        <div className="rounded-xl border border-borde bg-lana/60 px-3 py-2 text-tierra-900">
          <dt className="text-xs font-semibold uppercase tracking-wide text-tierra-700">Clima de los próximos 4 días</dt>
          <dd className="text-lg font-semibold">{clima ? clima.nombre : 'Sin datos'} para la rancha</dd>
        </div>
      </dl>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-semibold text-chacra-700">Cómo se calculó</summary>
        <ul className="mt-2 space-y-1 text-tierra-700">
          {Object.entries(r.probabilidades).map(([c, v]) => (
            <li key={c}>{CLASES[c]}: {porcentaje(v)}</li>
          ))}
          <li>Fuentes usadas: {r.fuentes_usadas.join(' y ')} (imagen con peso {r.pesos.imagen}, texto {r.pesos.texto}).</li>
        </ul>
      </details>
    </section>
  )
}

/** Foto original y Grad-CAM lado a lado. */
export function TarjetaImagenes({ foto, imagen }) {
  const original = useUrlObjeto(foto)
  return (
    <Tarjeta titulo="Lo que vio el modelo">
      <div className="grid grid-cols-2 gap-3">
        <figure>
          {original && <img src={original} alt="Foto original de la hoja" className="aspect-square w-full rounded-xl object-cover" />}
          <figcaption className="mt-1.5 text-xs text-tierra-700">Foto original</figcaption>
        </figure>
        <figure>
          {imagen.gradcam ? (
            <img src={imagen.gradcam} alt={`Mapa Grad-CAM: zonas de la hoja que más influyeron en la clase ${CLASES[imagen.clase]}`}
                 className="aspect-square w-full rounded-xl object-cover" />
          ) : (
            <div className="flex aspect-square items-center justify-center rounded-xl bg-lana text-sm text-tierra-700">Sin mapa</div>
          )}
          <figcaption className="mt-1.5 text-xs text-tierra-700">Grad-CAM: en rojo, lo que más pesó</figcaption>
        </figure>
      </div>
      <p className="mt-3 text-sm text-tierra-900">
        Solo la foto: <strong>{CLASES[imagen.clase]}</strong> ({porcentaje(imagen.probabilidad)}).
        {!imagen.confiable && ' La foto no es concluyente; prueba con otra más cercana.'}
      </p>
    </Tarjeta>
  )
}

/** Transcripción de la nota de voz con las correcciones del diccionario resaltadas. */
export function TarjetaTranscripcion({ audio, texto, estadoTexto }) {
  const partes = audio ? diferenciasPorPalabra(audio.transcripcion, audio.transcripcion_corregida) : null
  const hayCorrecciones = partes?.some((p) => p.cambiado)
  return (
    <Tarjeta titulo={audio ? 'Lo que dijiste' : 'Lo que escribiste'}>
      {audio ? (
        <>
          <blockquote className="border-l-4 border-chacra-300 pl-3 text-tierra-900">
            {partes.map((p, k) =>
              p.cambiado ? (
                <span key={k}>
                  <mark className="rounded bg-ocre-100 px-0.5 font-semibold text-ocre-700" title={p.original ? `Whisper escribió: ${p.original}` : 'Agregado'}>
                    {p.texto}
                  </mark>
                  {p.original && <span className="sr-only"> (corregido; Whisper escribió {p.original})</span>}{' '}
                </span>
              ) : (
                <span key={k}>{p.texto} </span>
              ),
            )}
          </blockquote>
          <p className="mt-2 text-xs text-tierra-700">
            {hayCorrecciones
              ? 'En ocre, las palabras que corrigió el diccionario de términos agrícolas (pasa el cursor para ver lo que entendió Whisper).'
              : 'El diccionario de términos agrícolas no hizo correcciones.'}{' '}
            Transcrito con {audio.modelo_whisper.split('/').pop()} en {audio.duracion_s} s de audio.
          </p>
        </>
      ) : (
        <blockquote className="border-l-4 border-chacra-300 pl-3 text-tierra-900">{texto?.texto}</blockquote>
      )}
      {texto && (
        <p className="mt-3 text-sm text-tierra-900">
          {estadoTexto === 'usado' && <>Interpretado como <strong>{CLASES[texto.clase]}</strong> ({porcentaje(texto.probabilidad)}).</>}
          {estadoTexto === 'consulta' && <>Interpretado como una <strong>consulta de manejo</strong>, no como síntomas.</>}
          {estadoTexto === 'fuera_de_tema' && <>No se usó en el diagnóstico: {texto.motivo_fuera_de_dominio}.</>}
        </p>
      )}
    </Tarjeta>
  )
}

/** Recomendación con su fuente. */
export function TarjetaRecomendacion({ rec, fuente }) {
  return (
    <Tarjeta titulo="Qué hacer">
      <p className="font-semibold text-chacra-900">{rec.titulo}</p>
      <p className="mt-1 text-tierra-900">{rec.texto}</p>
      <ol className="mt-3 space-y-2">
        {rec.acciones.map((a, k) => (
          <li key={k} className="flex gap-3">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-chacra-100 text-xs font-semibold text-chacra-900" aria-hidden="true">{k + 1}</span>
            <span>{a}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 border-t border-lana pt-3 text-xs text-tierra-700">
        <span className="font-semibold">Fuente:</span> {fuente}
        {!rec.verificado && ' Texto en revisión contra las publicaciones del INIA y SENASA.'}
      </p>
    </Tarjeta>
  )
}

/** Todas las tarjetas del diagnóstico integrado. */
export default function Resultado({ r, foto }) {
  const { imagen, texto, audio, clima } = r.detalle
  const avisos = []
  if (r.confianza === 'baja') avisos.push({ tono: 'arcilla', titulo: 'Confianza baja', texto: 'La foto y la descripción no coinciden. Toma otra foto más cercana de la hoja afectada, con buena luz, y vuelve a intentarlo.' })
  if (audio?.aviso) avisos.push({ tono: 'ocre', titulo: 'Aviso sobre el audio', texto: audio.aviso })
  if (r.estado_texto === 'fuera_de_tema') avisos.push({ tono: 'ocre', titulo: 'Texto fuera de tema', texto: 'Tu descripción no parece tratar sobre la papa y no se usó en el diagnóstico.' })
  if (!clima) avisos.push({ tono: 'ocre', titulo: 'Sin pronóstico del clima', texto: 'No se pudo consultar el clima; el riesgo de propagación se estimó sin él.' })

  return (
    <div className="space-y-5">
      {avisos.length > 0 && (
        <div className="space-y-2" aria-label="Avisos">
          {avisos.map((a) => <Aviso key={a.titulo} tono={a.tono} titulo={a.titulo}>{a.texto}</Aviso>)}
        </div>
      )}
      <TarjetaDiagnostico r={r} />
      <div className="grid gap-5 lg:grid-cols-2">
        <TarjetaImagenes foto={foto} imagen={imagen} />
        {(audio || texto) ? <TarjetaTranscripcion audio={audio} texto={texto} estadoTexto={r.estado_texto} /> : <TarjetaRecomendacion rec={r.recomendacion} fuente={r.fuente} />}
      </div>
      {clima && (
        <Tarjeta titulo="Clima de los próximos 4 días y riesgo de rancha">
          <GraficoClima clima={clima} />
        </Tarjeta>
      )}
      {(audio || texto) && <TarjetaRecomendacion rec={r.recomendacion} fuente={r.fuente} />}
      <p className="text-xs text-tierra-700">
        Tiempo de respuesta del servidor: {(r.tiempos_ms.total / 1000).toFixed(1)} s. Esta herramienta es un apoyo y no reemplaza la visita de un agrónomo.
      </p>
    </div>
  )
}
