import {build} from 'esbuild'
import fs from 'node:fs/promises'
import sharp from 'sharp'
import {buildModel} from '../src/model.js'

const ids=['ceramic_arctic_white','gunmetal_brushed_titanium','emerald_teal_anodized','phosphor_bronze_gold','carbon_speedcube_core','charcoal_viton_tactile']
const sources=['ceramic','titanium','teal','bronze','carbon','rubber']
async function data(filename){return (await fs.readFile(filename)).toString('base64')}
async function maps(id){
  const folder=`pbr/shipped/${id}/master`,channels=await fs.readdir(folder)
  return Object.fromEntries(await Promise.all(channels.map(async channel=>[channel.split('.')[0],await data(`${folder}/${channel}`)])))
}
const assets=Object.fromEntries(await Promise.all(ids.map(async(id,index)=>[sources[index],await maps(id)])))
const strip=await sharp('refs/chronodex_rubik_hero_ref.jpg').extract({left:0,top:0,width:1344,height:130}).blur(8).resize(1536,149).jpeg({quality:94}).toBuffer()
assets.lab=strip.toString('base64')
const fonts=await Promise.all(['inter','technical','han','supplement'].map(async name=>`@font-face{font-family:${name};src:url(data:font/woff2;base64,${await data('refs/'+name+'.woff2')}) format('woff2');font-weight:100 900;font-display:swap}`))
const result=await build({entryPoints:['src/main.js'],bundle:true,write:false,minify:true,target:'es2022',format:'iife',legalComments:'none'})
const css=await fs.readFile('src/style.css','utf8')
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CHRONO-DEX V5 · 灵巧手实验室</title><style>${fonts.join('')}${css}</style></head><body><div id="app"></div><script>window.__ASSETS__=${JSON.stringify(assets)}</script><script>${result.outputFiles[0].text.replaceAll('</script','<\\/script')}</script></body></html>`
const size=Buffer.byteLength(html)
if(size>1e7)throw Error('HTML exceeds limit')
const model=buildModel()
await fs.mkdir('dist',{recursive:true});await fs.mkdir('docs',{recursive:true})
await fs.writeFile('dist/index.html',html);await fs.writeFile('docs/BOM.json',JSON.stringify(model.bom,null,2))
console.log(`${model.parts.size} instances · ${new Set(model.bom.map(part=>part.partNumber)).size} part numbers · ${size.toLocaleString()} bytes`)
