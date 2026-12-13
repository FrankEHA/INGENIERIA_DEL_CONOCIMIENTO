# AgroPapa AI: frontend

Página web en React que consume la API del Space de Hugging Face (`WalkerRD/agropapa-ai`).

- Vite, React, Tailwind CSS y Recharts. Rutas con React Router.
- Páginas: **Inicio**, **Diagnóstico**, **Módulos** y **Acerca de**.
- Al cargar consulta `/salud`; si tarda más de 3 s, muestra "Despertando el servidor, puede tardar hasta un minuto" y reintenta cada 5 s, hasta 2 minutos.

## Uso en local

```
cp .env.example .env        # VITE_API_URL=https://walkerrd-agropapa-ai.hf.space
npm install
npm run dev                 # http://localhost:5173
```

El Space solo acepta peticiones de los orígenes de su variable `ORIGENES_PERMITIDOS`. Hoy esa variable incluye
`http://localhost:5173`; para Vercel hay que agregar su dominio.

## Pruebas y capturas

`npm run capturas -- <audio.wav>` (con `npm run dev` corriendo) hace tres diagnósticos contra el Space real (solo foto,
foto y audio grabado, foto y texto) y uno con confianza baja. También prueba el aviso de servidor dormido, la navegación con
teclado y el ancho de celular, y guarda las capturas en `capturas/`. Usa el Chrome instalado y un micrófono falso que
reproduce el WAV.

## Despliegue en Vercel

- Directorio raíz: `frontend`; comando de build: `npm run build`; salida: `dist`.
- Variable de entorno: `VITE_API_URL`.
- `vercel.json` redirige todas las rutas a `index.html`, porque la aplicación es de una sola página.

## Decisiones de diseño

- **Paleta andina:** verdes de chacra, tierra y ocre sobre crema. Los colores de texto cumplen el contraste AA.
- **Gráfico del clima:** tres gráficos pequeños, uno por variable y cada uno con su propio eje, en lugar de uno con dos ejes. Los colores de temperatura se validaron para daltonismo; el verde, el ocre y la arcilla se reservan para los niveles de riesgo, que siempre van con su texto. Cada gráfico tiene una tabla con los mismos datos.
- **Accesibilidad:** enlace "Saltar al contenido", foco visible, etiquetas en los formularios, textos alternativos en las imágenes y anuncios `aria-live` para los resultados.
