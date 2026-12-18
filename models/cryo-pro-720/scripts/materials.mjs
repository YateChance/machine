import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const { PBR_ROOT: root, PBR_NODE: node } = process.env
assert.equal(JSON.parse(readFileSync(join(root, 'package.json'))).version, '2.1.0')
assert.match(execFileSync(node, ['-v']).toString(), /^v24\./)
const presets = [
  ['brushed_stainless_steel', 2, 'hero', '804,133,62,214', .32, .21, .72, .75, .78],
  ['dark_anodized_titanium', 3, 'hero', '759,167,16,198', .32, .17, .095, .108, .121],
  ['raw_brazed_copper', 6, 'macro', '363,326,24,65', .26, .22, .94, .405, .197],
  ['machined_brass_alloy', 7, 'macro', '572,174,102,26', .28, .17, .90, .62, .24],
  ['galvanized_chassis_steel', 4, 'macro', '625,651,81,16', .38, .16, .52, .57, .61],
  ['matte_rubber_foam', 5, 'macro', '887,295,30,51', .72, .28, .028, .033, .039]
]
const temp = mkdtempSync('.runtime/tmp/cryo-fit-')
const cli = (...args) => execFileSync(node, [join(root, 'src/cli.ts'), ...args], { stdio: 'inherit' })
const save = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
for (const [name, family, image, crop, rough, grain, red, green, blue] of presets) {
  const source = join(temp, name), output = join(temp, name + '-fit'), dest = join('pbr', name)
  cli('init', source)
  copyFileSync('pbr/generate.ts', join(source, 'generate.ts'))
  const tile = family === 2 ? .16 : .08
  save(join(source, 'brief.json'), { input: 'text', prompt: name, sizeM: [tile, tile], seed: 72017 + family,
    params: { family, rough, grain, gain: 1, red, green, blue } })
  save(join(source, 'fit.json'), { parameters: { gain: { min: .82, max: 1.08 }, rough: { min: rough - .065, max: rough + .075 }, grain: { min: grain * .68, max: grain * 1.25 } } })
  cli('fit', source, '--reference', `refs/cryo_pro_720_${image}_ref.jpg`, '--crop', crop, '--out', output, '--budget', '6', '--probe', '64', '--review', '96', '--size', '192')
  mkdirSync(dest, { recursive: true })
  for (const file of ['asset/master', 'asset/manifest.json', 'asset/source', 'report.json', 'project/fit.json']) {
    cpSync(join(output, file), join(dest, file.split('/').pop()), { recursive: true })
  }
}
rmSync(temp, { recursive: true })
