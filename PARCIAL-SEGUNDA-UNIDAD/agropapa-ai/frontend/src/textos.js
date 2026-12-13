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
  poco_favorable: { nombre: 'Poco favorable', color: '#4f8a5b', fondo: 'bg-chacra-50', texto: 'text-chacra-700', borde: 'border-chacra-300' },
  favorable: { nombre: 'Favorable', color: '#c8922e', fondo: 'bg-ocre-100', texto: 'text-ocre-700', borde: 'border-ocre-300' },
  muy_favorable: { nombre: 'Muy favorable', color: '#b4513a', fondo: 'bg-arcilla-100', texto: 'text-arcilla-700', borde: 'border-arcilla-500' },
}

export const CONFIANZA = {
  alta: { nombre: 'Alta', descripcion: 'La foto y la descripción coinciden.', color: 'bg-chacra-700', texto: 'text-chacra-700' },
  media: { nombre: 'Media', descripcion: 'El resultado se basa en una sola fuente.', color: 'bg-ocre-500', texto: 'text-ocre-700' },
  baja: { nombre: 'Baja', descripcion: 'La foto y la descripción no coinciden.', color: 'bg-arcilla-500', texto: 'text-arcilla-700' },
}

export const RIESGO_PROPAGACION = {
  alta: { nombre: 'Alto', clase: 'bg-arcilla-100 text-arcilla-700 border-arcilla-500' },
  media: { nombre: 'Medio', clase: 'bg-ocre-100 text-ocre-700 border-ocre-300' },
  baja: { nombre: 'Bajo', clase: 'bg-chacra-50 text-chacra-700 border-chacra-300' },
}

export function porcentaje(p) {
  return `${Math.round(p * 100)} %`
}

export function fechaCorta(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' })
}
