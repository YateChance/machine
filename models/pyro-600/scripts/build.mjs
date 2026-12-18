import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {checkFontCoverage,subsetFont} from '../templates/check-fonts-and-gif.mjs'
import {createModel,bom} from '../src/model.js'
import assert from 'node:assert/strict'

const read=path=>readFileSync(path,'utf8')
const encode=path=>readFileSync(path).toString('base64')
const model=createModel(),list=bom(model)
const materials=JSON.parse(read('pbr/manifest.json'))
const sources=materials.map(item=>Object.fromEntries(item.channels.map(channel=>{
  const file=`pbr/${item.id}/${channel}.png`
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),item.hash[channel])
  return [channel,`data:image/png;base64,${encode(file)}`]
})))
const styles=read('src/studio.css')
const texts=[...readdirSync('src',{recursive:true}).filter(file=>/\.(css|js)$/.test(file)).map(file=>read(`src/${file}`)),JSON.stringify(list),'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789° × mm °C rpm ℃']
const fonts=['inter','han','additional','mechanical','supplement','technical']
const coverage=()=>checkFontCoverage({woff2Files:fonts.map(id=>`refs/${id}.woff2`),texts})
const initial=coverage()
if(!initial.ok) {
  const sourceTtf=['/root/autodl-tmp/dactyl-rubik-cad-codex/.runtime/noto.ttf',process.env.CJK_FONT_TTF,'/root/autodl-tmp/aero-core-codex/.runtime/fonts/SC400.ttf'].find(path=>path&&existsSync(path))
  subsetFont({sourceTtf,outWoff2:'refs/oven.woff2',texts:initial.missingChars})
  fonts.push('oven')
}
const result=coverage()
assert.ok(result.ok)
const css=fonts.map((id,index)=>`@font-face{font-family:${index?'Oven'+index:'Inter'};font-weight:100 900;font-style:normal;font-display:swap;src:url(data:font/woff2;base64,${encode(`refs/${id}.woff2`)}) format('woff2')}`).join('')+styles.replaceAll('Inter,Oven,sans-serif',`Inter,${fonts.slice(1).map((id,index)=>'Oven'+(index+1)).join(',')},sans-serif`)
const built=await build({entryPoints:['src/app.js'],format:'esm',bundle:true,write:false,minify:true,target:'es2022',legalComments:'none',define:{__TEXTURES__:JSON.stringify(sources)}})
const js=built.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PYRO–600 Pro · 对流烤炉机械实验室</title><style>${css}</style></head><body><script type="module">${js}</script></body></html>`
const stats={offlineBytes:Buffer.byteLength(html),sha256:createHash('sha256').update(html).digest('hex'),fontCoverage:result,embeddedFonts:fonts,masters:sources.length*6}
assert.ok(stats.offlineBytes<10000000)
mkdirSync('dist',{recursive:true});mkdirSync('captures/audit',{recursive:true})
writeFileSync('dist/index.html',html)
writeFileSync('captures/audit/bundle.json',JSON.stringify(stats,null,2)+'\n')
console.log(stats)
