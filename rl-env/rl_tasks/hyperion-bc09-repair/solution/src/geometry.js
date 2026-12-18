import * as THREE from 'three'
import { ensureOutwardWinding, dropDegenerate, weightedCreasedNormals, signedVolume, measureFlatPanelDistortion } from '../templates/kit/hs/normals.js'
import { multiSectionLoft } from '../templates/kit/hs/surfaces.js'
import { pipeRoute } from '../templates/kit/hs/assembly.js'
import { applyMetricBoxUV0, applyPrincipalAxisUV0 } from '../templates/check-metric-uv.mjs'

export const units = { unitScale: 1, weld: 1e-6, areaPower: 1.8 }
export const full = 2 * Math.PI
export const sides = [-1, 1]
export const seq = count => Array.from({ length: count }, (_, index) => index)
export const vec = (...values) => new THREE.Vector3(...values)
export const orient = { x: [0, 0, -Math.PI / 2], y: [0, 0, 0], z: [Math.PI / 2, 0, 0] }
const memo = new Map()
function prepare(raw, flat = false, grain = null) {
  const options = { ...units, creaseDeg: flat ? .12 : 36 }
  let geometry = weightedCreasedNormals(ensureOutwardWinding(dropDegenerate(raw)), options)
  geometry = grain ? applyPrincipalAxisUV0(geometry, { tileMm: 1, grainAxis: grain }) : applyMetricBoxUV0(geometry, 1)
  geometry.userData = { ...raw.userData, flat, volume: signedVolume(geometry) }
  if (flat) geometry.userData.distortion = measureFlatPanelDistortion(geometry, units)
  if (!(geometry.userData.volume > 0)) throw Error('Invalid solid')
  geometry.computeBoundingBox()
  return geometry
}
function cached(params, build, flat = false, grain = null) {
  const key = JSON.stringify(params)
  if (!memo.has(key)) memo.set(key, prepare(build(), flat, grain))
  return memo.get(key)
}
export function baked(name, assets) {
  return cached(['baked', name], () => {
    const raw = new THREE.BufferGeometry()
    raw.setAttribute('position', new THREE.Float32BufferAttribute(assets[name].vertices, 3))
    raw.userData.manifoldStats = assets[name].stats
    return raw
  }, name.startsWith('web'))
}
export function profile(bottom, top, left, right, corner) {
  const cut = Math.min(corner, (top - bottom) * .48, (right - left) * .48)
  return [[bottom + cut, left], [top - cut, left], [top, left + cut], [top, right - cut],
    [top - cut, right], [bottom + cut, right], [bottom, right - cut], [bottom, left + cut]]
}
export function rawLoft(stations) {
  return multiSectionLoft(stations.map(([along, ...shape]) => ({ point: vec(along, 0, 0), profile2D: profile(...shape) })),
    { ...units, initialNormal: vec(0, 1, 0) })
}
export const loft = stations => cached(['loft', stations], () => rawLoft(stations), true)
export function sections(stations) {
  return cached(['sections', stations], () => multiSectionLoft(stations.map(([along, profile2D]) =>
    ({ point: vec(along, 0, 0), profile2D })), { ...units, initialNormal: vec(0, 1, 0) }), true)
}
export function block(length, height, width, radius = .06) {
  return cached(['block', length, height, width, radius], () => {
    if (!radius) return new THREE.BoxGeometry(length, height, width)
    const edge = Math.min(radius, height * .24, width * .24, length * .24)
    const half = length / 2
    const section = (along, inset) => [along, inset - height / 2, height / 2 - inset, inset - width / 2, width / 2 - inset, edge - inset * .55]
    return rawLoft([section(-half, edge), section(-half + edge, 0), section(half - edge, 0), section(half, edge)])
  }, true)
}
export function polygon(outline, thick, plane = 'xz', bevel = 0) {
  return cached(['poly', outline, thick, plane, bevel], () => {
    const shape = new THREE.Shape(outline.map(point => new THREE.Vector2(...point)))
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: thick - 2 * bevel, bevelEnabled: !!bevel,
      bevelSegments: 1, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel })
    geometry.translate(0, 0, bevel - thick / 2)
    if (plane === 'xz') geometry.rotateX(Math.PI / 2)
    return geometry
  }, true)
}
export function lathe(points, segments = 48) {
  return cached(['lathe', points, segments], () => {
    const outline = [...points]
    if (points[0][1] || points.at(-1)[1]) outline.push(points[0])
    const geometry = new THREE.LatheGeometry(outline.map(([along, radius]) => new THREE.Vector2(radius, along)), segments)
    geometry.userData.turning = { axis: 'y', outer: Math.max(...points.map(point => point[1])) }
    return geometry
  }, false, [0, 1, 0])
}
export function disc(radius, length, bore = 0, segments = 32, bevel = .035) {
  const half = length / 2, edge = Math.min(bevel, half * .7, (radius - bore) * .32)
  return lathe([[-half, bore], [-half, radius - edge], [-half + edge, radius], [half - edge, radius], [half, radius - edge], [half, bore]], segments)
}
export function canopy(length, height, width) {
  return cached(['canopy', length, height, width], () => {
    const outline = [new THREE.Vector2(0, 0), ...seq(25).map(index => {
      const angle = Math.PI * index / 48
      return new THREE.Vector2(index === 24 ? 0 : Math.cos(angle), Math.sin(angle))
    })]
    return new THREE.LatheGeometry(outline, 48).scale(length / 2, height, width / 2)
  })
}
export function torus(radius, section, segments = 64) {
  return lathe(seq(16).map(index => [section * Math.sin(full * index / 16), radius + section * Math.cos(full * index / 16)]), segments)
}
export function pipe(start, end, radius, leadLength, guides = []) {
  return cached(['pipe', start, end, radius, leadLength, guides], () => pipeRoute({ ...units,
    start: { pos: start[0], dir: start[1] }, end: { pos: end[0], dir: end[1] }, radius,
    bendRadius: radius * 4.05, arcSegments: 28, radialSegments: 24, leadLength, guides }))
}
export function group(parent, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const node = new THREE.Group()
  node.position.set(...position)
  node.rotation.set(...rotation)
  parent.add(node)
  return node
}
export function put(parent, geometry, material, position = [0, 0, 0], rotation = orient.y) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = material.name
  mesh.position.set(...position)
  mesh.rotation.set(...rotation)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
export function box(parent, material, center, size, bevel, rotation) {
  return put(parent, block(...size, bevel), material, center, rotation)
}
export function cyl(parent, material, center, radius, length, axis = 'y', hole = 0, segments = 32, bevel) {
  return put(parent, disc(radius, length, hole, segments, bevel), material, center, orient[axis])
}
export function repeat(parent, geometry, material, transforms) {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length)
  mesh.name = material.name
  mesh.castShadow = mesh.receiveShadow = true
  for (const [index, [position, rotation = orient.y]] of transforms.entries()) {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)).setPosition(...position)
    mesh.setMatrixAt(index, matrix)
  }
  parent.add(mesh)
  return mesh
}
export function fasteners(parent, material, origin, radius, size, count = 12, axis = 'y', phase = 0) {
  const transforms = seq(count).map(index => {
    const theta = index * full / count + phase, along = Math.cos(theta) * radius, across = Math.sin(theta) * radius
    const point = axis === 'x' ? [0, along, across] : axis === 'y' ? [along, 0, across] : [along, across, 0]
    return [point.map((value, dim) => value + origin[dim]), orient[axis]]
  })
  return repeat(parent, disc(size, size, 0, 6, size * .16), material, transforms)
}
