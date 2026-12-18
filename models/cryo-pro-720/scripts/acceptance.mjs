import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const read = async path => JSON.parse(await readFile(path, 'utf8'))
async function checked(tasks) {
  const results = await Promise.allSettled(tasks)
  const errors = results.filter(result => result.status === 'rejected').map(result => result.reason)
  if (errors.length) throw new AggregateError(errors)
  return results.map(result => result.value)
}
const [html, first, final, sweep, assembly, motion, fonts, materials, gif] = await checked([
  readFile('dist/index.html'), read('captures/phase1/phase1-verification.json'), read('captures/final/verification.json'),
  read('captures/audit/sweep-summary.json'), read('captures/audit/mechanics.json'), read('captures/audit/operation.json'),
  read('dist/fonts.json'), read('captures/audit/materials.json'), readFile('captures/final/demo.gif')
])
const sha256 = hash(html)
assert.ok(html.length < 1e7)
for (const report of [first, final]) {
  assert.equal(report.sha256, sha256); assert.equal(report.offlineBytes, html.length)
  assert.equal(report.hardware, true); assert.match(report.gpu, /RTX 4080 SUPER/)
  assert.deepEqual(report.errors, []); assert.deepEqual(report.external, [])
  assert.equal(report.section.fastenerCuts, 0); assert.ok(report.section.hatches > 0)
}
assert.equal(sweep.sha256, sha256); assert.equal(sweep.scopes.length, 9)
assert.deepEqual(sweep.scopes.map(scope => scope.scope), ['ALL', ...final.groups])
for (const scope of sweep.scopes) {
  assert.equal(scope.samples, 101); assert.deepEqual(scope.hits, {}); assert.deepEqual(scope.gaps, [])
  assert.deepEqual(scope.deviations, []); assert.ok(scope.minGapMm >= 3 && !scope.gapSearchCapped)
}
assert.deepEqual(motion.hits, {}); assert.deepEqual(motion.islands, []); assert.ok(motion.count >= 445)
assert.equal(assembly.parts, final.parts); assert.equal(assembly.uv.ok, true); assert.equal(assembly.restored, true)
assert.deepEqual([assembly.overlaps, assembly.floating, assembly.exemptPairs], [0, 0, 0])
assert.deepEqual(fonts.missingChars, []); assert.equal(Object.keys(materials).length, 36)
await checked(Object.entries(materials).map(async ([id, expected]) => {
  const [name, channel] = id.split('/')
  const master = await readFile(`pbr/${name}/master/${channel}.png`)
  assert.equal(hash(master), expected); assert.ok(html.includes(master.toString('base64')))
}))
assert.equal(final.imageNames.length, 14)
const images = await checked(final.imageNames.map(async name => {
  const png = await readFile(`captures/final/${name}.png`), meta = await sharp(png).metadata()
  assert.deepEqual([meta.width, meta.height, meta.format], [1280, 720, 'png'])
  return [name, hash(png)]
}))
const metadata = await sharp(gif, { animated: true }).metadata()
assert.deepEqual([metadata.width, metadata.pageHeight, metadata.pages, metadata.loop], [1024, 576, 120, 0])
assert.deepEqual(metadata.delay, Array(120).fill(50))
assert.deepEqual([final.frames, final.fps, final.sourcePixelFormat, final.firstLastRgbEqual, final.decodedFirstLastRgbEqual], [120, 20, 'rgb24', true, true])
const [start, midway, end] = await checked([0, 60, 119].map(page => sharp(gif, { page }).removeAlpha().raw().toBuffer()))
assert.ok(start.equals(end)); assert.ok(!start.equals(midway))
const result = { sha256, offlineBytes: html.length, hardware: final.hardware, gpu: final.gpu, renderFps: final.renderFps,
  drawCalls: final.drawCalls, triangles: final.triangles, meshes: final.meshes, parts: assembly.parts, uniquePN: assembly.uniquePN,
  contacts: assembly.contacts, overlaps: assembly.overlaps, floating: assembly.floating, exemptPairs: assembly.exemptPairs,
  scopeCount: sweep.scopes.length, samples: sweep.scopes.reduce((sum, scope) => sum + scope.samples, 0), minTerminalGapMm: sweep.minTerminalGapMm,
  operationPoses: motion.count, faultTests: assembly.faults, uv: assembly.uv, glyphs: fonts.requiredCount, materialMaps: Object.keys(materials).length,
  frames: metadata.pages, fps: final.fps, sourcePixelFormat: final.sourcePixelFormat, firstLastRgbEqual: final.firstLastRgbEqual,
  decodedFirstLastRgbEqual: start.equals(end), gifSha256: hash(gif), imageSha256: Object.fromEntries(images) }
await writeFile('captures/final/acceptance.json', JSON.stringify(result, null, 2) + '\n')
console.log({ sha256, offlineBytes: html.length, renderFps: final.renderFps, frames: metadata.pages, images: images.length })
