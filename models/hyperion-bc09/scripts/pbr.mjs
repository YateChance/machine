import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, writeFile, copyFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const root = process.env.PBR_ROOT
assert.equal(process.versions.node.split('.')[0], '24')
assert.equal(process.env.CAD_GPU_LOCKED, '1')
const pkg = JSON.parse(await readFile(join(root, 'package.json')))
assert.equal(pkg.version, '2.1.0')
execFileSync(process.execPath, [join(root, 'selfcheck.mjs')], { stdio: 'inherit' })
const { run } = await import(join(root, 'src/bake.ts'))
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const channels = ['basecolor', 'normal', 'roughness', 'metallic', 'ao', 'height']
const recipes = [
  ['armor', 0, 'd2d6dc', .43, .19, .062, 7.2], ['oxide', 8, 'c85a28', .41, .17, .08, 1.8],
  ['trench', 2, '536478', .44, .74, .24, 1.2], ['char', 4, '393840', .57, .47, .24, 1.6],
  ['copper', 6, 'cb8053', .35, .83, .28, .72]
]
const temp = await mkdtemp('.runtime/pbr-'), output = 'materials'
const check = process.argv.includes('--rebuild-check')
const report = { version: pkg.version, node: process.version, size: 512, materials: {}, pbrRebuildDeterministic: false }
const template = await readFile('templates/pbr-generate.template.ts', 'utf8')
const generator = template.replace('const scale = gain', `if (family === 0) {
      const seam = (phase: number) => Math.max(0, 1 - Math.abs(phase - Math.round(phase)) * 256)
      const joint = Math.max(seam(down), .55 * seam(across + (down > .5 ? .25 : 0)), .32 * seam(down * 2))
      tone -= 1.4 * joint
      relief = relief * .085 + lathe * .017 - joint
      gloss += .6 * joint
      depth = .0024
    } else if (family === 2 || family === 6) {
      depth = family === 2 ? .00032 : .00012
    } else if (family === 4) depth = .00015
    const scale = gain`)
await mkdir(output, { recursive: true })
await writeFile(`${output}/generate.ts`, generator)
try {
  for (const [index, [name, family, color, rough, metal, grain, tile]] of recipes.entries()) {
    const project = join(temp, name), dest = join(output, name)
    execFileSync(process.execPath, [join(root, 'src/cli.ts'), 'init', project, '--prompt', name])
    const [red, green, blue] = color.match(/../g).map(hex => ((parseInt(hex, 16) / 255 + .055) / 1.055) ** 2.4)
    const brief = { input: 'text', prompt: name, seed: 4209 + index, sizeM: [tile, tile], params: { family, red, green, blue, rough, metal, grain } }
    const job = { ...brief, width: 512, height: 512, debug: false, buildId: name, sourceHashes: { 'generate.ts': digest(generator) } }
    await mkdir(dest, { recursive: true })
    await writeFile(`${dest}/brief.json`, JSON.stringify(brief, null, 2))
    await writeFile(`${project}/job.json`, JSON.stringify(job))
    await copyFile(`${dest}/brief.json`, `${project}/brief.json`)
    await copyFile(`${output}/generate.ts`, `${project}/generate.ts`)
    const baked = await run(project, `${project}/first`)
    const hashes = {}
    if (check) {
      execFileSync(process.execPath, ['--input-type=module', '-e', `import { run } from ${JSON.stringify(join(root, 'src/bake.ts'))}; await run(process.argv[1], process.argv[2])`, project, `${project}/second`])
    }
    for (const channel of channels) {
      const file = `master/${channel}.png`, bytes = await readFile(`${project}/first/${file}`)
      if (check) assert.ok(bytes.equals(await readFile(`${project}/second/${file}`)), `${name}/${channel} rebuild mismatch`)
      hashes[channel] = digest(bytes)
      await writeFile(`${dest}/${channel}.png`, bytes)
    }
    for (const channel of ['basecolor', 'normal', 'orm', 'height']) {
      const input = channel === 'height' ? `${dest}/height.png` : `${project}/first/game/${channel}.png`
      await sharp(input).webp({ quality: channel === 'basecolor' ? 94 : 96, effort: 5 }).toFile(`${dest}/${channel}.webp`)
    }
    report.materials[name] = { ...brief, color, hashes, heightEncoding: baked.heightEncoding }
    console.log(name, '·', channels.length, 'channels', check ? 'verified' : 'baked')
  }
  report.pbrRebuildDeterministic = check
  await writeFile(`${output}/manifest.json`, JSON.stringify(report, null, 2) + '\n')
} finally { await rm(temp, { recursive: true, force: true }) }
