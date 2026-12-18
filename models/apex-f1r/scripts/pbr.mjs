import { mkdirSync, writeFileSync, readFileSync, copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const root = process.env.PBR_ROOT
const version=JSON.parse(readFileSync(join(root,'package.json'))).version
assert.equal(version,'2.1.0');assert.equal(process.versions.node.split('.')[0],'24')
const { emit } = await import(join(root, 'src/bake.ts'))
const tool = join(root, 'src/cli.ts')
const reference = 'refs/apex_f1r_hero_ref.jpg'
const save = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2))
const dir = 'materials'
const work = `${dir}/weave`
mkdirSync(dir, { recursive: true })
if (!existsSync(work)) execFileSync(process.execPath, [tool, 'init', work])
copyFileSync('templates/pbr-generate.template.ts', `${work}/generate.ts`)
const { default: generate, families } = await import(`../${work}/generate.ts`)
const params = { family: 1, rough: .35, grain: .82, gain: .8 }
save(`${work}/brief.json`, { input: 'text', prompt: 'Twill on exposed composite endplate', sizeM: [.064,.064], seed: 7054, params })
save(`${work}/fit.json`, { parameters: { rough: { min:.25, max:.52 }, grain: { min:.62, max:1.22 }, gain: { min:.54, max:1.1 } } })
const areas = { suspension:[330,330,247,165], rim:[528,397,198,210], carbon:[455,574,50,41], pearl:[579,323,36,19], apex:[615,157,305,174] }
for (const [name,[left,top,width,height]] of Object.entries(areas)) await sharp(reference).extract({left,top,width,height}).png().toFile(`refs/${name}.png`)
const fit = `${dir}/fit`
if (!existsSync(`${fit}/index.html`)) execFileSync(process.execPath, [tool,'fit',work,'--reference',reference,'--crop',areas.carbon.join(','),'--out',fit,'--size','256','--budget','8'], { stdio:'inherit' })
const output = []
const checkDir=mkdtempSync('.runtime/rebake-')
const linear=byte=>((byte/255+.055)/1.055)**2.4
const paint=([red,green,blue])=>({red:linear(red),green:linear(green),blue:linear(blue)})
for (const family of [0,1,2,3,4,5,8,9,10]) {
  const name = ({8:'race-red',9:'ceramic-disc'})[family]??families[family][0]
  const size = 512
  const recipe = family === 1 ? JSON.parse(readFileSync(`${fit}/project/brief.json`)).params : {family}
  if (family===0) Object.assign(recipe,paint([216,220,224]),{rough:.245,grain:.035})
  if (family===8) Object.assign(recipe,paint([214,40,40]),{rough:.207,grain:.045})
  if (family===9) Object.assign(recipe,paint([86,83,81]),{rough:.52,grain:.18,metal:.38})
  const ctx = { width:size, height:size, sizeM:[.064,.064], params:recipe, seed:7053+family }
  const bake=path=>{
    const channels=generate(ctx)
    if (family===9) for (let index=0;index<size*size;index++) {
      const radius=Math.hypot(index%size-size/2,Math.floor(index/size)-size/2)
      const groove=Math.cos(radius*1.83)*.044+Math.sin(radius*.52)*.022
      channels.heightM[index]=channels.heightM[index]*.013+groove*.000024
      channels.roughness[index]+=groove
    }
    return emit(`${path}/${name}`,ctx,channels,false)
  }
  const master = bake(dir)
  const check = bake(checkDir)
  assert.deepEqual(check.files, master.files)
  for(const file of Object.keys(check.files)) assert.ok(readFileSync(`${dir}/${name}/${file}`).equals(readFileSync(`${checkDir}/${name}/${file}`)))
  output.push({name, ...ctx, ...master,version,rebuildVerified:true})
}
save(`${dir}/manifest.json`,output)
rmSync(checkDir,{recursive:true})
save(`${dir}/rebuild.json`,{version,source:createHash('sha256').update(readFileSync('scripts/pbr.mjs')).digest('hex'),manifest:createHash('sha256').update(readFileSync(`${dir}/manifest.json`)).digest('hex'),families:output.length})
