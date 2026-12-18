import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'

export async function sourceHash() {
  const hash = createHash('sha256')
  const list = ['geometry.js', 'model.js', 'materials.js', 'baked.json', 'kin.js', ...(await readdir('src/parts')).map(file => `parts/${file}`)]
  for (const file of list.sort()) hash.update(file).update(await readFile(`src/${file}`))
  hash.update(await readFile('profiles/spacecraft-starship.json'))
  hash.update(await readFile('materials/manifest.json'))
  return hash.digest('hex')
}
