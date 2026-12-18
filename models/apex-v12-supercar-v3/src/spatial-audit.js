import { Box3, Matrix3, Matrix4, Ray, Triangle, Vector3 } from 'three'

const vector = () => new Vector3()
const zero = vector()
const normalA = vector(), normalB = vector(), line = vector(), edge = vector()
const intervalA = [0, 0], intervalB = [0, 0]
const epsilon = 1e-8

function slice(points, normal, constant, direction, interval) {
  let low = Infinity, high = -Infinity
  for (let index = 0; index < 3; index++) {
    const start = points[index], end = points[(index + 1) % 3]
    const from = normal.dot(start) - constant, to = normal.dot(end) - constant
    if (Math.abs(from) < epsilon || from * to < 0) {
      const value = Math.abs(from) < epsilon ? start.dot(direction) :
        start.dot(direction) + from / (from - to) * edge.subVectors(end, start).dot(direction)
      low = Math.min(low, value)
      high = Math.max(high, value)
    }
  }
  interval[0] = low
  interval[1] = high
  return high - low > epsilon
}

export function moller(first, second) {
  Triangle.getNormal(...first, normalA)
  Triangle.getNormal(...second, normalB)
  line.crossVectors(normalA, normalB)
  if (line.lengthSq() < 1e-18) return false
  line.normalize()
  return slice(first, normalB, normalB.dot(second[0]), line, intervalA) &&
    slice(second, normalA, normalA.dot(first[0]), line, intervalB) &&
    Math.min(intervalA[1], intervalB[1]) - Math.max(intervalA[0], intervalB[0]) > epsilon
}

const axisA = vector(), axisB = vector(), delta = vector(), nearest = vector()
const saturate = value => Math.min(1, Math.max(0, value))

function segmentDistanceSq(fromA, toA, fromB, toB) {
  axisA.subVectors(toA, fromA)
  axisB.subVectors(toB, fromB)
  delta.subVectors(fromA, fromB)
  const aa = axisA.lengthSq(), bb = axisB.lengthSq(), ab = axisA.dot(axisB)
  const da = delta.dot(axisA), db = delta.dot(axisB), det = aa * bb - ab * ab
  let alongA = det > 1e-15 ? saturate((ab * db - bb * da) / det) : 0
  const alongB = bb ? saturate((ab * alongA + db) / bb) : 0
  if (aa) alongA = saturate((ab * alongB - da) / aa)
  return delta.addScaledVector(axisA, alongA).addScaledVector(axisB, -alongB).lengthSq()
}

const faceA = new Triangle(), faceB = new Triangle()
function distanceSq(first, second, best) {
  if (moller(first, second)) return 0
  faceA.set(...first)
  faceB.set(...second)
  for (let index = 0; index < 3; index++) {
    best = Math.min(best, faceB.closestPointToPoint(first[index], nearest).distanceToSquared(first[index]),
      faceA.closestPointToPoint(second[index], nearest).distanceToSquared(second[index]))
    for (let other = 0; other < 3; other++) {
      best = Math.min(best, segmentDistanceSq(first[index], first[(index + 1) % 3], second[other], second[(other + 1) % 3]))
    }
  }
  return best
}

function gapSq(first, second, offset) {
  const dx = Math.max(0, first.min.x - second.max.x - offset.x, second.min.x + offset.x - first.max.x)
  const dy = Math.max(0, first.min.y - second.max.y - offset.y, second.min.y + offset.y - first.max.y)
  const dz = Math.max(0, first.min.z - second.max.z - offset.z, second.min.z + offset.z - first.max.z)
  return dx * dx + dy * dy + dz * dz
}

function buildTree(triangles) {
  const box = new Box3()
  for (const triangle of triangles) box.union(triangle.box)
  if (triangles.length <= 6) return { box, triangles }
  const size = box.getSize(vector())
  const axis = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z'
  const mid = triangles.length >> 1
  triangles.sort((first, second) => first.center[axis] - second.center[axis])
  return { box, left: buildTree(triangles.slice(0, mid)), right: buildTree(triangles.slice(mid)), size: size.lengthSq() }
}

