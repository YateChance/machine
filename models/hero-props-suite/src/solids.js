import * as THREE from 'three'
import { weightedCreasedNormals, ensureOutwardWinding, dropDegenerate, measureFlatPanelDistortion } from '../templates/kit/hs/normals.js'
import { applyPrincipalAxisUV0 } from '../templates/check-metric-uv.mjs'
import { manifoldSubtract } from '../templates/kit/hs/wasm-manifold.js'
import { catenaryCable, pipeRoute } from '../templates/kit/hs/assembly.js'
import { travel } from './kin.js'

export const units = { unitToMm: 1, weld: .001, areaPower: 1.8 }
export const tau = Math.PI * 2
export const vec = coords => new THREE.Vector3(...coords)
export const axisRotation = { y: [0, 0, 0], z: [Math.PI / 2, 0, 0], x: [0, 0, -Math.PI / 2] }
const cache = new Map()
export const circle = (count, radius, offset = 0) => Array.from({ length: count }, (_, index) => {
  const phase = offset + tau * index / count
  return [Math.cos(phase) * radius, Math.sin(phase) * radius, phase]
})

export function finish(source, flat = false, creaseDeg = 40) {
  const geometry = weightedCreasedNormals(ensureOutwardWinding(dropDegenerate(source)), { ...units, creaseDeg })
  if (flat) {
    const { position, normal } = geometry.attributes
    const points = Array.from({ length: 3 }, () => new THREE.Vector3()), face = new THREE.Vector3()
    for (let offset = 0; offset < position.count; offset += 3) {
      points.forEach((point, index) => point.fromBufferAttribute(position, offset + index))
      THREE.Triangle.getNormal(...points, face)
      if (Math.max(Math.abs(face.x), Math.abs(face.y), Math.abs(face.z)) > .9999999) {
        for (let index = offset; index < offset + 3; index++) normal.setXYZ(index, face.x, face.y, face.z)
      }
    }
    geometry.userData.panel = measureFlatPanelDistortion(geometry, { ...units, areaFraction: .75 })
  }
  geometry.computeBoundingBox()
  const span = geometry.boundingBox.getSize(new THREE.Vector3())
  geometry.userData.span = span.toArray()
  geometry.userData.tile = 150
  return applyPrincipalAxisUV0(geometry, { tileMm: 150, grainAxis: [1, 0, 0] })
}

function reuse(key, make) {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key)
}

export function raw(vertices) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  return geometry
}

export function bridge(vertices, before, after) {
  for (let index = 0; index < before.length; index++) {
    const next = (index + 1) % before.length
    vertices.push(...before[index], ...before[next], ...after[next], ...before[index], ...after[next], ...after[index])
  }
}

export function pane(lower, upper, height, offset, thickness) {
  const corners = [[-lower / 2, 0, 0], [lower / 2, 0, 0], [upper / 2, height, offset], [-upper / 2, height, offset]]
  const back = corners.map(([across, up, out]) => [across, up, out - thickness]), vertices = []
  bridge(vertices, back, corners)
  for (const face of [corners, [...back].reverse()]) vertices.push(...face[0], ...face[1], ...face[2], ...face[2], ...face[3], ...face[0])
  return finish(raw(vertices), true)
}

export function roundPoints(width, height, radius, segments = 8) {
  const result = []
  for (let corner = 0; corner < 4; corner++) {
    const centerX = (width / 2 - radius) * (corner === 0 || corner === 3 ? 1 : -1)
    const centerY = (height / 2 - radius) * (corner < 2 ? 1 : -1)
    for (let step = 0; step <= segments; step++) {
      const theta = (corner + step / segments) * Math.PI / 2
      result.push([centerX + radius * Math.cos(theta), centerY + radius * Math.sin(theta)])
    }
  }
  return result
}

export function panel(width, height, depth, radius = 1, edge = 1, rim = 0) {
  return reuse(`box:${[...arguments]}`, () => {
    const outer = Math.min(radius, width / 2 - .01, height / 2 - .01)
    const roll = Math.min(outer * .94, depth * .485, rim ? rim * .45 : Infinity, edge)
    if (Math.min(width, height, depth) <= 0) throw Error(`Bad extrusion ${[width, height, depth]}`)
    if (outer <= 0) return finish(new THREE.BoxGeometry(width, height, depth), true)
    const vertices = [], steps = outer > 15 ? 9 : outer > 4 ? 6 : 3
    const loops = []
    function wall(inset, level, inner = false) {
      const thickness = inner ? rim - inset : inset
      const fillet = inner ? Math.max(.35, outer - rim) + inset : outer - inset
      loops.push(roundPoints(width - 2 * thickness, height - 2 * thickness, fillet, steps).map(point => [...point, level]))
    }
    const segments = roll > 3 ? 4 : 2
    for (const inner of rim ? [false, true] : [false]) {
      for (const side of inner ? [1, -1] : [-1, 1]) {
        for (let index = 0; index <= (roll ? segments : 0); index++) {
          const angle = (side === (inner ? 1 : -1) ? segments - index : index) / segments * Math.PI / 2
          wall(roll * (1 - Math.cos(angle)), side * (depth / 2 - roll + roll * Math.sin(angle)), inner)
        }
      }
    }
    if (rim) loops.push(loops[0])
    else {
      loops.unshift(loops[0].map(() => [0, 0, -depth / 2]))
      loops.push(loops[0].map(() => [0, 0, depth / 2]))
    }
    for (let index = 1; index < loops.length; index++) bridge(vertices, loops[index - 1], loops[index])
    return finish(raw(vertices), true, 50)
  })
}

