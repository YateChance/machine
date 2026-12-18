import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

test('procedural-pbr 2.1: 36 master PNGs rebuild byte for byte from the shipped generator sources', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'apex-rebuild-'))
  try {
    const families = await readdir('pbr/shipped')
    assert.equal(families.length, 6)
    for (const family of families) {
      const original = resolve('pbr/shipped', family), source = join(original, 'source'), output = join(scratch, family)
      const { run } = await import(pathToFileURL(join(source, 'bake.ts')).href)
      await run(source, output)
      for (const channel of ['basecolor', 'roughness', 'metallic', 'height', 'ao', 'normal']) {
        const path = `master/${channel}.png`
        assert.ok((await readFile(join(original, path))).equals(await readFile(join(output, path))), `${family} ${channel}`)
      }
    }
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('offline HTML < 10 MB, six complete texture sets and embedded fonts', async () => {
  const html = await readFile('dist/index.html', 'utf8')
  assert.ok(Buffer.byteLength(html) < 10000000)
  assert.doesNotMatch(html, /<(script|link|img|iframe|video)\s+[^>]*(?:src|href)=["'](?:https?:|\/\/)/i)
  assert.doesNotMatch(html, /url\(\s*["']?https?:/)
  assert.ok((html.match(/data:font\/woff2;base64,/g) ?? []).length >= 5)
  assert.equal((html.match(/data:image\/png;base64,/g) ?? []).length, 36)
  assert.ok(html.includes('__CAD_APP__'))
})
