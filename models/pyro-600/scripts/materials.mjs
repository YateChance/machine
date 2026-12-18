import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const { PBR_NODE: node, PBR_ROOT: root } = process.env
const read = file => JSON.parse(readFileSync(file))
const save = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n')
const version = read(join(root, 'package.json')).version
assert.equal(version, '2.1.0')
assert.match(execFileSync(node, ['-v'], { encoding: 'utf8' }), /^v24\./)
const cli = (...args) => execFileSync(node, [join(root, 'src/cli.ts'), ...args], { stdio: 'inherit' })
const channels = ['basecolor','normal','roughness','metallic','height','ao']
const recipes = [
  ['brushed_stainless_fascia',2,'hero',[413,132,65,61],.096,[.69,.695,.71,.29,.92,.36]],
  ['cobalt_speckled_enamel',8,'macro',[18,168,137,142],.080,[.017,.029,.058,.26,.24,.57]],
  ['ceramic_fiber_insulation',9,'hero',[913,329,41,46],.096,[.84,.79,.69,.92,0,.46]],
  ['galvanized_sheet_steel',3,'hero',[958,458,49,45],.112,[.446,.476,.506,.42,.78,.36]],
  ['heat_tinted_inconel',4,'macro',[638,239,18,78],.080,[.51,.393,.304,.34,.83,.5]],
  ['obsidian_ceramic_brass',0,'hero',[622,162,24,37],.064,[.012,.014,.019,.18,.31,.09]]
]
const manifest = []
for (const [id, family, ref, crop, tile, values] of recipes) {
  const dir = resolve('pbr',id), temp = mkdtempSync(resolve('.runtime/tmp/fit-'))
  mkdirSync(dir, { recursive:true })
  const work = join(temp,'source'), fitted = join(temp,'fitted')
  const [red, green, blue, rough, metal, grain] = values
  const brief = {input:'text',prompt:id,seed:6017+family,sizeM:[tile,tile],params:{family,red,green,blue,rough,metal,grain,gain:1},assumptions:['Estimated metric tile; studio crop includes lighting.']}
  const reference = resolve(`refs/pyro_600_${ref}_ref.jpg`)
  const fit = {parameters:{gain:{min:.85,max:1.13},grain:{min:grain*.72,max:grain*1.15}}}
  cli('init',work)
  copyFileSync('pbr/generate.ts',join(work,'generate.ts'))
  save(join(work,'brief.json'),brief)
  save(join(work,'fit.json'),fit)
  const report = join(dir,'report.json')
  if (!existsSync(report) || process.argv.includes('--refit')) {
    cli('fit',work,'--reference',reference,'--crop',crop.join(','),'--out',fitted,'--budget','4','--probe','64','--review','96','--top','1','--size','192')
    const details = read(join(fitted,'report.json'))
    details.reference.url = `../../refs/pyro_600_${ref}_ref.jpg`
    save(report,details)
    copyFileSync(join(fitted,'project/brief.json'),join(dir,'brief.json'))
    save(join(dir,'fit.json'),fit)
    save(join(dir,'initial.json'),brief)
  }
  const selected = read(join(dir,'brief.json'))
  const ctx = {width:192,height:192,sizeM:selected.sizeM,seed:selected.seed,params:selected.params}
  const hash = {}
  for (const pass of ['first','repeat']) {
    const target = join(temp, pass)
    execFileSync(node, ['--input-type=module','-e',`import {emit} from '${root}/src/bake.ts';import generate from '${resolve('pbr/generate.ts')}';const ctx=${JSON.stringify(ctx)};emit('${target}',ctx,generate(ctx),false)`])
    for (const channel of channels) {
      const file = `${channel}.png`, data = readFileSync(join(target,'master',file))
      if (pass === 'first' && !process.argv.includes('--check')) writeFileSync(join(dir,file),data)
      assert.ok(data.equals(readFileSync(join(dir,file))), `${id} ${channel} mismatch`)
      hash[channel] = createHash('sha256').update(data).digest('hex')
    }
  }
  manifest.push({id,channels,version,hash,ctx,crop,ref})
  rmSync(temp,{recursive:true,force:true})
  console.log(id, '6/6 reproduced')
}
if (process.argv.includes('--check')) assert.deepEqual(read('pbr/manifest.json'),manifest)
else save('pbr/manifest.json',manifest)
