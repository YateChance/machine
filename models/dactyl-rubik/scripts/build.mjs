import { build } from 'esbuild'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { finishes } from '../src/cad/materials.js'

async function packFinish([key,id]) {
  const root = `pbr/shipped/${id}`
  const manifest = JSON.parse(await readFile(`${root}/manifest.json`,'utf8'))
  const images = await Promise.all(['basecolor','normal','orm'].map(async name=>{
    const path = `game/${name}.png`
    const bytes = await readFile(`${root}/${path}`)
    assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.files[path],`${id}/${path}`)
    return [name,`data:image/png;base64,${bytes.toString('base64')}`]
  }))
  return [key,{sizeM:manifest.sizeM,...Object.fromEntries(images)}]
}

const assets = Object.fromEntries(await Promise.all(Object.entries(finishes).map(packFinish)))
const jobs = [build({entryPoints:['src/main.js'],bundle:true,format:'iife',target:'es2022',minify:true,write:false,legalComments:'none',
  define:{PBR_ASSETS:JSON.stringify(assets)}}),
  readFile('src/ui/style.css','utf8'),readFile('src/ui/han.woff2'),readFile('src/ui/inter.woff2'),readFile('refs/OFL.txt','utf8'),readFile('src/ui/inter-OFL.txt','utf8'),readFile('node_modules/three/LICENSE','utf8')]
const [bundle,css,han,inter,...licenses] = await Promise.all(jobs)
const fonts = [['Han',han],['Inter',inter]].map(([family,data])=>`@font-face{font-family:${family};font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64,${data.toString('base64')}) format('woff2')}`).join('')
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dactyl Studio · 灵巧手装配工作台</title><style>${fonts}${css}</style></head><body><main id="stage"><canvas id="cad-canvas"></canvas></main><script>${bundle.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')}</script><!--${licenses.join('\n').replaceAll('--','—')}--></body></html>`
const size = Buffer.byteLength(html)
assert.ok(size<=10_000_000,`Offline HTML exceeds 10 MB: ${size} bytes`)
await mkdir('dist',{recursive:true})
await writeFile('dist/index.html',html)
console.log(`dist/index.html · ${(size/1048576).toFixed(2)} MiB`)
