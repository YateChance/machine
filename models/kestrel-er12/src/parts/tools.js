import * as THREE from 'three'
import { ensureOutwardWinding, weightedCreasedNormals, dropDegenerate } from '../../templates/kit/hs/normals.js'
import { manifoldSubtract, manifoldUnion } from '../../templates/kit/hs/wasm-manifold.js'
import { applyMetricBoxUV0, applyPrincipalAxisUV0 } from '../../templates/check-metric-uv.mjs'

export const normOptions = { unitToMm: 1, weld: 0.0002, areaPower: 1.8, creaseDeg: 27 }
export const tau = 2 * Math.PI
export const sides = [-1, 1]
export const step = (start, end, ...delta) => [start, end, ...delta]
export const shift = (dx, dy, dz, start = .24, end = .58) => step(start, end, dx, dy, dz)
export const place = (geometry, ...point) => geometry.translate(...point)
export const box = (width, height, depth, ...point) => place(new THREE.BoxGeometry(width, height, depth), ...point)
export const subtract = (stock, cuts) => manifoldSubtract(stock, cuts, normOptions)
export const union = solids => manifoldUnion(solids, normOptions)

export function contour(points, radius = 0, segments = 6) {
  const result = []
  for (const [index, point] of points.entries()) {
    const [px, py, fillet = radius] = point
    if (!fillet) { result.push([px, py]); continue }
    const origin = new THREE.Vector2(px, py)
    const ray = index => new THREE.Vector2(...points[(index + points.length) % points.length]).sub(origin)
    const prev = ray(index - 1), next = ray(index + 1)
    const maxDist = Math.min(prev.length(), next.length()) * .49
    const angle = prev.normalize().angleTo(next.normalize()) / 2
    const dist = Math.min(maxDist, fillet / Math.tan(angle))
    const center = prev.clone().add(next).normalize().multiplyScalar(dist / Math.cos(angle)).add(origin)
    const initial = prev.multiplyScalar(dist).add(origin).sub(center)
    const final = next.multiplyScalar(dist).add(origin).sub(center)
    const arc = Math.atan2(initial.cross(final), initial.dot(final))
    for (let sample = 0; sample <= segments; sample++) {
      const phase = initial.angle() + arc * sample / segments
      result.push([center.x + initial.length() * Math.cos(phase), center.y + initial.length() * Math.sin(phase)])
    }
  }
  return result
}

export function rounded(width, height, radius = 0, segments = 10) {
  const half = width / 2, rise = height / 2
  if (!radius) return [[-half,-rise],[half,-rise],[half,rise],[-half,rise]]
  const bevel = Math.min(radius, half, rise), points = []
  for (let quadrant = 0; quadrant < 4; quadrant++) {
    const cx = (quadrant === 0 || quadrant === 3 ? 1 : -1) * (half - bevel)
    const cy = (quadrant < 2 ? 1 : -1) * (rise - bevel)
    for (let sample = 0; sample <= segments; sample++) {
      const phase = (quadrant + sample / segments) * Math.PI / 2
      const point = [cx + bevel * Math.cos(phase), cy + bevel * Math.sin(phase)]
      if (!points.length || Math.hypot(...point.map((value, axis) => value - points.at(-1)[axis])) > .0001) points.push(point)
    }
  }
  if (Math.hypot(...points[0].map((value, axis) => value - points.at(-1)[axis])) < .0001) points.pop()
  return points
}

export function prism(points, depth, axis = 'z', bevel = 0, segments = 2) {
  const shape = new THREE.Shape(points.map(([px, py]) => new THREE.Vector2(px, py)))
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2, bevelEnabled: Boolean(bevel), bevelThickness: bevel,
    bevelSize: bevel, bevelOffset: -bevel, bevelSegments: segments, steps: 1
  }).translate(0, 0, bevel - depth / 2)
  if (axis === 'x') geometry.rotateY(Math.PI / 2)
  if (axis === 'y') geometry.rotateX(-Math.PI / 2)
  return geometry
}

export function plate(width, height, depth, radius, bevel, ...point) {
  return place(prism(rounded(width, height, radius, 8), depth, 'z', bevel), ...point)
}
export function deck(width, height, depth, radius, bevel, ...point) {
  return place(prism(rounded(width, depth, radius, 8), height, 'y', bevel), ...point)
}
export function turned(axis, stations, segments = 80) {
  const path = stations.map(([length, radius]) => new THREE.Vector2(radius, length))
  path.push(path[0].clone())
  const geometry = new THREE.LatheGeometry(path, segments)
  if (axis === 'x') geometry.rotateZ(-Math.PI / 2)
  if (axis === 'z') geometry.rotateX(Math.PI / 2)
  return dropDegenerate(geometry)
}
export function ring(axis, radius, depth, bore = 0, bevel = 0, segments = 80) {
  const half = depth / 2
  const path = [[-half, bore], [-half, radius - bevel]]
  if (bevel) path.push([-half + bevel, radius], [half - bevel, radius])
  path.push([half, radius - bevel], [half, bore])
  return turned(axis, path, segments)
}
export function drill(axis, radius, length, ...point) {
  return place(ring(axis, radius, length, 0, 0, 48), ...point)
}
export function fluted(axis, radius, depth, teeth, relief, bevel = .2) {
  const profile = Array.from({ length: teeth * 2 }, (_, index) => {
    const angle = index * Math.PI / teeth, radial = radius - (index % 2) * relief
    return [Math.cos(angle) * radial, Math.sin(angle) * radial]
  })
  return prism(profile, depth, axis, bevel, 1)
}
export function screw(radius = 3.5, depth = 2.2, axis = 'z', tail = 0) {
  const shaft = radius * .55
  const shape = [[-tail, 0], ...tail ? [[-tail, shaft - .18], [.18 - tail, shaft], [0, shaft]] : [],
    [0, radius - .2], [.2, radius], [depth - .4, radius], [depth - .1, radius - .18], [depth, radius - .5], [depth, 0]]
  const tool = ring(axis, radius * .5, depth, 0, 0, 6)
  const recess = axis === 'z' ? [0,0,depth] : axis === 'x' ? [depth,0,0] : [0,depth,0]
  return subtract(turned(axis, shape, 48), place(tool, ...recess))
}

export function finish(source,material) {
  const clean = ensureOutwardWinding(dropDegenerate(source))
  const uv = ['titanium','pewter','copper','blueSteel','steel'].includes(material)
    ? applyPrincipalAxisUV0(clean,{tileMm:32,grainAxis:[1,0,0]}) : applyMetricBoxUV0(clean, 32)
  const result = weightedCreasedNormals(uv, normOptions)
  result.userData = { ...source.userData }
  return result
}

export function inventory() {
  const geometries = [], records = [], sources = new Map()
  function add(system) {
    return (id, name, material, geometry, position = [0,0,0], path = [], options = {}) => {
      if (records.some(item => item.instanceId === id)) throw Error(`Duplicate: ${id}`)
      if (!sources.has(geometry)) {
        sources.set(geometry, geometries.length)
        const mesh = finish(geometry,material)
        mesh.computeBoundingBox()
        geometries.push(mesh)
      }
      const index = sources.get(geometry)
      const dimensions = geometries[index].boundingBox.getSize(new THREE.Vector3()).toArray().map(value => +value.toFixed(3))
      records.push({ instanceId: id, name, partNumber: `ER-${String(index + 1).padStart(3, '0')}`, subassemblyId: system,
        material, geometry: index, dimensions, position, path, ...options })
    }
  }
  return { records, geometries, add }
}