export function turn(profile, sides = 48, twist = 0, flute = 0, count = 16) {
  return reuse(`turn:${sides}:${twist}:${flute}:${count}:${profile}`, () => {
    const vertices = [], points = circle(sides, 1, twist)
    const rings = profile.map(([radius, height]) => points.map(([sine, cosine, phase]) => {
      const effective = radius ? radius + flute * Math.cos(phase * count) : 0
      return [sine * effective, height, cosine * effective]
    }))
    for (let index = 0; index < rings.length; index++) bridge(vertices, rings[index], rings[(index + 1) % rings.length])
    return finish(raw(vertices), false, sides < 12 ? 29 : 43)
  })
}

export function disc(radius, length, sides = 40, bevel = .8, bore = 0) {
  const half = length / 2, roll = Math.min(bevel, half * .8, (radius - bore) * .4)
  return turn([[bore, -half], [radius - roll, -half], [radius, -half + roll], [radius, half - roll], [radius - roll, half], [bore, half]], sides, sides === 6 ? Math.PI / 6 : 0)
}

export function torus(radius, wire, sides = 64, cross = 10) {
  return reuse(`ring:${[...arguments]}`, () => finish(new THREE.TorusGeometry(radius, wire, cross, sides)))
}

export function sphere(radius, height = radius, depth = radius) {
  return reuse(`ball:${[...arguments]}`, () => finish(new THREE.SphereGeometry(1, 32, 18).scale(radius, height, depth)))
}

export function tube(points, radius, segments = 44, radial = 12, closed = false) {
  const path = Array.isArray(points) ? new THREE.CatmullRomCurve3(points.map(vec), closed, 'centripetal') : points
  const geometry = new THREE.TubeGeometry(path, segments, radius, radial, closed)
  if (closed) return finish(geometry)
  const vertices = Array.from(geometry.toNonIndexed().attributes.position.array)
  for (const side of [0, 1]) {
    const offset = side * segments * (radial + 1), point = path.getPointAt(side).toArray()
    const ring = Array.from({ length: radial }, (_, index) => new THREE.Vector3().fromBufferAttribute(geometry.attributes.position, offset + index).toArray())
    bridge(vertices, side ? ring : ring.map(() => point), side ? ring.map(() => point) : ring)
  }
  return finish(raw(vertices))
}

export function wire(points, radius, segments = 36, radial = 10) {
  const path = new THREE.CurvePath()
  const list = points.map(vec)
  for (let index = 1; index < list.length; index++) path.add(new THREE.LineCurve3(list[index - 1], list[index]))
  return tube(path, radius, segments, radial, true)
}

export function cable(start, end, radius, slack, radialSegments = 14) {
  const source = catenaryCable({ ...units, start: { pos: start[0], dir: start[1] }, end: { pos: end[0], dir: end[1] }, radius, slack, radialSegments, samples: 60 })
  const geometry = finish(source)
  const smooth = source.attributes.uv, projected = geometry.attributes.uv
  for (let index = 0; index < smooth.count - 6 * radialSegments; index++) projected.setXY(index, smooth.getX(index) / .15, smooth.getY(index) / .15)
  geometry.userData.ports = [start[0], end[0]]
  return geometry
}

export function route(start, end, radius, guides = [], leadLength = 14, jacket = 0) {
  const source = pipeRoute({ ...units, start: { pos: start[0], dir: start[1] }, end: { pos: end[0], dir: end[1] }, guides, radius, leadLength, radialSegments: 48, arcSegments: 36 })
  let geometry
  if (jacket) {
    const vertices = [], bore = [], surface = [], position = source.attributes.position
    const read = index => new THREE.Vector3().fromBufferAttribute(position, index)
    const count = position.count / (48 * 6)
    for (let index = 0; index < count; index++) {
      const section = Array.from({ length: 48 }, (_, step) => read(6 * (Math.min(index, count - 2) * 48 + step) + (index === count - 1 ? 5 : 0)))
      const center = section.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(section.length)
      bore.push(section.map(point => point.toArray()))
      surface.push(section.map(point => point.sub(center).multiplyScalar(jacket / radius).add(center).toArray()))
    }
    const rings = [...surface, ...bore.reverse(), surface[0]]
    for (let index = 1; index < rings.length; index++) bridge(vertices, rings[index - 1], rings[index])
    geometry = finish(raw(vertices))
  } else geometry = finish(source)
  geometry.userData.pipeDiagnostics = source.userData.pipeDiagnostics
  return geometry
}

