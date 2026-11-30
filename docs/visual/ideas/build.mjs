// Packs the mock-ups into one page: node docs/visual/ideas/build.mjs <out.html> [folder] [title]
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const [out, folder = 'ideas', title = 'Seis ideas para Greenbook'] = process.argv.slice(2)
if (!out) throw new Error('Falta la ruta del HTML de salida')
const root = fileURLToPath(new URL('../../../', import.meta.url))

// The app follows the system's light. Here «Día» and «Noche» are buttons, so its night rules hang from a class.
const nightByClass = {
  name: 'night-by-class',
  enforce: 'pre',
  transform(code, id) {
    if (!/src[\\/]styles[\\/]\w+\.css$/.test(id)) return
    return code
      .split('@media (prefers-color-scheme: dark) {')
      .map((part, i) => (i ? part.replace(/^(\s*):root \{/, '$1& {') : part))
      .join('html.noche {')
  },
}

const result = await build({
  root,
  configFile: false,
  logLevel: 'warn',
  publicDir: false,
  resolve: { alias: { '@': fileURLToPath(new URL('../../../src', import.meta.url)) } },
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [nightByClass, react(), tailwindcss()],
  build: {
    write: false,
    assetsInlineLimit: 10_000_000,
    cssCodeSplit: false,
    rollupOptions: { input: fileURLToPath(new URL(`../${folder}/main.tsx`, import.meta.url)), output: { format: 'iife' } },
  },
})
const { output } = Array.isArray(result) ? result[0] : result
const js = output.filter((file) => file.type === 'chunk').map((file) => file.code).join('\n')
const css = output.filter((file) => file.fileName.endsWith('.css')).map((file) => String(file.source)).join('\n')
if (!js || !css) throw new Error('Falta el código o los estilos')

writeFileSync(out, `<title>${title}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>${css.replaceAll('</style', '<\\/style')}</style>
<div id="root"></div>
<script>${js.replaceAll('</script', '<\\/script')}</script>
`)
console.log(`${out}: ${Math.round((js.length + css.length) / 1024)} KB`)
