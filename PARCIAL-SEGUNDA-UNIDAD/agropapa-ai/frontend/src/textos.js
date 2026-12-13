// Nombres legibles de las clases, niveles y estados que devuelve la API.

export const CLASES = {
  tizon_tardio: 'Tizón tardío (rancha)',
  tizon_temprano: 'Tizón temprano (alternaria)',
  sana: 'Hoja sana',
  rancha_papa: 'Rancha',
  tizon_temprano_papa: 'Tizón temprano (alternaria)',
  buenas_practicas_papa: 'Consulta de buenas prácticas',
}

export const NIVELES_CLIMA = {
  poco_favorable: { nombre: 'Poco favorable', color: '#2fa084', fondo: 'bg-bien-100', texto: 'text-bien-700', borde: 'border-bien-500' },
  favorable: { nombre: 'Favorable', color: '#c48a1f', fondo: 'bg-alerta-100', texto: 'text-alerta-700', borde: 'border-alerta-500' },
  muy_favorable: { nombre: 'Muy favorable', color: '#b4472f', fondo: 'bg-peligro-100', texto: 'text-peligro-700', borde: 'border-peligro-500' },
}

export const CONFIANZA = {
  alta: { nombre: 'Alta', descripcion: 'La foto y la descripción coinciden.', color: 'bg-bien-500', texto: 'text-bien-700' },
  media: { nombre: 'Media', descripcion: 'El resultado se basa en una sola fuente.', color: 'bg-alerta-500', texto: 'text-alerta-700' },
  baja: { nombre: 'Baja', descripcion: 'La foto y la descripción no coinciden.', color: 'bg-peligro-500', texto: 'text-peligro-700' },
}

export const RIESGO_PROPAGACION = {
  alta: { nombre: 'Alto', clase: 'bg-peligro-100 text-peligro-700 border-peligro-500' },
  media: { nombre: 'Medio', clase: 'bg-alerta-100 text-alerta-700 border-alerta-300' },
  baja: { nombre: 'Bajo', clase: 'bg-bien-100 text-bien-700 border-bien-300' },
}

export function porcentaje(p) {
  return `${Math.round(p * 100)} %`
}

export function fechaCorta(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' })
}
