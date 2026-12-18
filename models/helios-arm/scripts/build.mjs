import {build} from 'esbuild'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import sharp from 'sharp'

const files={ti:'bead_blasted_titanium',blue:'cobalt_anodized_cnc',iron:'lapped_cast_iron_plate',carbon:'twill_carbon_fiber',brass:'turned_champagne_brass',rubber:'viton_knurled_elastomer'}
const uri=async(path,mime='image/png')=>'data:'+mime+';base64,'+(await readFile(path)).toString('base64')
async function bundle(key,id) {
  const dir=`pbr/shipped/${id}/game/`
  const config=JSON.parse(await readFile(dir+'material.json'))
  return [key,{mm:config.sizeM[0]*1000,png:await Promise.all(['basecolor','normal','orm'].map(name=>uri(dir+name+'.png')))}]
}
async function backdrop() {
  const hero=sharp('refs/helios7_arm_hero_ref.jpg')
  const screen=Buffer.alloc(2048*1152*3)
  const {data,info}=await hero.raw().toBuffer({resolveWithObject:true})
  for(let row=0;row<1152;row++)for(let column=0;column<2048;column++) {
    const sourceX=column<275?column*.627:column<1420?884+(column-275)*.029:926+(column-1420)*.661
    const sourceY=Math.min(column>274&&column<1421?260:329,Math.floor(row*.566))
    const input=(sourceY*info.width+Math.floor(sourceX))*3
    const blend=Math.min(1,Math.max(0,(row-487)/192))
    for(let channel=0;channel<3;channel++)screen[(row*2048+column)*3+channel]=data[input+channel]*(1-blend)+(177-.044*(row-670))*blend
  }
  const blurred=await sharp(screen,{raw:{width:2048,height:1152,channels:3}}).blur(5.5).jpeg({quality:91}).toBuffer()
  return 'data:image/jpeg;base64,'+blurred.toString('base64')
}
const results=await Promise.allSettled([
  readFile('src/style.css','utf8'),uri('refs/inter.woff2','font/woff2'),uri('refs/han.woff2','font/woff2'),
  build({entryPoints:['src/main.js'],bundle:true,format:'iife',target:'es2022',write:false,minify:true,legalComments:'none',nodePaths:[resolve('.runtime/tools/node_modules')]}),
  backdrop(),readFile('src/overlays.css','utf8'),uri('refs/technical.woff2','font/woff2'),...Object.entries(files).map(([key,id])=>bundle(key,id))
])
const [baseCss,inter,han,compiled,lab,overlays,technical,...maps]=results.map(result=>{if(result.status==='rejected') throw result.reason;return result.value})
const css=`@font-face{font-family:Technical;src:url(${technical})}`+baseCss.replace('Inter,Han,sans-serif','Inter,Han,Technical,sans-serif')+overlays
const html=`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HELIOS-7 · 精密机械臂工作台</title><style>@font-face{font-family:Inter;src:url(${inter})}@font-face{font-family:Han;src:url(${han})}${css}</style></head><body><div id="workspace"><canvas id="cad-canvas"></canvas></div><script>const MAPS=${JSON.stringify(Object.fromEntries(maps))};${compiled.outputFiles[0].text.replaceAll('</script','<\\/script')}</script></body></html>`
const output=html.replace('const MAPS=',`const LAB=${JSON.stringify(lab)};const MAPS=`)
const size=Buffer.byteLength(output)
if(size>10_000_000)throw Error('Over budget: '+size)
await mkdir('dist',{recursive:true})
await writeFile('dist/index.html',output)
console.log(`HELIOS-7 · ${size} bytes · ${maps.length} PBR sets`)
