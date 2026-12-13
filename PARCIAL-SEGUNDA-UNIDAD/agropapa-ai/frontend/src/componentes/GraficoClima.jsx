import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { NIVELES_CLIMA, fechaCorta } from '../textos'

// Paleta validada con validate_palette.js (modo claro, superficie blanca): pasa las 5 pruebas.
// Los colores verde, ocre y arcilla quedan reservados para los niveles de riesgo.
const MAXIMA = '#a65a24' // tierra quemada
const MINIMA = '#2f6fa8' // cielo andino
const SERIE = '#2f6fa8'
const TINTA = '#5e412a'
const REJILLA = '#ece5d8'

function Consejo({ active, payload, unidad }) {
  if (!active || !payload?.length) return null
  const label = payload[0].payload.dia
  return (
    <div className="rounded-lg border border-borde bg-white px-3 py-2 text-sm shadow-md">
      <p className="font-semibold text-tierra-900">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-tierra-700">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: p.color }} aria-hidden="true" />
          {p.name}: <span className="font-semibold text-tierra-900">{p.value} {unidad}</span>
        </p>
      ))}
    </div>
  )
}

const ejeX = { dataKey: 'corto', tick: { fill: TINTA, fontSize: 11 }, axisLine: { stroke: '#cfc4b1' }, tickLine: false, interval: 0 }
const ejeXLineas = { ...ejeX, padding: { left: 14, right: 18 } } // espacio para la última etiqueta

// Escala "redonda": de múltiplo en múltiplo del paso, para marcas legibles (0, 5, 10...).
function escala(valores, paso, minimo = -Infinity) {
  const bajo = Math.max(minimo, Math.floor(Math.min(...valores) / paso) * paso)
  const alto = Math.ceil(Math.max(...valores) / paso) * paso || paso
  const marcas = []
  for (let v = bajo; v <= alto + 1e-9; v += paso) marcas.push(Math.round(v * 100) / 100)
  return { domain: [bajo, alto], ticks: marcas }
}

function diaCorto(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  const dia = new Date(a, m - 1, d).toLocaleDateString('es-PE', { weekday: 'short' }).replace('.', '')
  return `${dia} ${d}`
}
const ejeY = { tick: { fill: TINTA, fontSize: 12 }, axisLine: false, tickLine: false, width: 34 }

function Panel({ titulo, unidad, children }) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 text-sm font-semibold text-tierra-900">
        {titulo} <span className="font-normal text-tierra-500">({unidad})</span>
      </figcaption>
      <div className="h-44" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </figure>
  )
}

