import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { checkFontCoverage } from '../templates/check-fonts-and-gif.mjs'
const output = 'captures/audit'
mkdirSync(output, { recursive: true })
const html = readFileSync('dist/index.html', 'utf8')
test('single-file package, dynamic BOM glyph coverage, no network references', () => {
  assert.ok(Buffer.byteLength(html) < 1e7)
  assert.doesNotMatch(html, /<(?:script|link|img)\b[^>]*\b(?:src|href)=["'](?:https?:|\/\/)/i)
  const { fonts, texts } = JSON.parse(readFileSync('dist/fonts.json'))
  const coverage = checkFontCoverage({ woff2Files: fonts.map(name => `refs/${name}.woff2`), texts: [texts, ...JSON.parse(readFileSync('dist/bom.json')).parts.map(item => item.name + item.material + item.massSource)] })
  assert.deepEqual(coverage.missingChars, [])
  for (const name of fonts) assert.ok(html.includes(readFileSync(`refs/${name}.woff2`).toString('base64')))
})
test('Node 24 lossless rebuild: all six channels for each of six fitted families', () => {
  const node = process.env.PBR_NODE
  assert.ok(node, 'source templates/env.sh first')
  const work = mkdtempSync('.runtime/tmp/cryo-rebuild-'), hashes = {}
  try {
    for (const family of readdirSync('pbr', { withFileTypes: true }).filter(entry => entry.isDirectory())) {
      const source = join('pbr', family.name), temp = join(work, family.name)
      assert.equal(JSON.parse(readFileSync(join(source, 'report.json'))).version, '2.1.0')
      execFileSync(node, [join(source, 'source/bake.ts'), temp])
      for (const channel of ['basecolor', 'normal', 'roughness', 'metallic', 'height', 'ao']) {
        const filename = `master/${channel}.png`, original = readFileSync(join(source, filename))
        assert.ok(original.equals(readFileSync(join(temp, filename))), `${family.name}/${channel}`)
        assert.ok(html.includes(original.toString('base64')))
        hashes[family.name + '/' + channel] = createHash('sha256').update(original).digest('hex')
      }
    }
    assert.equal(Object.keys(hashes).length, 36)
    writeFileSync(`${output}/materials.json`, JSON.stringify(hashes, null, 2))
  } finally { rmSync(work, { recursive: true, force: true }) }
})
