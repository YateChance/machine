import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { applyMetricBoxUV0, applyPrincipalAxisUV0 } from '../templates/check-metric-uv.mjs'
import { turn } from './kin.js'

export const materials = {
  steel: ['拉丝不锈钢', 0xf4f3ef, .92, .34, 0], titanium: ['深灰阳极氧化钛', 0xb5b9bf, .79, .35, 1],
  copper: ['钎焊紫铜', 0xffded4, .9, .28, 2], brass: ['机加工黄铜', 0xffebcc, .88, .28, 3],
  zinc: ['镀锌钢板', 0xe2e7ed, .78, .38, 4], rubber: ['发泡橡胶', 0xc3c7cb, .03, .64, 5],
  enamel: ['黑色搪瓷钢', 0x303538, .62, .24], silver: ['阳极铝', 0xc0c7cd, .8, .27],
  alu: ['铝合金', 0x8996a1, .72, .39], screw: ['镀镍钢', 0xd0d5d5, .88, .23],
  liner: ['高抗冲聚苯乙烯', 0xe1e8eb, .13, .32], foam: ['聚氨酯隔热层', 0xe0d3ae, .02, .89],
  pp: ['聚丙烯', 0xabbac3, .07, .42], abs: ['阻燃 ABS', 0x242a2e, .09, .38],
  glass: ['钢化玻璃', 0xc0e4ef, .05, .08], clear: ['透明亚克力', 0xb8d6e2, .07, .13],
  edge: ['玻璃磨边', 0x638993, .32, .18], pcb: ['FR-4 环氧玻纤板', 0x146054, .25, .41],
  blue: ['蓝色尼龙', 0x1787bf, .23, .27], wire: ['绝缘线缆', 0x992c22, .13, .38],
  white: ['乳白尼龙', 0xf2f0e4, .03, .45], led: ['乳白导光板', 0xdaefff, .08, .18],
  coil: ['漆包铜线', 0xcd693a, .78, .23], fin: ['铝翅片', 0x788692, .77, .41]
}
export function makeMaterials() {
  return Object.fromEntries(Object.entries(materials).map(([key, [name, color, metalness, roughness]]) => {
    const settings = { name, color, metalness, roughness }
    const material = ['glass', 'clear'].includes(key) ? new THREE.MeshPhysicalMaterial({ ...settings, transmission: .68, ior: key === 'glass' ? 1.52 : 1.49, thickness: 3, transparent: true, opacity: .54, depthWrite: false, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial(settings)
    if (key === 'led') { material.emissive.set(0xb1dcff); material.emissiveIntensity = 1.2 }
    material.userData.key = key
    return [key, material]
  }))
}
export function rect(width, height, radius = 0, cx = 0, cy = 0, ShapeClass = THREE.Shape) {
  const shape = new ShapeClass(), left = cx - width / 2, right = cx + width / 2, top = cy + height / 2, bottom = cy - height / 2
  radius = Math.min(width / 2, height / 2, radius)
  shape.moveTo(left + radius, bottom); shape.lineTo(right - radius, bottom)
  if (radius) shape.quadraticCurveTo(right, bottom, right, bottom + radius)
  shape.lineTo(right, top - radius)
  if (radius) shape.quadraticCurveTo(right, top, right - radius, top)
  shape.lineTo(left + radius, top)
  if (radius) shape.quadraticCurveTo(left, top, left, top - radius)
  shape.lineTo(left, bottom + radius)
  if (radius) shape.quadraticCurveTo(left, bottom, left + radius, bottom)
  shape.closePath()
  return shape
}
export function hole(shape, across, up, radius) {
  const path = new THREE.Path()
  path.absarc(across, up, radius, 0, turn, true)
  shape.holes.push(path)
  return shape
}
export function slot(shape, across, up, width, height, radius = 0) {
  shape.holes.push(rect(width, height, radius, across, up, THREE.Path))
  return shape
}
const orient = { z: [0, 0, 0], x: [0, Math.PI / 2, 0], y: [-Math.PI / 2, 0, 0] }
const axisIndex = { x: 0, y: 1, z: 2 }
const vectors = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }
export function bendPath(points, fillet = 10) {
  const nodes = points.map(point => new THREE.Vector3(...point)), path = new THREE.CurvePath()
  let cursor = nodes[0]
  for (let index = 1; index < nodes.length - 1; index++) {
    const previous = nodes[index - 1], corner = nodes[index], next = nodes[index + 1]
    const cut = Math.min(fillet, previous.distanceTo(corner) * .48, next.distanceTo(corner) * .48)
    const before = corner.clone().lerp(previous, cut / corner.distanceTo(previous))
    const after = corner.clone().lerp(next, cut / corner.distanceTo(next))
    path.add(new THREE.LineCurve3(cursor, before)); path.add(new THREE.QuadraticBezierCurve3(before, corner, after))
    cursor = after
  }
  path.add(new THREE.LineCurve3(cursor, nodes.at(-1)))
  return path
}
function pipeGeometry(path, radius, segments, sides) {
  const curves = path.curves || [path]
  const counts = curves.map(curve => curve.isLineCurve3 ? 1 : segments)
  const points = [], tangents = []
  curves.forEach((curve, index) => {
    for (let step = index ? 1 : 0; step <= counts[index]; step++) {
      const progress = step / counts[index]
      points.push(curve.getPoint(progress)); tangents.push(curve.getTangent(progress))
    }
  })
  const seed = Math.abs(tangents[0].y) < .9 ? vectors.y : vectors.x
  const across = new THREE.Vector3().crossVectors(seed, tangents[0]).normalize(), normal = new THREE.Vector3()
  const position = [], indices = [], rotation = new THREE.Quaternion()
  for (const [index, point] of points.entries()) {
    if (index) across.applyQuaternion(rotation.setFromUnitVectors(tangents[index - 1], tangents[index]))
    normal.crossVectors(tangents[index], across).normalize()
    for (let side = 0; side < sides; side++) {
      const angle = turn * side / sides
      position.push(...point.clone().addScaledVector(across, radius * Math.cos(angle)).addScaledVector(normal, radius * Math.sin(angle)).toArray())
      if (index) {
        const last = (index - 1) * sides + side, next = (index - 1) * sides + (side + 1) % sides
        indices.push(last, next, last + sides, next, next + sides, last + sides)
      }
    }
  }
  const end = (points.length - 1) * sides
  for (let side = 1; side < sides - 1; side++) indices.push(0, side + 1, side, end, end + side, end + side + 1)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setIndex(indices); geometry.computeVertexNormals()
  return geometry
}
export function createFactory(palette) {
  const cache = new Map()
  function metric(geometry, material, key) {
    const id = key && `${material}:${key}`
    if (id && cache.has(id)) return cache.get(id)
    const original = geometry.index ? geometry.toNonIndexed() : geometry
    const normals = original.attributes.normal?.clone()
    const result = material === 'steel' ? applyPrincipalAxisUV0(original, { tileMm: 160, grainAxis: [1, 0, 0] }) : applyMetricBoxUV0(original, 80)
    if (normals) result.setAttribute('normal', normals)
    result.clearGroups(); result.computeBoundingBox()
    if (id) cache.set(id, result)
    return result
  }
  function add(part, geometry, center, material, rotation = [0, 0, 0], key, instances) {
    material ||= part.mat
    if (!palette[material]) throw Error(material)
    const mapped = metric(geometry, material, key)
    const mesh = instances ? new THREE.InstancedMesh(mapped, palette[material], instances.length) : new THREE.Mesh(mapped, palette[material])
    if (instances) instances.forEach((matrix, index) => mesh.setMatrixAt(index, matrix))
    mesh.name = part.instanceId; mesh.userData.partId = part.instanceId; mesh.userData.surface = material
    mesh.position.set(...center); mesh.rotation.set(...rotation)
    mesh.castShadow = !['clear', 'glass'].includes(material); mesh.receiveShadow = true
    part.frame.add(mesh)
    return mesh
  }
  function box(part, center, size, material, radius = 0, rotation) {
    if (!size.every(value => value > 0)) throw Error(part.instanceId)
    const geometry = radius ? new RoundedBoxGeometry(...size, 1, Math.min(radius, ...size.map(value => value * .48))) : new THREE.BoxGeometry(...size)
    return add(part, geometry, center, material, rotation, `box:${size},${radius}`)
  }
  function bank(part, center, size, offsets, material) {
    return add(part, new THREE.BoxGeometry(...size), center, material, undefined, `box:${size},0`, offsets.map(offset => new THREE.Matrix4().makeTranslation(...offset)))
  }
  function cylinder(part, center, radius, length, axis = 'y', material, segments = 32, top = radius) {
    const geometry = new THREE.CylinderGeometry(top, radius, length, segments)
    const rotation = axis === 'y' ? [0, 0, 0] : axis === 'x' ? [0, 0, -Math.PI / 2] : [Math.PI / 2, 0, 0]
    const mesh = add(part, geometry, center, material, rotation, `cyl:${radius}:${length}:${segments}:${top}`)
    mesh.userData.turning = { axis: 'y', outer: radius }
    return mesh
  }
  function plate(part, center, profile, depth, axis = 'z', material, segments = 8) {
    if (!orient[axis]) throw Error(`Invalid plate datum: ${part.instanceId}`)
    const geometry = new THREE.ExtrudeGeometry(profile, { depth, bevelEnabled: false, curveSegments: segments })
    geometry.translate(0, 0, -depth / 2)
    return add(part, geometry, center, material, orient[axis])
  }
  function ring(part, center, outer, inner, length, axis = 'z', material, segments = 20) {
    const profile = new THREE.Shape()
    profile.absarc(0, 0, outer, 0, turn, false)
    return plate(part, center, hole(profile, 0, 0, inner), length, axis, material, segments)
  }
  function hoop(part, center, radius, gauge, axis = 'z', material, segments = 32) {
    return add(part, new THREE.TorusGeometry(radius, gauge, 8, segments), center, material, orient[axis], `hoop:${radius}:${gauge}:${segments}`)
  }
  function tube(part, points, radius, material, bend = 12, segments = 6, sides = 12) {
    const path = Array.isArray(points) ? bendPath(points, bend) : points
    return add(part, pipeGeometry(path, radius, segments, sides), [0, 0, 0], material)
  }
  function helix(part, center, radius, length, turns, gauge, axis, material) {
    const curve = new THREE.Curve()
    curve.getPoint = fraction => {
      const angle = fraction * turns * turn
      const coord = [Math.cos(angle) * radius, Math.sin(angle) * radius, (fraction - .5) * length]
      return new THREE.Vector3(...coord).applyEuler(new THREE.Euler(...orient[axis])).add(new THREE.Vector3(...center))
    }
    tube(part, curve, gauge, material, 0, Math.ceil(turns * 16), 7)
  }
  function fastener(part, center, radius, axis = 'z', sign = 1) {
    const at = distance => center.map((value, index) => value + (axisIndex[axis] === index ? sign * distance : 0))
    cylinder(part, at(radius * .1), radius, radius * .2, axis, 'alu', 20)
    cylinder(part, at(radius * .49), radius * .79, radius * .58, axis, 'screw', 6)
    cylinder(part, at(radius * .796), radius * .38, radius * .032, axis, 'titanium', 6)
    part.fastener = true
  }
  return { add, box, bank, cylinder, plate, ring, hoop, tube, helix, fastener }
}
export function joinFeatures(part) {
  if (part.separated || part.instanceId === 'ecu.tray' || part.instanceId === 'comp.piston') return
  const buckets = new Map()
  for (const mesh of part.frame.children) {
    if (mesh.isInstancedMesh || mesh.userData.turning && part.journal) continue
    if (!buckets.has(mesh.material)) buckets.set(mesh.material, [])
    buckets.get(mesh.material).push(mesh)
  }
  for (const batch of buckets.values()) {
    if (batch.length < 2) continue
    const transformed = batch.map(mesh => {
      mesh.updateMatrix()
      return mesh.geometry.clone().applyMatrix4(mesh.matrix)
    })
    const joined = mergeGeometries(transformed)
    joined.computeBoundingBox()
    const main = batch[0]
    main.geometry = joined; main.position.set(0, 0, 0); main.quaternion.identity()
    part.frame.remove(...batch.slice(1))
  }
}
export function spin(frame, pivot, axis, angle, offset = [0, 0, 0]) {
  frame.quaternion.setFromAxisAngle(vectors[axis], angle)
  frame.position.set(...pivot).applyQuaternion(frame.quaternion).negate().add(new THREE.Vector3(...pivot)).add(new THREE.Vector3(...offset))
}
export function follow(frame, pivot, axis, angle) {
  const center = new THREE.Vector3(...pivot), rotation = new THREE.Quaternion().setFromAxisAngle(vectors[axis], angle)
  frame.position.sub(center).applyQuaternion(rotation).add(center); frame.quaternion.premultiply(rotation)
}
