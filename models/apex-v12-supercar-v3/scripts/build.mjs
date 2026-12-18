import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createModel } from '../src/model.js'
import { auditSpatial } from '../src/spatial-audit.js'

const model = createModel()
const { supports, disconnectedParts, overlapPairs } = auditSpatial(model.parts)
if (disconnectedParts.length || overlapPairs.length) throw Error(JSON.stringify({ disconnectedParts, overlapPairs }))

const families = { white: 'glacier_white_lacquer', carbon: 'forged_carbon_weave', silver: 'cnc_brushed_aluminum',
  gold: 'champagne_gold_anodize', heat: 'inconel_heat_exhaust', rubber: 'dark_rubber_alcantara' }
const maps = {}
for (const [id, family] of Object.entries(families)) {
  maps[id] = {}
  for (const channel of ['basecolor', 'roughness', 'metallic', 'normal', 'height', 'ao']) {
    const bytes = await readFile(`pbr/shipped/${family}/master/${channel}.png`)
    maps[id][channel] = `data:image/png;base64,${bytes.toString('base64')}`
  }
}
let fonts = ''
for (const name of ['inter', 'han', 'automotive', 'technical', 'supplement', 'additional', 'mechanical', 'coachwork']) {
  const bytes = await readFile(`refs/${name}.woff2`).catch(() => null)
  if (bytes) fonts += `@font-face{font-family:${name};src:url(data:font/woff2;base64,${bytes.toString('base64')}) format('woff2');font-weight:100 900;font-display:swap;}`
}
const output = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true,
  legalComments: 'none', write: false, target: 'es2022', define: { PBR_MAPS: JSON.stringify(maps), SUPPORT_MAP: JSON.stringify(supports) } })
const styles = await readFile('src/studio.css', 'utf8')
const html = (await readFile('src/index.html', 'utf8')).replace('STUDIO_CSS', () => fonts + '\n' + styles)
function escapeScript(text) { return text.replace(/<\/script/gi, '<\\/script') }
async function writeBundle() {
  const packed = html.replace('STUDIO_JS', () => escapeScript(output.outputFiles[0].text))
  await mkdir('dist', { recursive: true })
  await writeFile('dist/index.html', packed)
  console.log(resolve('dist/index.html'), (Buffer.byteLength(packed) / 1e6).toFixed(2), 'MB')
}
await writeBundle()
