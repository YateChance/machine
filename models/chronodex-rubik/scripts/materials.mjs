import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import sharp from 'sharp'

const specs=[
  ['ceramic_arctic_white','极地白微珠喷砂陶瓷，浅擦痕',[238,241,243],.33,.08,'hero',[265,304,65,11]],
  ['gunmetal_brushed_titanium','枪灰钛 PVD 纵向拉丝',[109,113,119],.36,.91,'macro',[363,353,76,26]],
  ['emerald_teal_anodized','祖母绿青阳极氧化，细铣刀进给纹',[14,138,125],.30,.82,'macro',[574,238,36,32]],
  ['phosphor_bronze_gold','香槟磷青铜径向车削',[213,161,99],.26,.94,'macro',[135,560,37,24]],
  ['carbon_speedcube_core','抗粘碳黑磨砂 ABS',[28,30,34],.425,.045,'hero',[1024,369,40,12]],
  ['charcoal_viton_tactile','炭灰氟橡胶微凹点阵',[55,57,64],.765,.01,'macro',[858,595,86,58]]
]
const run=(...args)=>{
  const proc=spawnSync(process.execPath,[resolve(process.env.PBR_ROOT,'src/cli.ts'),...args],{stdio:'inherit'})
  if(proc.status!==0) throw Error(`PBR command failed: ${args[0]}`)
}
mkdirSync('pbr/shipped',{recursive:true})
mkdirSync('pbr/reports',{recursive:true})
for(const [kind,[id,prompt,[red,green,blue],gloss,metal,source,crop]] of specs.entries()){
  const base=resolve('pbr/work',id),init=base+'/init',fit=base+'/fit',out=resolve('pbr/shipped',id)
  if(existsSync(out+'/qa.json')) continue
  mkdirSync(base,{recursive:true})
  const [left,top,width,height]=crop
  await sharp(`refs/chronodex_rubik_${source}_ref.jpg`).extract({left,top,width,height}).resize(320,320,{fit:'fill'}).png().toFile(base+'/sample.png')
  if(!existsSync(init))run('init',init)
  copyFileSync('pbr/generate.ts',init+'/generate.ts')
  const brief={input:'text',prompt,sizeM:[.024,.024],seed:473+kind,params:{kind,red,green,blue,metal,grain:1,exposure:1,gloss},assumptions:['24 mm square swatch; roughness and metalness constrained by engineering specification']}
  const config={parameters:{gloss:{min:gloss-.036,max:gloss+.036},grain:{min:.78,max:1.1},exposure:{min:.925,max:1.06}}}
  for(const [file,value] of [['brief',brief],['fit',config]])writeFileSync(`${init}/${file}.json`,JSON.stringify(value,null,2))
  if(!existsSync(fit+'/report.json'))run('fit',init,'--reference',base+'/sample.png','--out',fit,'--size','512','--profile','generic')
  const project=fit+'/project'
  const report=JSON.parse(readFileSync(fit+'/report.json'))
  writeFileSync(`pbr/reports/${id}.json`,JSON.stringify({source,crop,...report},null,2))
  run('bake',project,'--size','512')
  run('preview',project,'--suite','game')
  run('verify',project)
  run('bundle',project,'--out',out,'--check-rebuild')
}
