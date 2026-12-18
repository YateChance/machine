import { build } from 'esbuild'
import { readFile, mkdir, writeFile } from 'node:fs/promises'

const [bundle, styles, font, license] = await Promise.all([
  build({ entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, target: 'es2022', format: 'iife', legalComments: 'inline' }),
  readFile('src/ui/workbench.css', 'utf8'), readFile('src/ui/han.woff2', 'base64'), readFile('src/ui/OFL.txt', 'utf8')
])
const script = bundle.outputFiles[0].text.replaceAll('</script', '<\\/script')
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DEX-HAND MK-IV | 灵巧手装配工作台</title><link rel="icon" href="data:,">
<style>@font-face{font-family:Han;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900;font-display:swap}
${styles}</style></head><body><div id="app"></div><script>${script}</script><script type="text/plain" id="font-license">${license}</script></body></html>`
const bytes = Buffer.byteLength(html)
if (bytes > 12_000_000) throw new Error('Single-file budget exceeded')
await mkdir('dist', { recursive: true })
await writeFile('dist/index.html', html)
console.log(`dist/index.html · ${bytes.toLocaleString('en-US')} bytes`)
