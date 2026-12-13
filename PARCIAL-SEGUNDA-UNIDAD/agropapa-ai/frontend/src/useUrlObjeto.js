import { useEffect, useMemo, useRef } from 'react'

/**
 * URL temporal para mostrar un archivo (foto o audio). La URL anterior se libera cuando el archivo
 * cambia; no se libera en la limpieza del efecto porque el modo estricto de React la ejecuta de más
 * y la imagen quedaría apuntando a una URL ya liberada.
 */
export function useUrlObjeto(archivo) {
  const url = useMemo(() => (archivo ? URL.createObjectURL(archivo) : null), [archivo])
  const anterior = useRef(null)
  useEffect(() => {
    if (anterior.current && anterior.current !== url) URL.revokeObjectURL(anterior.current)
    anterior.current = url
  }, [url])
  return url
}
