// Prueba de punta a punta contra el Space real y capturas de pantalla (escritorio y celular).
// Uso:  npm run dev   (en otra terminal)   y luego   node scripts/capturas.mjs <audio.wav>
// Usa el Chrome instalado (playwright-core, canal "chrome"); el micrófono es falso y reproduce el WAV dado.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SALIDA = resolve('capturas')
const MUESTRAS = resolve('../backend/modelos/imagen/muestras')
const FOTO_TARDIO = `${MUESTRAS}/late blight (114).JPG`
const FOTO_SANA = `${MUESTRAS}/healthy (53).jpg`
const AUDIO = process.argv[2]
mkdirSync(SALIDA, { recursive: true })

const navegador = await chromium.launch({
  channel: 'chrome',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(AUDIO ? [`--use-file-for-fake-audio-capture=${AUDIO}`] : [])],
})

const problemas = []
async function nuevaPagina(opciones) {
  const contexto = await navegador.newContext({ ...opciones, locale: 'es-PE', permissions: ['microphone'] })
  const pagina = await contexto.newPage()
  pagina.on('console', (m) => m.type() === 'error' && problemas.push(`consola: ${m.text()}`))
  pagina.on('requestfailed', (r) => problemas.push(`petición fallida: ${r.url()} ${r.failure()?.errorText}`))
  return pagina
}

async function captura(pagina, nombre) {
  await pagina.evaluate(() => window.scrollTo(0, 0))
  await pagina.waitForTimeout(300)
  await pagina.screenshot({ path: `${SALIDA}/${nombre}.png`, fullPage: true })
  console.log('captura', nombre)
}

async function diagnosticar(pagina, { foto, texto, grabarSegundos }) {
  await pagina.goto(`${BASE}/diagnostico`)
  await pagina.locator('input[type=file][accept="image/*"]').first().setInputFiles(foto)
  if (texto) await pagina.getByLabel('O escríbelo').fill(texto)
  if (grabarSegundos) {
    await pagina.getByRole('button', { name: 'Grabar nota de voz' }).click()
    await pagina.getByText(/Grabando \d/).waitFor()
    await pagina.waitForTimeout(grabarSegundos * 1000)
    await pagina.getByRole('button', { name: 'Detener grabación' }).click()
    await pagina.locator('audio').waitFor()
  }
  const t = Date.now()
  await pagina.getByRole('button', { name: 'Diagnosticar' }).click()
  await pagina.locator('#titulo-diagnostico').waitFor({ timeout: 180000 })
  await pagina.locator('img[alt^="Mapa Grad-CAM"]').waitFor()
  await pagina.waitForTimeout(800) // animación de los gráficos
  const diag = await pagina.locator('#titulo-diagnostico').innerText()
  const confianza = await pagina.getByText(/^Confianza:/).innerText()
  console.log(`  -> ${diag} | ${confianza} | ${((Date.now() - t) / 1000).toFixed(1)} s en el navegador`)
}

// ---------------- escritorio
const escritorio = await nuevaPagina({ viewport: { width: 1366, height: 900 } })

// aviso de "Despertando el servidor": se simula una respuesta lenta de /salud
await escritorio.route('**/salud', async (ruta) => { await new Promise((r) => setTimeout(r, 6000)); await ruta.continue().catch(() => {}) })
await escritorio.goto(BASE)
await escritorio.getByText('Despertando el servidor, puede tardar hasta un minuto.').waitFor({ timeout: 8000 })
await escritorio.screenshot({ path: `${SALIDA}/escritorio-0-despertando.png` })
console.log('captura escritorio-0-despertando')
await escritorio.unroute('**/salud')
await escritorio.getByText('Despertando el servidor').waitFor({ state: 'detached', timeout: 60000 })

await escritorio.getByText(/Humedad \d/).first().waitFor({ timeout: 60000 })
await captura(escritorio, 'escritorio-1-inicio')

console.log('Diagnóstico solo con foto')
await diagnosticar(escritorio, { foto: FOTO_TARDIO })
await captura(escritorio, 'escritorio-2-diagnostico-foto')

if (AUDIO) {
  console.log('Diagnóstico con foto y audio grabado')
  await diagnosticar(escritorio, { foto: FOTO_TARDIO, grabarSegundos: 11 })
  await captura(escritorio, 'escritorio-3-diagnostico-foto-audio')
}

console.log('Diagnóstico con foto y texto')
await diagnosticar(escritorio, { foto: FOTO_TARDIO, texto: 'Las hojas tienen manchas negras y una pelusilla blanca en el envés después de las lluvias' })
await captura(escritorio, 'escritorio-4-diagnostico-foto-texto')

console.log('Diagnóstico con foto y texto que se contradicen (confianza baja)')
await diagnosticar(escritorio, { foto: FOTO_SANA, texto: 'Creo que le cayó la rancha a mi papa, las hojas tienen manchas negras' })
await captura(escritorio, 'escritorio-5-confianza-baja')

await escritorio.goto(`${BASE}/modulos`)
await escritorio.getByText('Exactitud (test)').first().waitFor({ timeout: 60000 })
await escritorio.locator('.recharts-surface').first().waitFor({ timeout: 60000 })
await escritorio.waitForTimeout(800)
await captura(escritorio, 'escritorio-6-modulos')

await escritorio.goto(`${BASE}/acerca`)
await escritorio.getByText(/versión 1.0/).first().waitFor({ timeout: 60000 })
await captura(escritorio, 'escritorio-7-acerca')

// navegación con teclado: el primer Tab enfoca "Saltar al contenido"
await escritorio.goto(`${BASE}/diagnostico`)
await escritorio.getByRole('button', { name: 'Diagnosticar' }).waitFor()
const recorrido = []
for (let k = 0; k < 9; k++) {
  await escritorio.keyboard.press('Tab')
  recorrido.push(await escritorio.evaluate(() => {
    const e = document.activeElement
    return `${e.tagName.toLowerCase()}: ${(e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || '').trim().slice(0, 40)}`
  }))
}
console.log('recorrido con Tab:', recorrido.join(' | '))
await escritorio.keyboard.press('Shift+Tab')
await escritorio.screenshot({ path: `${SALIDA}/escritorio-8-foco-teclado.png` })
console.log('captura escritorio-8-foco-teclado')

// ---------------- celular
const celular = await nuevaPagina({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await celular.goto(BASE)
await celular.getByText(/Humedad \d/).first().waitFor({ timeout: 60000 })
await captura(celular, 'celular-1-inicio')
await celular.getByRole('button', { name: 'Menú' }).click()
await celular.screenshot({ path: `${SALIDA}/celular-2-menu.png` })
console.log('captura celular-2-menu')

console.log('Celular: diagnóstico con foto y texto')
await diagnosticar(celular, { foto: FOTO_TARDIO, texto: 'manchas negras con pelusilla blanca en el envés' })
const camara = await celular.getByRole('button', { name: 'Tomar foto con la cámara' }).count()
console.log('botón "Tomar foto con la cámara" visible en celular:', camara > 0)
await captura(celular, 'celular-3-diagnostico')
const desborde = await celular.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
console.log('desborde horizontal en celular (px):', desborde)

await navegador.close()
console.log(problemas.length ? `PROBLEMAS:\n${problemas.join('\n')}` : 'Sin errores de consola ni peticiones fallidas.')
