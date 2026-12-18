import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

export function signature(files) {
  const hash=createHash('sha256')
  for(const file of files.sort())hash.update(file).update('\0').update(readFileSync(file)).update('\0')
  return hash.digest('hex')
}
export function geometrySignature() {
  return signature(['src/kin.js','src/geometry.js','src/model.js','src/finish.js','src/layout.js',
    ...readdirSync('src/parts').map(file=>'src/parts/'+file), 'profiles/ground-vehicle.json',
    'templates/spatial-audit.mjs','templates/check-metric-uv.mjs','templates/audit-adapter.mjs','scripts/audit.mjs'])
}
export function bundleSignature() {
  return signature(['scripts/build.mjs', ...readdirSync('src',{recursive:true}).filter(file=>/\.(js|css|html)$/.test(file)).map(file=>'src/'+file),
    ...readdirSync('pbr',{recursive:true}).filter(file=>file.includes('/master/')&&file.endsWith('.png')).map(file=>'pbr/'+file)])
}