export async function cut(body, cutters) {
  const solid = await manifoldSubtract(body, cutters, units)
  const result = finish(solid, Boolean(body.userData.panel), 38)
  result.userData.manifoldStats = solid.userData.manifoldStats
  return result
}

export function spiral(radius, pitch, turns, wireRadius) {
  return tube(Array.from({ length: turns * 16 + 1 }, (_, index) => [radius * Math.cos(tau * index / 16), pitch * index / 16, radius * Math.sin(tau * index / 16)]), wireRadius, turns * 32, 8)
}

export function factory(prop, model) {
  function part(name, offset = [0, 0, 0], joint = null, anchor = false) {
    const object = new THREE.Group(), frame = new THREE.Group(), propId = prop.id
    const instanceId = `${propId}.${name}`
    object.name = instanceId
    object.userData = { propId, instanceId, supportRoot: anchor }
    frame.userData = { propId, instanceId }
    object.add(frame)
    prop.root.add(object)
    const path = typeof offset[0] === 'number' ? [travel(offset)] : offset
    const record = { instanceId, propId, subassemblyId: propId, partNumber: name.replace(/-\d+$/g, ''), name, object, frame, path, joint, materials: new Set(), blockedBy: [] }
    if (model.registry.has(instanceId)) throw Error(`Duplicate part ${instanceId}`)
    model.registry.set(instanceId, record)
    model.parts.push(record)
    prop.parts.push(record)
    return record
  }
  function add(owner, geometry, material, xyz = [0, 0, 0], rotation = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, model.palette[material])
    if (!model.palette[material]) throw Error(`Unknown finish ${material}`)
    mesh.name = owner.instanceId
    mesh.userData = { propId: prop.id, instanceId: owner.instanceId, material, supportRoot: owner.object.userData.supportRoot }
    mesh.position.fromArray(xyz)
    if (rotation.isQuaternion) mesh.quaternion.copy(rotation)
    else mesh.rotation.set(...rotation)
    mesh.castShadow = mesh.receiveShadow = !mesh.material.transparent
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
    owner.frame.add(mesh)
    owner.materials.add(material)
    if (geometry.userData.pipeDiagnostics) model.routes.push({ id: mesh.name, ...geometry.userData.pipeDiagnostics })
    return mesh
  }
  const box = (owner, mat, pos, size, fillet, bevel, rim = 0, rotation) => add(owner, panel(...size, fillet, bevel, rim), mat, pos, rotation)
  const cyl = (owner, mat, pos, radius, length, axis = 'y', sides = 40, bevel = .8, bore = 0) => {
    const mesh = add(owner, disc(radius, length, sides, bevel, bore), mat, pos, axisRotation[axis])
    mesh.userData.turning = { axis: 'y', outer: radius }
    return mesh
  }
  const ring = (owner, mat, pos, radius, thickness, axis = 'y', count = 64) => add(owner, torus(radius, thickness, count), mat, pos, axis === 'y' ? [Math.PI / 2, 0, 0] : axis === 'x' ? [0, Math.PI / 2, 0] : undefined)
  const rivet = (owner, pos, axis = 'z', scale = 1, mat = 'steel') => {
    const shape = turn([[0, 0], [6 * scale, 0], [6 * scale, 1 * scale], [5.2 * scale, 2.2 * scale], [3 * scale, 3.4 * scale], [0, 3.7 * scale]], 16)
    const rotation = [...axisRotation[axis[0]]]
    if (axis.endsWith('-')) rotation[axis[0] === 'x' ? 2 : 0] += Math.PI
    return add(owner, shape, mat, pos, rotation)
  }
  const hex = (owner, pos, radius = 12, height = 9, axis = 'y', mat = 'steel') => {
    const index = 'xyz'.indexOf(axis[0]), sign = axis.endsWith('-') ? -1 : 1
    const shifted = amount => pos.map((entry, dim) => entry + (dim === index ? amount * sign : 0))
    cyl(owner, 'tin', shifted(height * .1), radius * 1.14, height * .2, axis[0], 28, .35)
    return cyl(owner, mat, shifted(height * .6), radius, height * .8, axis[0], 6, Math.min(1.3, height * .15))
  }
  const rod = (owner, mat, from, to, radius, sides = 20) => {
    const start = vec(from), end = vec(to), direction = end.clone().sub(start)
    return add(owner, disc(radius, direction.length(), sides, .22), mat, start.lerp(end, .5).toArray(), new THREE.Quaternion().setFromUnitVectors(vec([0, 1, 0]), direction.normalize()))
  }
  return { part, add, box, cyl, ring, rivet, hex, rod, prop, model }
}
