import {Box3, Matrix4, Vector3} from 'three'
import {invalid} from './anti_cheat.mjs'

export const corners = ['FL', 'FR', 'RL', 'RR']
export const groups = ['powertrain_v12', 'transaxle_drivetrain', 'front_suspension', 'rear_suspension', 'wheels_brakes', 'aero_bodywork', 'monocoque_chassis', 'cockpit_interior']
export const point = (matrix, across = 0, height = 0, station = 0) => new Vector3(across, height, station).applyMatrix4(matrix)
export const direction = (matrix, axis) => new Vector3().fromArray(axis).transformDirection(matrix)
export const visible = mesh => {
  for (let node = mesh; node; node = node.parent) if (!node.visible) return false
  return mesh.material.visible !== false && mesh.material.opacity > 0
}

export function finiteWorld(root) {
  root.updateMatrixWorld(true)
  root.traverse(node => {
    if (!node.matrixWorld.elements.every(Number.isFinite)) invalid('Nonfinite world transform')
  })
}

function scanTriangles(geometry) {
  const {position, normal, uv} = geometry.attributes
  if (!position || !position.count || position.itemSize !== 3) invalid('Empty physical vertex buffer')
  for (const attribute of [position, normal, uv]) {
    if (attribute && !attribute.array.every(Number.isFinite)) invalid('Nonfinite vertex, normal or UV buffer')
  }
  const count = geometry.index?.count ?? position.count
  if (count % 3) invalid('Incomplete triangle buffer')
  const triangles = count / 3
  if (!uv || !normal || uv.count !== position.count || normal.count !== position.count || uv.itemSize !== 2) return {triangles, bad: triangles}
  const edge = new Vector3(), origin = new Vector3(), other = new Vector3()
  let bad = 0
  for (let offset = 0; offset < count; offset += 3) {
    const first = geometry.index ? geometry.index.getX(offset) : offset
    const second = geometry.index ? geometry.index.getX(offset + 1) : offset + 1
    const third = geometry.index ? geometry.index.getX(offset + 2) : offset + 2
    if (Math.max(first, second, third) >= position.count) invalid('Out-of-range physical index')
    origin.fromBufferAttribute(position, first)
    edge.fromBufferAttribute(position, second).sub(origin)
    other.fromBufferAttribute(position, third).sub(origin)
    const area = edge.cross(other).length()
    const mapped = Math.abs((uv.getX(second) - uv.getX(first)) * (uv.getY(third) - uv.getY(first)) - (uv.getY(second) - uv.getY(first)) * (uv.getX(third) - uv.getX(first)))
    const scale = mapped * 4096 / area
    if (!(area > 1e-8 && mapped > 2e-10 && scale > 0.45 && scale < 1.2)) bad++
  }
  return {triangles, bad}
}

export function geometryChecks({app, meshes, parts, bom, byId}) {
  finiteWorld(app.root)
  const bounds = new Box3(), cache = new Map(), finishes = new Set(), boxes = new Map()
  let triangles = 0, bad = 0, concealed = 0
  for (const mesh of meshes) {
    const {geometry, material, userData} = mesh
    if (!visible(mesh)) concealed++
    if (!cache.has(geometry)) cache.set(geometry, scanTriangles(geometry))
    const scan = cache.get(geometry)
    triangles += scan.triangles
    bad += scan.bad
    if ([material.map, material.normalMap, material.roughnessMap, material.metalnessMap, material.aoMap].every(texture => texture?.image?.width >= 64 && texture.image.height >= 64)) finishes.add(material.map.uuid)
    if (!boxes.has(userData.partId)) boxes.set(userData.partId, new Box3())
    boxes.get(userData.partId).expandByObject(mesh, true)
  }
  for (const box of boxes.values()) bounds.union(box)
  const size = bounds.getSize(new Vector3()).toArray()
  if (!size.every(Number.isFinite) || Math.min(...size) < 100 || triangles < 10000) invalid('Assembly lacks finite three-dimensional volume')
  const wheels = corners.map(key => boxes.get(key + '-tire'))
  const centers = wheels.map(box => box.getCenter(new Vector3()))
  const contacts = wheels.map(box => box.min.y)
  const tracks = [0, 2].map(index => centers[index].x - centers[index + 1].x)
  const floor = boxes.get('floor')?.min.y
  const fields = ['instanceId', 'partNumber', 'nameZh', 'nameEn', 'subassemblyId', 'category', 'material', 'dimensions_mm', 'mass_g', 'mateType', 'parentInstanceId', 'blockedBy']
  const unique = new Set(bom.map(item => item.partNumber)).size
  const catalogue = bom.length === parts.size && byId.size === parts.size && parts.size >= 453 && unique >= 139 && groups.every(id => bom.some(item => item.subassemblyId === id)) && bom.every(item => fields.every(field => Object.hasOwn(item, field)) && parts.has(item.instanceId) && groups.includes(item.subassemblyId) && item.mass_g > 0 && item.dimensions_mm?.length === 3 && item.dimensions_mm.every(value => Number.isFinite(value) && value > 0))
  const symmetry = [0, 2].every(index => Math.abs(centers[index].x + centers[index + 1].x) < 5 && Math.abs(centers[index].z - centers[index + 1].z) < 5)
  const wheelbase = centers[0].z - centers[2].z
  const envelope = Math.abs(size[0] - 2096) <= 50 && Math.abs(size[1] - 1150) <= 50 && Math.abs(size[2] - 4564) <= 60 && floor >= 110 && floor <= 150
  return {
    checks: {catalogue, visibleParts: !concealed, envelope, contacts: contacts.every(value => Math.abs(value) <= 3), symmetry, tracks: Math.abs(tracks[0] - 1660) < 5 && Math.abs(tracks[1] - 1640) < 5 && Math.abs(wheelbase - 2700) < 5, metricUV: bad === 0, mappedFinishes: finishes.size >= 6},
    values: {instances: parts.size, unique, meshes: meshes.length, triangles, bad, finishes: finishes.size, size, floor, contacts, tracks, wheelbase, concealed}
  }
}

