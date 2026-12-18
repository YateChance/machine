import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { checkFontCoverage, subsetFont } from '../templates/check-fonts-and-gif.mjs'
import { families, channels } from '../src/finish.js'
import assert from 'node:assert/strict'
import { bundleSignature } from './fingerprint.mjs'

const read=path=>readFileSync(path,'utf8')
const data=path=>readFileSync(path).toString('base64')
const payload=Object.fromEntries(families.map(name=>[name,Object.fromEntries(channels.map(channel=>[channel,`data:image/png;base64,${data(`pbr/${name}/master/${channel}.png`)}`]))]))
const fonts=['inter','han','additional','technical','mechanical','supplement']
const texts=[...new Set((readdirSync('src',{recursive:true}).filter(name=>/\.(js|html)$/.test(name)).map(name=>read('src/'+name)).join('')+'0123456789 %° →').replace(/[\n\t\r]/g,''))].join('')
const check=()=>checkFontCoverage({woff2Files:fonts.map(name=>`refs/${name}.woff2`),texts})
const before=check()
if(!before.ok){
  subsetFont({sourceTtf:process.env.CJK_FONT_TTF||'/root/autodl-tmp/aero-core-codex/.runtime/fonts/SC400.ttf',outWoff2:'refs/armor.woff2',texts:before.missingChars.join('')})
  fonts.push('armor')
}
const coverage=check()
assert.ok(coverage.ok,coverage.missingChars.join(''))
const faces=fonts.map(name=>`@font-face{font-family:${name==='inter'?'Inter':name==='armor'?'Armor':'Han'};src:url(data:font/woff2;base64,${data(`refs/${name}.woff2`)}) format('woff2');font-display:block;font-weight:100 900}`).join('')
const bundle=await build({entryPoints:['src/main.js'],bundle:true,write:false,minify:true,format:'esm',target:'es2022',legalComments:'none'})
const script=`window.__PBR__=${JSON.stringify(payload)};(async()=>{${bundle.outputFiles[0].text}\n})().catch(error=>{document.getElementById('loading').textContent=error.message;console.error(error);throw error})`
const html=read('src/index.html').replace('__CSS__',()=>faces+read('src/studio.css')).replace('__JS__',()=>script.replace(/<\/script/gi,'<\\/script'))
const offlineBytes=Buffer.byteLength(html), sha256=createHash('sha256').update(html).digest('hex')
assert.ok(offlineBytes<10000000,'单页超出预算')
mkdirSync('dist',{recursive:true})
writeFileSync('dist/index.html',html)
writeFileSync('dist/build.json',JSON.stringify({offlineBytes,sha256,sourceSha256:bundleSignature(),fonts,coverage,texts},null,2))
console.log(`dist/index.html ${offlineBytes} bytes, ${coverage.requiredCount} code points, ${sha256}`)
