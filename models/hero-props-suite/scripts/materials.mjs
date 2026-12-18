import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'
import sharp from 'sharp'
import generate from '../materials/generate.ts'
import { execFileSync } from 'node:child_process'

const source = process.env.PBR_ROOT
const version = JSON.parse(readFileSync(join(source, 'package.json'))).version
assert.equal(version, '2.1.0')
const { emit } = await import(join(source, 'src/bake.ts'))
assert.equal(process.versions.node.split('.')[0], '24')
execFileSync(process.execPath, [join(source, 'selfcheck.mjs')], { stdio: 'inherit' })
const records = {}
for (const [name, family, crop, rough, metal] of [
  ['enamel', 8, [862, 549, 80, 47], .48, .48], ['steel', 2, [1004, 386, 31, 42], .38, .82],
  ['cast', 4, [113, 312, 14, 106], .53, .7], ['braid', 1, [82, 502, 12, 54], .56, .68],
  ['oak', 10, [483, 356, 47, 23], .59, 0], ['brass', 7, [514, 476, 23, 27], .4, .81],
  ['linen', 9, [911, 306, 48, 64], .85, 0]
]) {
  const reference = `refs/hero_props_${[7,9,10].includes(family) ? 'fantasy' : 'industrial'}_ref.jpg`
  const [left, top, cropWidth, cropHeight] = crop
  const sample = await sharp(reference).extract({ left, top, width: cropWidth, height: cropHeight }).png().toBuffer()
  const stats = await sharp(sample).stats()
  const contrast = stats.channels.slice(0, 3).reduce((sum, channel) => sum + channel.stdev / Math.max(1, channel.mean), 0) / 3
  const grain = Math.max(family === 10 ? .96 : .26, Math.min(.89, contrast * 3.8))
  const params = { family, red: .48, green: .48, blue: .48, grain, rough, metal }
  const size = ({ braid: .035, oak: .52, linen: .13, cast: .08 })[name] ?? .15
  const width = family === 10 ? 1024 : 512
  const context = { width, height: width, sizeM: [size, size], seed: 4153 + family, params }
  const folder = join('materials', name), check = `.runtime/rebake-${name}`
  mkdirSync(folder, { recursive: true })
  const maps = emit(folder, context, generate(context), false)
  const rebuilt = emit(check, context, generate(context), false)
  assert.deepEqual(rebuilt.files, maps.files)
  for (const path of Object.keys(maps.files)) assert(readFileSync(join(check, path)).equals(readFileSync(join(folder, path))))
  console.log(`${name} · ${width}² · ${Object.keys(maps.files).length} identical files`)
  rmSync(check, { recursive: true, force: true })
  writeFileSync(join(folder, 'sample.png'), sample)
  records[name] = { context, reference, crop, contrast, ...maps }
}
writeFileSync('materials/manifest.json', JSON.stringify({ version, records, rebuildDeterministic: true }, null, 2))