function clipped(vertices, side, limit) {
  const output = []
  let prior = vertices.at(-1)
  for (const current of vertices) {
    const start = prior.x * side - limit, end = current.x * side - limit
    if ((start > 0) !== (end > 0)) output.push(prior.clone().lerp(current, start / (start - end)))
    if (end <= 0) output.push(current)
    prior = current
  }
  return output
}

export function radialDistance(polygon) {
  let minimum = Infinity, positive = false, negative = false
  let prior = polygon.at(-1)
  for (const current of polygon) {
    const across = current.y - prior.y, depth = current.z - prior.z
    const side = prior.y * current.z - prior.z * current.y
    positive ||= side > 1e-8
    negative ||= side < -1e-8
    const factor = Math.min(1, Math.max(0, -(prior.y * across + prior.z * depth) / (across * across + depth * depth || 1)))
    minimum = Math.min(minimum, (prior.y + across * factor) ** 2 + (prior.z + depth * factor) ** 2)
    prior = current
  }
  return positive !== negative && minimum < Infinity && polygon.length >= 3 ? 0 : Math.sqrt(minimum)
}

export function wheelWell(parts, key) {
  const tyre = parts.get(key + '-tire'), axle = new Matrix4().copy(tyre[0].matrixWorld).invert()
  let radius = 0, half = 0
  const vertex = new Vector3()
  for (const mesh of tyre) {
    const transform = new Matrix4().multiplyMatrices(axle, mesh.matrixWorld)
    const {position} = mesh.geometry.attributes
    for (let index = 0; index < position.count; index++) {
      vertex.fromBufferAttribute(position, index).applyMatrix4(transform)
      half = Math.max(half, Math.abs(vertex.x))
      radius = Math.max(radius, Math.hypot(vertex.y, vertex.z))
    }
  }
  const panels = ['fender-', 'front-liner-'].flatMap(prefix => parts.get(prefix + key[1]) || [])
  const triangle = [new Vector3(), new Vector3(), new Vector3()]
  return () => {
    axle.copy(tyre[0].matrixWorld).invert()
    let distance = Infinity
    for (const mesh of panels) {
      const transform = new Matrix4().multiplyMatrices(axle, mesh.matrixWorld)
      const {position} = mesh.geometry.attributes, indices = mesh.geometry.index
      for (let offset = 0; offset < (indices?.count ?? position.count); offset += 3) {
        for (let index = 0; index < 3; index++) triangle[index].fromBufferAttribute(position, indices ? indices.getX(offset + index) : offset + index).applyMatrix4(transform)
        const low = Math.min(triangle[0].x, triangle[1].x, triangle[2].x), high = Math.max(triangle[0].x, triangle[1].x, triangle[2].x)
        if (low > half || high < -half) continue
        const slice = low >= -half && high <= half ? triangle : clipped(clipped(triangle, 1, half), -1, half)
        distance = Math.min(distance, radialDistance(slice))
      }
    }
    return distance - radius
  }
}