const geometryCache = new WeakMap()
function meshWorldData(mesh, inset) {
  const geometry = mesh.geometry, position = geometry.attributes.position, normals = geometry.attributes.normal
  if (!mesh.matrixWorld.elements.every(Number.isFinite)) throw Error(`Invalid world matrix: ${mesh.name}`)
  const transform = new Matrix4().copy(mesh.matrixWorld).setPosition(zero)
  const origin = vector().setFromMatrixPosition(mesh.matrixWorld)
  const key = [position.version, normals?.version, geometry.index?.version, inset, ...transform.elements].join(':')
  let cached = geometryCache.get(geometry)
  if (!cached) geometryCache.set(geometry, cached = new Map())
  if (!cached.has(key)) {
    const normalMatrix = new Matrix3().getNormalMatrix(transform)
    const triangles = [], normal = vector()
    const count = geometry.index?.count ?? position.count
    for (let index = 0; index < count; index += 3) {
      const raw = [], inner = []
      for (let corner = 0; corner < 3; corner++) {
        const ref = geometry.index?.getX(index + corner) ?? index + corner
        const point = vector().fromBufferAttribute(position, ref).applyMatrix4(transform)
        if (!Number.isFinite(point.lengthSq())) throw Error(`Invalid vertex: ${mesh.name}`)
        raw.push(point)
        if (normals) inner.push(point.clone().addScaledVector(normal.fromBufferAttribute(normals, ref).applyNormalMatrix(normalMatrix), -inset))
      }
      if (!Triangle.getNormal(...raw, normal).lengthSq()) continue
      if (!normals) for (const point of raw) inner.push(point.clone().addScaledVector(normal, -inset))
      const box = new Box3().setFromPoints(raw)
      for (const point of inner) box.expandByPoint(point)
      triangles.push({ raw, inner, box, center: box.getCenter(vector()) })
    }
    if (!triangles.length) throw Error(`Empty geometry: ${mesh.name}`)
    if (cached.size >= 16) cached.delete(cached.keys().next().value)
    cached.set(key, { tree: buildTree(triangles), sample: triangles[0].raw[0] })
  }
  const data = cached.get(key)
  return { ...data, origin, box: data.tree.box.clone().translate(origin) }
}

const moved = [vector(), vector(), vector()]
function translate(points, offset) {
  for (let index = 0; index < 3; index++) moved[index].addVectors(points[index], offset)
  return moved
}

function visit(first, second, offset, result) {
  if (gapSq(first.box, second.box, offset) > result.bound) return
  if (first.triangles && second.triangles) {
    for (const left of first.triangles) for (const right of second.triangles) {
      const lower = gapSq(left.box, right.box, offset)
      if (lower > result.bound) continue
      if (lower === 0 && moller(left.inner, translate(right.inner, offset))) {
        result.hit = true
        return
      }
      if (result.bound > 0 && lower < result.bound) {
        const distance = distanceSq(left.raw, translate(right.raw, offset), Infinity)
        result.best = Math.min(result.best, distance)
        result.bound = Math.min(result.bound, result.best)
      }
    }
  } else if (!first.triangles && (second.triangles || first.size >= second.size)) {
    visit(first.left, second, offset, result)
    if (!result.hit) visit(first.right, second, offset, result)
  } else {
    visit(first, second.left, offset, result)
    if (!result.hit) visit(first, second.right, offset, result)
  }
}

const ray = new Ray(vector(), new Vector3(.931, .379, .217).normalize())
function contains(tree, sample) {
  if (!tree.box.containsPoint(sample)) return false
  ray.origin.copy(sample)
  const hits = new Set()
  function trace(node) {
    if (!ray.intersectsBox(node.box)) return
    if (!node.triangles) { trace(node.left); trace(node.right); return }
    for (const triangle of node.triangles) {
      if (ray.intersectTriangle(...triangle.raw, false, nearest)) hits.add(Math.round(nearest.distanceTo(sample) * 1e6))
    }
  }
  trace(tree)
  return hits.size % 2 === 1 && !hits.has(0)
}

export function worldParts(parts, inset = .35) {
  return Array.from(parts, part => {
    const root = part.object ?? part.group ?? part
    root.updateWorldMatrix(true, true)
    const meshes = [], box = new Box3()
    root.traverse(mesh => {
      if (!mesh.isMesh || mesh.userData.isHelper) return
      const data = meshWorldData(mesh, inset)
      meshes.push(data)
      box.union(data.box)
    })
    if (!meshes.length) throw Error(`No solid: ${root.name}`)
    return { id: part.instanceId ?? root.name, meshes, box }
  })
}

export function inspectPair(first, second, distanceLimit = Infinity) {
  const result = { hit: false, best: Infinity, bound: distanceLimit ** 2 }
  const offset = vector()
  for (const left of first.meshes) for (const right of second.meshes) {
    if (gapSq(left.box, right.box, zero) > result.bound) continue
    offset.subVectors(right.origin, left.origin)
    visit(left.tree, right.tree, offset, result)
    if (!result.hit && left.box.intersectsBox(right.box)) {
      if (left.box.containsBox(right.box)) result.hit = contains(left.tree, right.sample.clone().add(offset))
      if (right.box.containsBox(left.box)) result.hit ||= contains(right.tree, left.sample.clone().sub(offset))
    }
    if (result.hit) return { overlap: true, distance: 0 }
  }
  return { overlap: false, distance: Math.sqrt(result.best) }
}

