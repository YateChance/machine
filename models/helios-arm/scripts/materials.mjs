import {execFileSync} from 'node:child_process'
import {renameSync,writeFileSync,existsSync,copyFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'

const node24 = resolve('.runtime/tools/node_modules/node-linux-x64/bin/node')
const cli = (...args) => execFileSync(existsSync(node24) ? node24 : process.execPath,[process.env.PBR_ROOT+'/src/cli.ts',...args],{stdio:'inherit'})
const designs = [
  ['bead_blasted_titanium',32,.51,.48,.43,.35,.92,6,'484,463,44,34'],
  ['cobalt_anodized_cnc',26,.021,.161,.436,.30,.82,4,'167,125,39,47'],
  ['twill_carbon_fiber',42,.033,.036,.042,.36,.28,70,'603,164,26,23'],
  ['turned_champagne_brass',28,.72,.435,.184,.251,.96,4,'933,180,64,22'],
  ['lapped_cast_iron_plate',114,.20,.194,.181,.496,.69,21,'565,556,67,25'],
  ['viton_knurled_elastomer',18,.023,.025,.029,.754,.01,58,'587,285,30,36']
]
const save = (file,data) => writeFileSync(file,JSON.stringify(data,null,2)+'\n')
mkdirSync('pbr/evidence',{recursive:true})
for(const [kind,[id,scale,red,green,blue,finish,metal,relief,crop]] of designs.entries()) {
  const work = resolve('pbr/work',id), fit = resolve('pbr/fits',id), out = resolve('pbr/shipped',id)
  if(existsSync(out+'/qa.json')) {
    if(!process.argv.slice(2).includes(id))continue
    const backup=resolve('.runtime',`${id}-${Date.now()}`)
    mkdirSync(backup)
    renameSync(out,backup+'/shipped')
    if(existsSync(fit))renameSync(fit,backup+'/fit')
  }
  const ref = [2,4].includes(kind) ? 'helios7_arm_hero_ref.jpg' : 'helios7_macro_mech_ref.jpg'
  if (!existsSync(work)) cli('init',work)
  copyFileSync('pbr/surface-recipe.ts',work+'/generate.ts')
  save(work+'/brief.json',{input:'text',prompt:id,seed:719,sizeM:[scale/1000,scale/1000],params:{kind,red,green,blue,finish,metal,relief,value:1}})
  save(work+'/fit.json',{profile:'generic',parameters:{value:{min:.85,max:1.11},relief:{min:relief*.65,max:relief*1.15},finish:{min:finish-.02,max:finish+.02}}})
  if(!existsSync(fit+'/report.json')) cli('fit',work,'--reference',resolve('refs',ref),'--crop',crop,'--out',fit,'--size','512','--budget','12','--probe','128','--review','256')
  copyFileSync(fit+'/report.json','pbr/evidence/'+id+'.json')
  const selected = fit+'/project'
  cli('bake',selected,'--size','512')
  cli('preview',selected,'--suite','game')
  cli('verify',selected)
  cli('bundle',selected,'--out',out,'--check-rebuild')
}
