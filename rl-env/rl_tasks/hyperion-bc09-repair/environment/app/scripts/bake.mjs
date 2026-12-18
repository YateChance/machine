import { writeFile } from 'node:fs/promises'
import * as THREE from 'three'
import { manifoldSubtract } from '../templates/kit/hs/wasm-manifold.js'
import { block, disc, full, seq, units } from '../src/geometry.js'

const assets = {}
async function cut(name, base, tools) {
  const result = await manifoldSubtract(base, tools, { ...units, creaseDeg: .12 })
  assets[name] = { vertices: Array.from(result.attributes.position.array), stats: result.userData.manifoldStats }
}
export async function bake() {
  for (const index of seq(3)) {
    const depth = 1.05 + index * .24
    for (const height of [2.2, 2]) {
      const cutters = seq(7).map(offset => new THREE.CylinderGeometry(.62 + .045 * index, .62 + .045 * index, 3, 12)
        .rotateZ(Math.PI / 2).translate(0, 0, (offset - 3) * 2.12))
      await cut(`web-${index}-${height}`, block(depth, height, 16, .1), cutters)
    }
  }
  const bores = seq(12).map(index => new THREE.CylinderGeometry(.2256, .2256, 2, 32)
    .translate(5.34 * Math.cos(index * full / 12), 0, 5.34 * Math.sin(index * full / 12)))
  await cut('drive-flange', disc(5.9, .72, 2.45, 80, .09), bores)
  await writeFile('src/baked.json', JSON.stringify(assets))
}
