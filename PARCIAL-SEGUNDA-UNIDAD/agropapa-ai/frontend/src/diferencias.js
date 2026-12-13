// Diferencia por palabras entre la transcripción de Whisper y la corregida por el diccionario,
// para resaltar las correcciones (subsecuencia común más larga).

/**
 * Devuelve las partes de la transcripción corregida:
 * { texto, cambiado: false } o { texto, cambiado: true, original } (lo que Whisper había escrito).
 */
export function diferenciasPorPalabra(original = '', corregida = '') {
  const a = original.split(/\s+/).filter(Boolean)
  const b = corregida.split(/\s+/).filter(Boolean)
  const n = a.length
  const m = b.length
  const lcs = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }

  // 1) Operaciones: igual, borrar (solo en la original) e insertar (solo en la corregida).
  const ops = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ tipo: 'igual', palabra: b[j] }); i++; j++
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      ops.push({ tipo: 'borrar', palabra: a[i++] })
    } else {
      ops.push({ tipo: 'insertar', palabra: b[j++] })
    }
  }
  while (i < n) ops.push({ tipo: 'borrar', palabra: a[i++] })
  while (j < m) ops.push({ tipo: 'insertar', palabra: b[j++] })

  // 2) Cada tramo seguido de borrados e inserciones es una corrección.
  const partes = []
  let borradas = []
  let insertadas = []
  const cerrar = () => {
    if (insertadas.length) partes.push({ texto: insertadas.join(' '), cambiado: true, original: borradas.join(' ') })
    borradas = []
    insertadas = []
  }
  for (const op of ops) {
    if (op.tipo === 'igual') {
      cerrar()
      partes.push({ texto: op.palabra, cambiado: false })
    } else if (op.tipo === 'borrar') {
      borradas.push(op.palabra)
    } else {
      insertadas.push(op.palabra)
    }
  }
  cerrar()
  return partes
}
