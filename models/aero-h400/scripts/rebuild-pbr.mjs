import { readFileSync, mkdtempSync, rmSync, copyFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const engine = process.env.PBR_ROOT
const read = file=>JSON.parse(readFileSync(file,'utf8'))
assert.equal(read(`${engine}/package.json`).version,'2.1.0')
assert.equal(process.versions.node.split('.')[0],'24')
const {run} = await import(`${engine}/src/bake.ts`)
const scratch = mkdtempSync(resolve('.runtime/rebuild-'))
const hashes = {}
try {
  for (const {name} of read('pbr/index.json')) {
    const source = `${scratch}/${name}`, destination = `${source}/baked`, path = `pbr/${name}`
    mkdirSync(source)
    const manifest=read(`${path}/manifest.json`)
    for (const file of ['generate.ts','job.json','brief.json']) {
      const original=file==='generate.ts'?`pbr/${file}`:`${path}/${file}`
      copyFileSync(original,`${source}/${file}`)
    }
    for (const file of ['bake.ts','kit.ts']) copyFileSync(`${engine}/src/${file}`,`${source}/${file}`)
    for (const [file,digest] of Object.entries(manifest.sourceHashes)) assert.equal(createHash('sha256').update(readFileSync(`${source}/${file}`)).digest('hex'),digest,`${name} ${file} source changed`)
    await run(source,destination)
    for (const channel of ['basecolor','normal','height','roughness','metallic','ao']) {
      const image=`master/${channel}.png`
      const actual=readFileSync(`${destination}/${image}`)
      assert.ok(actual.equals(readFileSync(`${path}/${image}`)),`${name}/${image} differs`)
      hashes[`${name}/${image}`]=createHash('sha256').update(actual).digest('hex')
      assert.equal(hashes[`${name}/${image}`],manifest.files[image])
    }
  }
  assert.equal(Object.keys(hashes).length,36)
  console.log(JSON.stringify(hashes))
} finally {rmSync(scratch,{recursive:true,force:true})}
