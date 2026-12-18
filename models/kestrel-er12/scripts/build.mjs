import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { deflateSync } from 'node:zlib'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { generate } from '../src/model.js'
import { assemble } from '../src/assembly.js'
import { labels } from '../src/labels.js'
import { checkFontCoverage, subsetFont } from '../templates/check-fonts-and-gif.mjs'
import { bakeCurvatureAndCavity } from '../templates/kit/hs/surface-bake.js'
import { geometryGates, hash, sourceHash } from './gates.mjs'
import { catalog } from './catalog.mjs'

await mkdir('dist',{recursive:true})
await mkdir('.runtime/fonts',{recursive:true})
const pbr=JSON.parse(await readFile('pbr/manifest.json','utf8'))
assert.ok(pbr.pbrRebuildDeterministic && pbr.version==='2.1.0' && pbr.families.length===6)
assert.equal(hash(await readFile('pbr/generate.ts')),pbr.generatorHash,'Run npm run pbr')
const textures={}
for(const family of pbr.families) {
  const maps={}
  for(const [channel,record] of Object.entries(family.maps)) {
    const bytes=await readFile(record.path)
    assert.equal(hash(bytes),record.sha256,record.path)
    maps[channel]=bytes.toString('base64')
  }
  textures[family.id]={params:family.context.params,...maps}
}
const data=await generate()
const model=assemble(data)
const stats=geometryGates(model), spatial=catalog(model,data.records)
for (const geometry of data.geometries) {
  bakeCurvatureAndCavity(geometry,{unitToMm:1,weld:.0002,cavityRays:14,cavityRadius:5,rayBias:.032})
}
const buffer=array=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)
const binary=Buffer.concat(data.geometries.flatMap(({attributes})=>[
  buffer(attributes.position.array),buffer(attributes.uv.array),
  buffer(Int16Array.from(attributes.normal.array,value=>Math.round(value*32767))),
  buffer(Int8Array.from(attributes.aCurvature.array,value=>Math.round(value*127))),
  buffer(Uint8Array.from(attributes.aCavityAO.array,value=>Math.round(value*255)))
]))
const fonts=[],faces=[]
let needed=[...new Set(labels)].join('')
for(const key of ['inter','han','additional','mechanical','technical','automotive','supplement','coachwork']) {
  if(!needed) break
  const sourceTtf=`refs/${key}.woff2`,outWoff2=`.runtime/fonts/${key}.woff2`
  const {missingChars}=checkFontCoverage({woff2Files:[sourceTtf],texts:needed})
  const texts=[...needed].filter(char=>!missingChars.includes(char)).join('')
  if(!texts) continue
  subsetFont({sourceTtf,outWoff2,texts})
  fonts.push(outWoff2)
  const font=await readFile(outWoff2)
  const range=[...texts].map(char=>`U+${char.codePointAt(0).toString(16)}`).join(',')
  faces.push(`@font-face{font-family:Studio;src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2');unicode-range:${range};font-display:swap}`)
  needed=missingChars.join('')
}
const coverage=checkFontCoverage({woff2Files:fonts,texts:labels})
assert.ok(coverage.ok,coverage.missingChars.join(''))
const source=await sourceHash()
const {records}=data
const metadata={records,textures,sourceHash:source,counts:data.geometries.map(geometry=>geometry.attributes.position.count),
  diagnostics:{ok:stats.uv.ok && !spatial.overlaps && !spatial.floating,...spatial,uv:stats.uv,
    maxFlatPanelDistortionDeg:stats.maxFlatPanelDistortionDeg,manifoldChecks:stats.manifoldChecks.length}}
const archive=deflateSync(binary,{level:9}).toString('base64')
const {outputFiles}=await build({entryPoints:['src/main.js'],bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,write:false,legalComments:'none'})
const script=outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const css=await readFile('src/studio.css','utf8')
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="color-scheme" content="dark light"><title>KESTREL-ER12</title><link rel="icon" href="data:,"><style>${faces.join('')}${css}</style></head><body><main></main><aside hidden></aside><nav></nav><script id="asset" type="application/json">${JSON.stringify({metadata,archive})}</script><script type="module">${script}</script></body></html>`
const offlineBytes=Buffer.byteLength(html)
assert.ok(offlineBytes<9500000,`Offline budget exceeded: ${offlineBytes}`)
await writeFile('dist/index.html',html)
const report={offlineBytes,sha256:hash(html),sourceHash:source,partCount:records.length,triangles:stats.uv.triangleCount,coverage,
  bytes:{geometryBase64:archive.length,fontCss:Buffer.byteLength(faces.join('')),textures:JSON.stringify(textures).length,
    script:Buffer.byteLength(script),records:Buffer.byteLength(JSON.stringify(records))},pbrHash:hash(await readFile('pbr/manifest.json'))}
await writeFile('dist/manifest.json',JSON.stringify(report,null,2))
await writeFile('dist/bom.json',JSON.stringify(records,null,2))
console.log(report)
