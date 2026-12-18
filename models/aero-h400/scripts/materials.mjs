import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { families } from '../pbr/generate.ts'

const engine = process.env.PBR_ROOT
const read = file => JSON.parse(readFileSync(file))
const write = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
assert.equal(read(`${engine}/package.json`).version, '2.1.0')
assert.equal(process.versions.node.split('.')[0], '24')
const work = mkdtempSync('.runtime/fit-')
const hero = 'refs/aero_h400_hero_ref.jpg'
const recipes = [
  ['pearl_white_composite', [547,479,59,36], 120],
  ['forged_carbon_aero', [516,552,37,18], 82],
  ['machined_titanium_alloy', [655,352,24,20], 110],
  ['magnesium_cast_gold', [612,288,38,26], 135],
  ['heat_tinted_titanium_exhaust', [818,264,32,22], 380],
  ['matte_elastomer_rubber', [616,223,22,17], 95]
]
const macros = { head: [504,133,247,191], power: [581,222,296,170], tail: [855,208,421,145], skid: [445,510,410,187] }
for (const [name, [left,top,width,height]] of Object.entries(macros)) {
  await sharp(hero).extract({left,top,width,height}).png().toFile(`refs/macro-${name}.png`)
}
for (const [family, [name, crop, tile]] of recipes.entries()) {
  const input = resolve(work, `${family}-input`), fit = resolve(work, `${family}-fit`), target = `pbr/${name}`
  mkdirSync(input)
  mkdirSync(target, {recursive:true})
  const [,red,green,blue,rough,metal,grain] = families[family]
  const params = {family, red,green,blue,rough,metal,grain,gain:1}
  if (family === 3) Object.assign(params, {red:.64,green:.444,blue:.212,metal:.84})
  if (family === 4) Object.assign(params, {red:.49,green:.36,blue:.39,grain:.48})
  write(`${input}/brief.json`, {input:'text',prompt:name, sizeM:[tile/1000,tile/1000], seed:400+family, params, assumptions:['Hero crop is a shading reference, not calibrated reflectance.'],invariants:[]})
  write(`${input}/fit.json`, {parameters:{gain:{min:.8,max:1.16},grain:{min:grain*.72,max:grain*1.25},rough:{min:rough*.85,max:rough*1.12}}})
  copyFileSync('pbr/generate.ts',`${input}/generate.ts`)
  copyFileSync(`${engine}/src/kit.ts`,`${input}/kit.ts`)
  execFileSync(process.execPath,[`${engine}/src/cli.ts`,'fit',input,'--reference',resolve(hero),'--crop',crop.join(','),'--out',fit,'--budget','6','--top','1','--probe','80','--review','128','--size','192'],{stdio:'inherit'})
  cpSync(`${fit}/asset/master`,`${target}/master`,{recursive:true})
  for (const [from, to] of [['report.json','report.json'],['asset/manifest.json','manifest.json'],['project/brief.json','brief.json'],['asset/source/job.json','job.json']]) copyFileSync(`${fit}/${from}`,`${target}/${to}`)
  copyFileSync(`${input}/fit.json`,`${target}/fit.json`)
}
write('pbr/index.json',recipes.map(([name,crop,tile])=>({name,crop,tile})))