export function auditSpatial(parts, { assembled = true, final = false, minGap = 3, inset = .35 } = {}) {
  const solids = worldParts(parts, inset)
  const neighbors = new Map(solids.map(solid => [solid.id, new Set()]))
  const overlapPairs = [], gapViolations = [], contacts = [], minNeighborDistMm = {}
  const threshold = final ? minGap : assembled ? 1.5 : 0
  let candidates = 0, minimum = Infinity
  for (const solid of solids) minNeighborDistMm[solid.id] = Infinity
  for (let index = 0; index < solids.length; index++) {
    const first = solids[index]
    for (let other = index + 1; other < solids.length; other++) {
      const second = solids[other]
      const limit = final ? Math.max(minGap, minimum) : threshold
      if (gapSq(first.box, second.box, zero) > limit ** 2) continue
      candidates++
      const { overlap, distance } = inspectPair(first, second, limit)
      const pair = [first.id, second.id]
      if (overlap) overlapPairs.push(pair)
      minimum = Math.min(minimum, distance)
      if (final && distance < minGap) gapViolations.push([...pair, distance])
      if (!assembled || overlap || distance > 1.5) continue
      contacts.push([...pair, distance])
      for (const id of pair) minNeighborDistMm[id] = Math.min(minNeighborDistMm[id], distance)
      neighbors.get(first.id).add(second.id)
      neighbors.get(second.id).add(first.id)
    }
  }
  const roots = solids.filter(solid => Math.abs(solid.box.min.y) <= 2).map(solid => solid.id)
  const seen = new Set(assembled ? roots.slice(0, 1) : [])
  for (const current of seen) for (const id of neighbors.get(current)) seen.add(id)
  const disconnectedParts = assembled ? solids.map(solid => solid.id).filter(id => !seen.has(id)) : []
  const supports = {}
  if (assembled) {
    const distances = new Map(contacts.map(([first, second, gap]) => [[first, second].sort().join('/'), gap]))
    const pending = new Set(roots)
    for (const id of roots) supports[id] = { parentInstanceId: null, supportGapMm: Math.abs(solids.find(solid => solid.id === id).box.min.y) }
    for (const parentInstanceId of pending) for (const id of neighbors.get(parentInstanceId)) {
      if (pending.has(id)) continue
      supports[id] = { parentInstanceId, supportGapMm: distances.get([parentInstanceId, id].sort().join('/')) }
      pending.add(id)
    }
  }
  return { totalPairs: solids.length * (solids.length - 1) / 2, candidates, overlapPairs, contacts, roots,
    disconnectedParts, supports, minNeighborDistMm, gapViolations, minGapMm: minimum }
}

export function trackWithdrawal(model, progress, scope = null) {
  const errors = []
  for (const mate of model.coaxialInsertPairs) {
    const { host, pin, axis, insertionDepth } = mate
    const bore = model.registry.get(host), journal = model.registry.get(pin)
    if (scope && bore.subassemblyId !== scope) continue
    const direction = new Vector3(...axis)
    if (journal.system === 4) direction.applyAxisAngle(new Vector3(0, 1, 0), journal.frame.rotation.y)
    const delta = vector().subVectors(journal.object.position, bore.object.position)
    const axial = delta.dot(direction), lateral = delta.addScaledVector(direction, -axial).length()
    const previous = progress.get(mate) ?? 0
    if (previous < insertionDepth && lateral > 1e-5 && Math.abs(axial) < insertionDepth) errors.push(`${host}/${pin}: lateral movement before withdrawal`)
    if (previous < insertionDepth && Math.abs(axial) + 1e-5 < previous) errors.push(`${host}/${pin}: reversing while inserted`)
    progress.set(mate, Math.max(previous, Math.abs(axial)))
  }
  return errors
}

function radiusAt(mesh, origin, axis, radius) {
  const point = vector(), position = mesh.geometry.attributes.position
  const angular = new Set(), sample = vector(), tangent = vector().crossVectors(axis, Math.abs(axis.y) > .9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).normalize()
  const across = vector().crossVectors(axis, tangent)
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld).sub(origin)
    sample.copy(point).addScaledVector(axis, -point.dot(axis))
    if (Math.abs(sample.length() - radius) < .012) angular.add(Math.round(Math.atan2(sample.dot(tangent), sample.dot(across)) * 500))
  }
  return angular.size
}

export function validateCoaxialPairs(model) {
  model.root.updateMatrixWorld(true)
  const errors = []
  for (const mate of model.coaxialInsertPairs) {
    const { host, pin, axis, boreRadius, pinRadius, insertionDepth } = mate
    const first = model.registry.get(host), second = model.registry.get(pin)
    const gap = boreRadius - pinRadius, direction = new Vector3(...axis)
    if (!first || !second || !Number.isFinite(insertionDepth) || insertionDepth <= 0 || gap < .15 || gap > .5 || Math.abs(direction.length() - 1) > 1e-7) {
      errors.push(`${host}/${pin}: invalid dimensions`); continue
    }
    const pinMesh = second.frame.children.find(mesh => mesh.userData.turning?.outer === pinRadius)
    if (!pinMesh) { errors.push(`${pin}: missing journal`); continue }
    const axisName = pinMesh.userData.turning.axis
    const actual = vector(); actual[axisName] = 1; actual.transformDirection(pinMesh.matrixWorld)
    const origin = vector().setFromMatrixPosition(pinMesh.matrixWorld)
    if (Math.abs(actual.dot(direction)) < 1 - 1e-8 || !first.frame.children.some(mesh => radiusAt(mesh, origin, direction, boreRadius) >= 8)) {
      errors.push(`${host}/${pin}: eccentric journal or missing bore`)
    }
  }
  return errors
}
