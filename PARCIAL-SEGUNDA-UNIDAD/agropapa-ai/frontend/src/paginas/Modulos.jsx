import { useEffect, useState } from 'react'
import { clasificarImagen, clasificarTexto, obtenerClima, transcribirAudio } from '../api'
import GraficoClima from '../componentes/GraficoClima'
import GrabadorAudio from '../componentes/GrabadorAudio'
import { Aviso, TarjetaTranscripcion } from '../componentes/Resultado'
import SubirFoto from '../componentes/SubirFoto'
import { useSalud } from '../salud'
import { CLASES, porcentaje } from '../textos'

function Metrica({ nombre, valor, nota }) {
  return (
    <div className="rounded-xl bg-lana/70 px-3 py-2">
      <dt className="text-xs text-tierra-700">{nombre}</dt>
      <dd className="text-xl font-semibold text-chacra-900">{valor}</dd>
      {nota && <dd className="text-xs text-tierra-700">{nota}</dd>}
    </div>
  )
}

function Barras({ probabilidades }) {
  return (
    <ul className="space-y-2">
      {Object.entries(probabilidades).sort((a, b) => b[1] - a[1]).map(([c, p]) => (
        <li key={c}>
          <div className="flex justify-between text-sm">
            <span>{CLASES[c] || c}</span>
            <span className="font-semibold">{porcentaje(p)}</span>
          </div>
          <div className="mt-0.5 h-2 rounded-full bg-lana" aria-hidden="true">
            <div className="h-full rounded-full bg-chacra-500" style={{ width: `${p * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function useLlamada() {
  const [estado, setEstado] = useState({ cargando: false, error: '', datos: null })
  async function ejecutar(promesa) {
    setEstado({ cargando: true, error: '', datos: null })
    try {
      setEstado({ cargando: false, error: '', datos: await promesa })
    } catch (e) {
      setEstado({ cargando: false, error: e.message, datos: null })
    }
  }
  return [estado, ejecutar]
}

function Modulo({ id, titulo, modelo, children, metricas }) {
  return (
    <section id={id} className="tarjeta scroll-mt-24" aria-labelledby={`${id}-titulo`}>
      <p className="etiqueta">{modelo}</p>
      <h2 id={`${id}-titulo`} className="mt-1 text-2xl font-semibold">{titulo}</h2>
      {metricas}
      <div className="mt-5 border-t border-lana pt-5">{children}</div>
    </section>
  )
}

function ProbarImagen() {
  const [foto, setFoto] = useState(null)
  const [r, ejecutar] = useLlamada()
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-3">
        <SubirFoto foto={foto} onCambio={setFoto} etiqueta="Prueba con una foto" />
        <button type="button" className="boton boton-primario" disabled={!foto || r.cargando} onClick={() => ejecutar(clasificarImagen(foto))}>
          {r.cargando ? 'Clasificando...' : 'Clasificar foto'}
        </button>
      </div>
      <div aria-live="polite">
        {r.error && <Aviso tono="arcilla">{r.error}</Aviso>}
        {r.datos && (
          <div className="space-y-3">
            <p className="text-lg font-semibold text-chacra-900">{CLASES[r.datos.clase]}</p>
            <Barras probabilidades={r.datos.probabilidades} />
            {r.datos.gradcam && <img src={r.datos.gradcam} alt={`Mapa Grad-CAM para la clase ${CLASES[r.datos.clase]}`} className="w-full max-w-xs rounded-xl" />}
          </div>
        )}
      </div>
    </div>
  )
}

function ProbarTexto() {
  const [texto, setTexto] = useState('')
  const [r, ejecutar] = useLlamada()
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-3">
        <label htmlFor="texto-modulo" className="block font-semibold">Prueba con un texto</label>
        <textarea id="texto-modulo" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={2000}
                  className="w-full rounded-xl border border-borde px-3 py-2" placeholder="manchas cafés con anillos concéntricos en las hojas de abajo" />
        <button type="button" className="boton boton-primario" disabled={!texto.trim() || r.cargando} onClick={() => ejecutar(clasificarTexto(texto))}>
          {r.cargando ? 'Clasificando...' : 'Clasificar texto'}
        </button>
      </div>
      <div aria-live="polite">
        {r.error && <Aviso tono="arcilla">{r.error}</Aviso>}
        {r.datos && (
          <div className="space-y-3">
            {r.datos.en_dominio ? (
              <p className="text-lg font-semibold text-chacra-900">{CLASES[r.datos.clase]}</p>
            ) : (
              <Aviso titulo="Fuera de tema">{r.datos.motivo_fuera_de_dominio}.</Aviso>
            )}
            <Barras probabilidades={r.datos.probabilidades} />
            <p className="text-xs text-tierra-700">
              Probabilidad de que trate sobre la papa: {porcentaje(r.datos.prob_papa)}. Términos reconocidos: {r.datos.terminos.join(', ') || 'ninguno'}.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

function ProbarAudio() {
  const [audio, setAudio] = useState(null)
  const [r, ejecutar] = useLlamada()
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-3">
        <p className="font-semibold">Prueba con tu voz</p>
        <GrabadorAudio audio={audio} onCambio={setAudio} />
        <button type="button" className="boton boton-primario" disabled={!audio || r.cargando} onClick={() => ejecutar(transcribirAudio(audio))}>
          {r.cargando ? 'Transcribiendo...' : 'Transcribir y clasificar'}
        </button>
      </div>
      <div aria-live="polite">
        {r.error && <Aviso tono="arcilla">{r.error}</Aviso>}
        {r.datos && (
          <TarjetaTranscripcion audio={r.datos} texto={r.datos.texto}
                                estadoTexto={!r.datos.texto ? null : r.datos.texto.en_dominio ? (r.datos.texto.es_consulta ? 'consulta' : 'usado') : 'fuera_de_tema'} />
        )}
      </div>
    </div>
  )
}

function ProbarClima() {
  const [r, ejecutar] = useLlamada()
  useEffect(() => { ejecutar(obtenerClima()) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (r.error) return <Aviso tono="arcilla">{r.error}</Aviso>
  if (!r.datos) return <p role="status" className="text-sm text-tierra-700">Consultando el pronóstico...</p>
  return <GraficoClima clima={r.datos} />
}

export default function Modulos() {
  const { salud, estado } = useSalud()
  const m = salud?.metricas
  useEffect(() => {
    document.title = 'Módulos | AgroPapa AI'
  }, [])

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <h1 className="text-3xl font-semibold sm:text-4xl">Los cuatro módulos</h1>
      <p className="mt-2 max-w-3xl text-tierra-700">
        Cada modelo se entrenó por separado y el sistema los combina con fusión tardía: la foto pesa 70 % y el texto
        30 %; el clima no cambia el diagnóstico, solo el riesgo de propagación. Las métricas se leen del servidor.
      </p>
      <nav aria-label="Módulos" className="mt-5 flex flex-wrap gap-2 text-sm">
        {[['imagen', 'Imagen'], ['serie', 'Clima'], ['texto', 'Texto'], ['audio', 'Audio']].map(([id, n]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-borde bg-white px-3 py-1 font-semibold text-chacra-700 hover:bg-chacra-50">{n}</a>
        ))}
      </nav>
      {!m && <p role="status" className="mt-6 text-tierra-700">{estado === 'error' ? 'No se pudieron leer las métricas del servidor.' : 'Cargando las métricas del servidor...'}</p>}

      <div className="mt-8 space-y-8">
        <Modulo id="imagen" titulo="Imagen: diagnóstico por foto" modelo={m?.imagen.modelo || 'EfficientNetB0'}
          metricas={m && (
            <>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metrica nombre="Exactitud (test)" valor={porcentaje(m.imagen.test.accuracy)} />
                <Metrica nombre="F1 macro (test)" valor={m.imagen.test.f1_macro.toFixed(3)} />
                <Metrica nombre="AUC macro" valor={m.imagen.test.auc_macro.toFixed(3)} />
                <Metrica nombre="Exactitud en Cajamarca" valor={porcentaje(m.imagen.externo_cajamarca.accuracy)} nota={`${m.imagen.externo_cajamarca.n} fotos externas`} />
              </dl>
              <p className="mt-3 text-sm text-tierra-700">Datos: {m.imagen.dataset}. La caída en fotos de Cajamarca muestra que el modelo aún debe adaptarse a fotos de campo peruanas.</p>
            </>
          )}>
          <ProbarImagen />
        </Modulo>

        <Modulo id="serie" titulo="Clima: pronóstico y riesgo de rancha" modelo={m?.serie.modelo || 'GRU'}
          metricas={m && (
            <>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metrica nombre="Temp. mínima" valor={`± ${m.serie.test.T2M_MIN.MAE.toFixed(1)} °C`} nota="error medio absoluto" />
                <Metrica nombre="Temp. máxima" valor={`± ${m.serie.test.T2M_MAX.MAE.toFixed(1)} °C`} nota="error medio absoluto" />
                <Metrica nombre="Humedad" valor={`± ${m.serie.test.RH2M.MAE.toFixed(1)} %`} nota="error medio absoluto" />
                <Metrica nombre="Riesgo: detección" valor={porcentaje(m.serie.riesgo['Recall favorable o más'])} nota="días de riesgo detectados" />
              </dl>
              <p className="mt-3 text-sm text-tierra-700">Datos: {m.serie.dataset}. El modelo de riesgo prefiere avisar de más (falsas alarmas: {porcentaje(m.serie.riesgo['Falsas alarmas'])}) a dejar pasar un día de riesgo.</p>
            </>
          )}>
          <ProbarClima />
        </Modulo>

        <Modulo id="texto" titulo="Texto: lo que describes" modelo={m?.texto.modelo || 'TF-IDF + LR'}
          metricas={m && (
            <>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metrica nombre="F1 macro (test)" valor={m.texto.test['Test F1 macro'].toFixed(3)} />
                <Metrica nombre="Exactitud (test)" valor={porcentaje(m.texto.test['Test accuracy'])} />
                <Metrica nombre="Frases coloquiales" valor={porcentaje(m.texto.test['Coloquial accuracy'])} nota="exactitud" />
                <Metrica nombre="Umbral de papa" valor={m.texto.umbral_papa} nota={`y ${m.texto.min_terminos} términos como mínimo`} />
              </dl>
              <p className="mt-3 text-sm text-tierra-700">Datos: {m.texto.dataset}.</p>
            </>
          )}>
          <ProbarTexto />
        </Modulo>

        <Modulo id="audio" titulo="Audio: tu nota de voz" modelo={m?.audio.modelo_whisper.split('/').pop() || 'whisper-tiny'}
          metricas={m && (
            <>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {m.audio.whisper.slice(0, 2).map((w) => (
                  <Metrica key={w.modelo} nombre={`WER relativo ${w.modelo}`} valor={`${w['WER relativo (%)']} %`} nota="frente a whisper-large-v3-turbo" />
                ))}
                {m.audio.pipeline && (
                  <>
                    <Metrica nombre="Voz a clase: F1 macro" valor={m.audio.pipeline['Todos: F1 macro'].toFixed(3)} nota={m.audio.pipeline['Transcripción']} />
                    <Metrica nombre="Voz a clase: exactitud" valor={porcentaje(m.audio.pipeline['Evaluación: accuracy'])} />
                  </>
                )}
              </dl>
              <p className="mt-3 text-sm text-tierra-700">Datos: {m.audio.dataset}.</p>
            </>
          )}>
          <ProbarAudio />
        </Modulo>
      </div>
    </div>
  )
}
