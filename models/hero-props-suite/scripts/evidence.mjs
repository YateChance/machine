import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

export function geometryHash() {
  const digest = createHash('sha256')
  const paths = ['profiles/hero-prop-kit.json', 'src/solids.js','src/model.js','src/kin.js','src/film.js','src/timeline.json', ...readdirSync('src/parts').sort().map(name => `src/parts/${name}`)]
  for (const path of paths) digest.update(path).update(readFileSync(path))
  return digest.digest('hex')
}
