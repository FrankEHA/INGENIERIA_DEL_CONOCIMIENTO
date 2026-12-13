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

- **Logo:** `public/logo-papa.png` (original del equipo). La página usa versiones WebP optimizadas
  (`logo-agropapa.webp` y `@2x`, de 18 y 43 KB frente a 646 KB) y un favicon con la hoja. El texto del logo es verde
  muy oscuro, así que va sobre fondo claro: cabecera blanca y, en el pie oscuro, sobre una placa blanca.
- **Paleta:** noche `#071B2B` (portada y pie), bosque `#1F6F5F` (botones y enlaces), jade `#2FA084`, menta
  `#6FCF97` (acentos sobre oscuro), turquesa `#167D8D`, celeste `#B9E4E8` y niebla `#EEEEEE` (fondo), con los grises
  de texto `#222831` y `#393E46`. Contraste medido: bosque sobre blanco 6.0:1, menta sobre noche 9.2:1, celeste sobre
  noche 12.8:1 y tinta sobre niebla 12.8:1. El jade (3.2:1 sobre blanco) solo se usa en detalles.
- **Colores de estado:** bien (verdes de la paleta), alerta (ámbar) y peligro (óxido). Se usan solo para el riesgo y la
  confianza, siempre con su texto, y sus tonos de texto superan 4.5:1.
- **Tipografía:** Outfit (sans geométrica, afín a la letra del logo) para los títulos y Manrope para el texto,
  empaquetadas con Fontsource, sin depender de Google Fonts.
- **Gráfico del clima:** tres gráficos pequeños, uno por variable y cada uno con su propio eje, en lugar de uno con dos ejes.
  La temperatura usa óxido y azul acero, validados para daltonismo (el turquesa de la paleta no alcanza el croma mínimo
  para distinguir dos series); humedad y lluvia, que tienen una sola serie, usan el turquesa. Cada gráfico tiene una tabla
  con los mismos datos.
- **Accesibilidad:** enlace "Saltar al contenido", foco visible (turquesa sobre claro, menta sobre oscuro), etiquetas en
  los formularios, textos alternativos en las imágenes y anuncios `aria-live` para los resultados.
