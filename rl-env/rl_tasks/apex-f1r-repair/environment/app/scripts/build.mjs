import { build } from 'esbuild'
import { mkdirSync,readFileSync,writeFileSync,readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { checkFontCoverage,subsetFont } from '../templates/check-fonts-and-gif.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const read=path=>readFileSync(path,'utf8')
const data=(path,mime)=>`data:${mime};base64,${readFileSync(path).toString('base64')}`
const textures={}
for (const material of JSON.parse(read('materials/manifest.json'))) {
  textures[material.name]=await Promise.all(['basecolor','normal','orm'].map(async channel=>{
    const file=`game/${channel}.png`,path=`materials/${material.name}/${file}`
    assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),material.files[file])
    const bytes=await sharp(path).webp({quality:channel==='normal'?95:89,effort:5}).toBuffer()
    return `data:image/webp;base64,${bytes.toString('base64')}`
  }))
}
const markup=read('src/index.html'),style=read('src/studio.css')
const source=[markup,...readdirSync('src').filter(name=>name.endsWith('.js')).map(name=>read(`src/${name}`))].join('')
const texts=[...new Set(source.match(/[\p{Script=Han}，。·°、—–：×（）±]/gu))].join('')
const inter='refs/inter.woff2',supplement='refs/interface.woff2'
const missing=checkFontCoverage({woff2Files:[inter],texts}).missingChars.join('')
if (missing) subsetFont({sourceTtf:process.env.CJK_FONT_TTF,outWoff2:supplement,texts:missing})
const fonts=[inter,...(missing?[supplement]:[])]
const coverage=checkFontCoverage({woff2Files:fonts,texts:[texts,' -+.0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#%/:=()[]']})
assert.ok(coverage.ok,coverage.missingChars.join(''))
const faces=fonts.map((path,index)=>`@font-face{font-family:${index?'Interface':'Inter'};src:url(${data(path,'font/woff2')}) format('woff2');font-weight:100 900;font-display:block}`).join('')
const result=await build({entryPoints:['src/main.js'],platform:'browser',bundle:true,format:'iife',target:'es2022',minify:true,write:false,legalComments:'none',define:{__PAINTS__:JSON.stringify(textures)}})
const code=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const html=markup.replace('/*STYLE*/',()=>faces+style).replace('/*APP*/',()=>code)
const offlineBytes=Buffer.byteLength(html)
assert.ok(offlineBytes<1e7,'Offline byte budget exceeded')
mkdirSync('dist',{recursive:true});writeFileSync('dist/index.html',html)
writeFileSync('.runtime/build.json',JSON.stringify({offlineBytes,sha256:createHash('sha256').update(html).digest('hex'),coverage}))
console.log({offlineBytes,sha256:createHash('sha256').update(html).digest('hex'),coverage})
