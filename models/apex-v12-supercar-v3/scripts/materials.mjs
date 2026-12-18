import {mkdir,readFile,writeFile,cp,mkdtemp,copyFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {execFileSync} from 'node:child_process'

const root=[process.env.PBR_ROOT,'/root/autodl-tmp/GameDev/WebGame/Skills/Custom/procedural-pbr'].find(path=>path && existsSync(join(path,'src/cli.ts')))
if(!root || JSON.parse(await readFile(join(root,'package.json'))).version!=='2.1.0') throw Error('Set PBR_ROOT to procedural-pbr 2.1.0')
const node24='/root/.vscode-server/cli/servers/Stable-2c33b50b16c472efe58357d1d2a8a5414bc23fbf/server/node'
const engine=process.env.PBR_NODE || (existsSync(node24)?node24:process.execPath)
const env={...process.env,PBR_ROOT:root,PBR_BROWSER:existsSync(process.env.PBR_BROWSER||'')?process.env.PBR_BROWSER:join(root,'.runtime/chrome-gpu-wrapper.sh')}
const reference=resolve('refs/apex_v12_hero_ref.jpg')
const recipes=[
 ['glacier_white_lacquer','冰川白 · 聚氨酯清漆与微细珠光',[.81,.84,.88],.21,.16,.11,'459,409,89,30'],
 ['forged_carbon_weave','碳纤维 · 双向斜纹束与树脂高光',[.023,.028,.035],.30,.42,.94,'154,377,38,26'],
 ['cnc_brushed_aluminum','锻铝 · 细密定向刀纹与银灰高光',[.68,.72,.78],.245,.88,.23,'409,320,51,19'],
 ['champagne_gold_anodize','香槟色 · 缎面金属与暖色氧化膜',[.85,.49,.18],.25,.80,.18,'416,305,53,16'],
 ['inconel_heat_exhaust','镍基合金 · 淡蓝至琥珀回火色与拉丝',[.53,.48,.47],.27,.91,.23,'326,331,43,26'],
 ['dark_rubber_alcantara','深色橡胶 · 哑光炭黑与颗粒表面',[.015,.017,.021],.64,.025,.38,'396,640,51,19']
]
await mkdir('pbr/shipped',{recursive:true})
await mkdir('.runtime/pbr',{recursive:true})
const work=await mkdtemp(resolve('.runtime/pbr/run-'))
execFileSync(engine,['selfcheck.mjs'],{cwd:root,stdio:'inherit',env})
for(const [family,[name,prompt,color,rough,metal,grain,crop]] of recipes.entries()){
  const destination=resolve('pbr/shipped',name)
  if(existsSync(join(destination,'source'))&&!process.argv.includes('--refit'))continue
  const project=join(work,name), out=project+'-fit'
  const [red,green,blue]=color
  execFileSync(engine,['src/cli.ts','init',project],{env,cwd:root,stdio:'inherit'})
  await copyFile('pbr/generate.ts',join(project,'generate.ts'))
  await writeFile(join(project,'brief.json'),JSON.stringify({input:'text',prompt,sizeM:[.064,.064],seed:621+family,params:{family,red,green,blue,gain:1,rough,metal,grain}}))
  await writeFile(join(project,'fit.json'),JSON.stringify({parameters:{gain:{min:.83,max:1.09},rough:{min:rough-.055,max:rough+.055},grain:{min:grain*.8,max:grain*1.09}}}))
  console.log('Fit',name,crop)
  execFileSync(engine,['src/cli.ts','fit',project,'--reference',reference,'--out',out,'--crop',crop,'--size','256','--budget','12','--probe','96','--review','192','--profile','generic'],{env,cwd:root,stdio:'inherit'})
  await cp(join(out,'asset'),destination,{recursive:true})
  await copyFile(join(out,'report.json'),join(destination,'fit-report.json'))
}
