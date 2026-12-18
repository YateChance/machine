import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { families, channels } from '../src/finish.js'

const node = process.env.PBR_NODE, root = process.env.PBR_ROOT
const run = (...args) => execFileSync(node, args, { encoding: 'utf8' })
assert.equal(JSON.parse(readFileSync(join(root, 'package.json'))).version, '2.1.0')
assert.match(run('-v'), /^v24\./)
const recipes = [
  [8, .204, .21, .158, .54, .38, .68, 'hero', [560, 515, 61, 33]],
  [3, .098, .108, .11, .41, .77, .61, 'macro', [217, 500, 85, 36]],
  [2, .54, .538, .497, .34, .84, .37, 'macro', [420, 77, 116, 34]],
  [7, .69, .434, .215, .31, .82, .39, 'macro', [942, 52, 145, 49]],
  [4, .346, .262, .209, .39, .82, .63, 'macro', [66, 289, 80, 54]],
  [5, .036, .038, .041, .75, .025, .78, 'macro', [839, 482, 97, 30]]
]
const save = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n')
mkdirSync('.runtime/tmp', { recursive: true })
const work = mkdtempSync('.runtime/tmp/pbr-'), cli = join(root, 'src/cli.ts')
console.log(run(join(root, 'selfcheck.mjs')).trim())
for (const [index, name] of families.entries()) {
  const [family, red, green, blue, rough, metal, grain, image, crop] = recipes[index]
  const dir = join(work, name), result = dir + '-fit', output = join('pbr', name)
  run(cli, 'init', dir)
  copyFileSync('pbr/generate.ts', join(dir, 'generate.ts'))
  save(join(dir, 'brief.json'), { input: 'text', prompt: name, sizeM: [.256, .256], seed: 7040 + index,
    params: { family, red, green, blue, rough, metal, grain, gain: 1 }, assumptions: ['Studio light, estimated linear reflectance, 256 mm square'] })
  save(join(dir, 'fit.json'), { parameters: { grain: { min: grain * .8, max: grain * 1.35 }, gain: { min: .9, max: 1.1 } } })
  const reference = `refs/aegis_m2a_${image}_ref.jpg`
  const stats = JSON.parse(run(cli, 'fit', dir, '--reference', reference, '--crop', crop.join(','), '--out', result,
    '--budget', '10', '--review', '160', '--probe', '96', '--size', '256', '--json'))
  mkdirSync(output, { recursive: true })
  for (const folder of ['source', 'master']) cpSync(join(result, 'asset', folder), join(output, folder), { recursive: true })
  const report = JSON.parse(readFileSync(join(result, 'report.json')))
  report.reference.url = '../../' + reference
  save(join(output, 'fit-report.json'), report)
  const rebuilt = dir + '-rebuild'
  run(join(output, 'source/bake.ts'), rebuilt)
  for (const channel of channels) {
    const filename = `master/${channel}.png`
    assert.ok(readFileSync(join(output, filename)).equals(readFileSync(join(rebuilt, filename))), `${name}/${channel}`)
  }
  console.log(name, stats.selected, '6/6 identical')
}
rmSync(work, { recursive: true })