/** Pronóstico de 4 días: nivel de riesgo por día y tres gráficos pequeños (un eje cada uno). */
export default function GraficoClima({ clima }) {
  if (!clima?.pronostico?.length) return null
  const datos = clima.pronostico.map((d) => ({ ...d, dia: fechaCorta(d.fecha), corto: diaCorto(d.fecha) }))
  const temp = escala(datos.flatMap((d) => [d.t_min, d.t_max]), 5)
  const lluviaMax = Math.max(...datos.map((d) => d.lluvia))
  const lluvia = escala([0, lluviaMax], lluviaMax > 4 ? 2 : lluviaMax > 2 ? 1 : 0.5, 0)
  const resumen = datos
    .map((d) => `${d.dia}: ${d.t_min} a ${d.t_max} °C, humedad ${d.humedad} %, lluvia ${d.lluvia} mm, riesgo ${NIVELES_CLIMA[d.nivel]?.nombre}`)
    .join('; ')

  return (
    <div>
      <ul className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Riesgo de rancha por día">
        {datos.map((d) => {
          const n = NIVELES_CLIMA[d.nivel] || NIVELES_CLIMA.poco_favorable
          return (
            <li key={d.fecha} className={`rounded-xl border-l-4 ${n.borde} ${n.fondo} px-3 py-2`}>
              <p className="text-xs capitalize text-tierra-700">{d.dia}</p>
              <p className={`font-semibold ${n.texto}`}>{n.nombre}</p>
            </li>
          )
        })}
      </ul>

      <p className="sr-only">Pronóstico: {resumen}.</p>
      <div className="grid gap-6 md:grid-cols-3">
        <div>
          <Panel titulo="Temperatura" unidad="°C">
            <LineChart data={datos} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={REJILLA} vertical={false} />
              <XAxis {...ejeXLineas} />
              <YAxis {...ejeY} domain={temp.domain} ticks={temp.ticks} />
              <Tooltip content={<Consejo unidad="°C" />} cursor={{ stroke: '#cfc4b1' }} />
              <Line type="monotone" dataKey="t_max" name="Máxima" stroke={MAXIMA} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 6 }} />
              <Line type="monotone" dataKey="t_min" name="Mínima" stroke={MINIMA} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 6 }} />
            </LineChart>
          </Panel>
          <p className="mt-1 flex gap-4 text-xs text-tierra-700">
            <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4" style={{ background: MAXIMA }} aria-hidden="true" />Máxima</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4" style={{ background: MINIMA }} aria-hidden="true" />Mínima</span>
          </p>
        </div>
        <Panel titulo="Humedad relativa" unidad="%">
          <LineChart data={datos} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={REJILLA} vertical={false} />
            <XAxis {...ejeXLineas} />
            <YAxis {...ejeY} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} />
            <Tooltip content={<Consejo unidad="%" />} cursor={{ stroke: '#cfc4b1' }} />
            <Line type="monotone" dataKey="humedad" name="Humedad" stroke={SERIE} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 6 }} />
          </LineChart>
        </Panel>
        <Panel titulo="Lluvia" unidad="mm">
          <BarChart data={datos} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap="30%">
            <CartesianGrid stroke={REJILLA} vertical={false} />
            <XAxis {...ejeX} />
            <YAxis {...ejeY} domain={lluvia.domain} ticks={lluvia.ticks} />
            <Tooltip content={<Consejo unidad="mm" />} cursor={{ fill: '#f2ece0' }} />
            <Bar dataKey="lluvia" name="Lluvia" fill={SERIE} radius={[4, 4, 0, 0]} />
          </BarChart>
        </Panel>
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-semibold text-chacra-700">Ver los datos en una tabla</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[28rem] border-collapse text-left">
            <caption className="sr-only">Pronóstico de 4 días en Huayao</caption>
            <thead>
              <tr className="border-b border-borde text-tierra-700">
                <th scope="col" className="py-1.5 pr-3 font-semibold">Día</th>
                <th scope="col" className="py-1.5 pr-3 font-semibold">Mín. (°C)</th>
                <th scope="col" className="py-1.5 pr-3 font-semibold">Máx. (°C)</th>
                <th scope="col" className="py-1.5 pr-3 font-semibold">Humedad (%)</th>
                <th scope="col" className="py-1.5 pr-3 font-semibold">Lluvia (mm)</th>
                <th scope="col" className="py-1.5 font-semibold">Riesgo</th>
              </tr>
            </thead>
            <tbody>
              {datos.map((d) => (
                <tr key={d.fecha} className="border-b border-lana">
                  <th scope="row" className="py-1.5 pr-3 font-normal capitalize">{d.dia}</th>
                  <td className="py-1.5 pr-3">{d.t_min}</td>
                  <td className="py-1.5 pr-3">{d.t_max}</td>
                  <td className="py-1.5 pr-3">{d.humedad}</td>
                  <td className="py-1.5 pr-3">{d.lluvia}</td>
                  <td className="py-1.5">{NIVELES_CLIMA[d.nivel]?.nombre}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="mt-3 text-xs text-tierra-700">
        Fuente: {clima.fuente}. Último día observado: {clima.ultimo_dia_observado}. Pronóstico del modelo GRU para la estación de Huayao.
      </p>
    </div>
  )
}
