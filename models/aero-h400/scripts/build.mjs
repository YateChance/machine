import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { checkFontCoverage, subsetFont } from '../templates/check-fonts-and-gif.mjs'
import { createModel, resolvedProfile } from '../src/model.js'

const text = file=>readFileSync(file,'utf8')
const base64 = file=>readFileSync(file).toString('base64')
const index=JSON.parse(text('pbr/index.json'))
const files=['pearl','carbon','titanium','gold','heat','rubber']
const assets=Object.fromEntries(index.map(({name},order)=>[files[order],Object.fromEntries(['basecolor','normal','roughness','metallic','height','ao'].map(channel=>[channel,`data:image/png;base64,${base64(`pbr/${name}/master/${channel}.png`)}`]))]))
const model=createModel()
const bom=model.parts.map(({object,frame,pose,...part})=>part)
const texts = [JSON.stringify(bom),...readdirSync('src',{recursive:true}).filter(file=>file.endsWith('.js')).map(file=>text(`src/${file}`)), 'AERO H400 · 旋翼动力实验室 0123456789 ± ° × − %'].map(content=>[...new Set(content)].join(''))
const fonts=['refs/inter.woff2','refs/han.woff2']
const coverage=checkFontCoverage({woff2Files:fonts,texts})
if (!coverage.ok) {
  const destination = 'refs/aviation.woff2'
  subsetFont({sourceTtf:process.env.CJK_FONT_TTF,outWoff2:destination,texts:coverage.missingChars})
  fonts.push(destination)
}
const fontReport=checkFontCoverage({woff2Files:fonts,texts})
assert.ok(fontReport.ok)
const styles=fonts.map((file,index)=>`@font-face{font-family:${index?'Hans':'Inter'};font-style:normal;font-weight:100 900;src:url(data:font/woff2;base64,${base64(file)}) format('woff2');font-display:block${index===2?';unicode-range:'+coverage.missingCodePoints.map(code=>'U+'+code.toString(16)).join(','):''}}`).join('')
const result=await build({entryPoints:['src/app.js'],bundle:true,write:false,legalComments:'none',format:'iife',target:'es2022',minify:true,define:{PBR_ASSETS:JSON.stringify(assets)}})
const markup=`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#191d22"><title>AERO H400 · 旋翼动力实验室</title><style>${styles}${text('src/studio.css')}</style></head><body class="lab"><div id="app"></div><script>${result.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')}</script></body></html>`
const metadata={offlineBytes:Buffer.byteLength(markup),sha256:createHash('sha256').update(markup).digest('hex'),fonts,fontReport,parts:bom.length,partNumbers:new Set(bom.map(part=>part.partNumber)).size}
assert.ok(metadata.offlineBytes<10_000_000)
mkdirSync('dist',{recursive:true})
writeFileSync('dist/index.html',markup)
for (const [name,data] of Object.entries({bom,build:metadata,profile:resolvedProfile}))writeFileSync(`dist/${name}.json`,JSON.stringify(data,null,2)+'\n')
console.log(metadata)
