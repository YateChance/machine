import { Box3, Matrix3, Matrix4, Quaternion, Ray, Triangle, Vector3 } from 'three'
import { pathToFileURL } from 'node:url'
import { loadProfile, parseArgs, openAudit } from './audit-adapter.mjs'
export { loadProfile }

const fallback = loadProfile()
export function auditOptions(options = {}) {
  if (typeof options === 'number') options = { inset: options }
  const profile = options.profile ? loadProfile(options.profile) : options.spatialAudit ? options : fallback
  const config = { unitToMm: profile.unitToMm ?? 1, ...fallback.spatialAudit, ...profile.spatialAudit, ...options }
  config.insetMm = options.inset ?? config.insetMm
  config.terminalGapMm = options.minGap ?? config.terminalGapMm
  if (!(config.unitToMm > 0 && Number.isFinite(config.unitToMm)) || !['single_component', 'multi_root'].includes(config.supportMode)) throw Error('Invalid scale or support mode')
  for (const key of ['insetMm', 'minInsetMm', 'adaptiveInsetThicknessRatio', 'contactToleranceMm', 'groundToleranceMm', 'terminalGapMm', 'maxGapSearchMm']) {
    if (!Number.isFinite(config[key]) || config[key] < 0) throw Error(`Invalid ${key}`)
  }
  return config
}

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

let geometryCache = new WeakMap(), separationCache = new WeakMap()
export function clearGeometryCache() {
  geometryCache = new WeakMap()
  separationCache = new WeakMap()
}

function buildTree(raw, inner, bounds, count, degenerate = 0, signedVolume = 0) {
  const order = new Int32Array(count)
  for (let index = 0; index < count; index++) order[index] = index
  const capacity = 2 ** (1 + Math.ceil(Math.log2(Math.max(1, count / 6))))
  const nodes = new Float64Array(6 * capacity), links = new Int32Array(2 * capacity)
  let next = 0
  function build(start, end) {
    const node = next++, base = 6 * node
    nodes.fill(Infinity, base, base + 3)
    nodes.fill(-Infinity, base + 3, base + 6)
    for (let index = start; index < end; index++) {
      const offset = 6 * order[index]
      for (let axis = 0; axis < 3; axis++) {
        nodes[base + axis] = Math.min(nodes[base + axis], bounds[offset + axis])
        nodes[base + 3 + axis] = Math.max(nodes[base + 3 + axis], bounds[offset + 3 + axis])
      }
    }
    if (end - start <= 6) {
      links[2 * node] = ~start
      links[2 * node + 1] = end
    } else {
      let axis = 0
      for (let dim = 1; dim < 3; dim++) {
        if (nodes[base + dim + 3] - nodes[base + dim] > nodes[base + axis + 3] - nodes[base + axis]) axis = dim
      }
      order.subarray(start, end).sort((left, right) => bounds[left * 6 + axis] + bounds[left * 6 + axis + 3] -
        bounds[right * 6 + axis] - bounds[right * 6 + axis + 3])
      const mid = (start + end) >>> 1
      links[2 * node] = build(start, mid)
      links[2 * node + 1] = build(mid, end)
    }
    return node
  }
  build(0, count)
  return { raw, inner, bounds, nodes, links, order, count, degenerate, signedVolume }
}

const pointsA = [vector(), vector(), vector()], pointsB = [vector(), vector(), vector()]
function triangulate(geometry, transform, inset) {
  const { position, normal } = geometry.attributes
  const normalMatrix = new Matrix3().getNormalMatrix(transform)
  const flip = transform.determinant() < 0
  const vertices = geometry.index?.count ?? position.count
  if (vertices % 3) throw Error('Incomplete triangle')
  const raw = new Float64Array(vertices * 3), inner = new Float64Array(vertices * 3)
  const bounds = new Float64Array(vertices * 2), direction = vector(), face = vector()
  let count = 0, degenerate = 0, signedVolume = 0
  for (let start = 0; start < vertices; start += 3) {
    for (let corner = 0; corner < 3; corner++) {
      const slot = flip && corner > 0 ? 3 - corner : corner
      const ref = geometry.index?.getX(start + slot) ?? start + slot
      const point = pointsA[corner].fromBufferAttribute(position, ref).applyMatrix4(transform)
      if (!Number.isFinite(point.lengthSq())) throw Error('Invalid vertex')
    }
    if (Triangle.getNormal(...pointsA, face).lengthSq() < 1e-16) { degenerate++; continue }
    const [a, b, c] = pointsA
    signedVolume += (a.x * (b.y * c.z - b.z * c.y) + a.y * (b.z * c.x - b.x * c.z) + a.z * (b.x * c.y - b.y * c.x)) / 6
    for (let corner = 0; corner < 3; corner++) {
      const slot = flip && corner > 0 ? 3 - corner : corner
      const ref = geometry.index?.getX(start + slot) ?? start + slot
      const axis = normal ? direction.fromBufferAttribute(normal, ref).applyNormalMatrix(normalMatrix) : face
      if (!Number.isFinite(axis.lengthSq())) throw Error('Invalid normal')
      const offset = count * 9 + corner * 3
      pointsA[corner].toArray(raw, offset)
      pointsB[corner].copy(pointsA[corner]).addScaledVector(axis.lengthSq() ? axis : face, -inset).toArray(inner, offset)
    }
    for (let axis = 0; axis < 3; axis++) {
      const offset = count * 9 + axis
      bounds[count * 6 + axis] = Math.min(raw[offset], raw[offset + 3], raw[offset + 6], inner[offset], inner[offset + 3], inner[offset + 6])
      bounds[count * 6 + axis + 3] = Math.max(raw[offset], raw[offset + 3], raw[offset + 6], inner[offset], inner[offset + 3], inner[offset + 6])
    }
    count++
  }
  if (!count) throw Error('Empty geometry')
  return buildTree(raw, inner, bounds, count, degenerate, signedVolume)
}

function meshWorldData({ geometry, transform, box }, inset) {
  const origin = vector().setFromMatrixPosition(transform)
  transform.setPosition(zero)
  const { position, normal } = geometry.attributes
  const key = [position.version, normal?.version, geometry.index?.version, inset, ...transform.elements].join(':')
  let cache = geometryCache.get(geometry)
  if (!cache || cache.position !== position || cache.normal !== normal || cache.index !== geometry.index) {
    cache = { position, normal, index: geometry.index, trees: new Map() }
    geometryCache.set(geometry, cache)
  }
  if (!cache.trees.has(key)) {
    if (cache.trees.size >= 2) cache.trees.delete(cache.trees.keys().next().value)
    cache.trees.set(key, triangulate(geometry, transform, inset))
  }
  return { tree: cache.trees.get(key), origin, box }
}

function partSettings(part, config) {
  const id = part.instanceId ?? (part.isObject3D ? part.name : part.id)
  return { ...config, ...config.subassemblyOverrides?.[part.subassemblyId], ...config.partOverrides?.[id], ...part.spatialAudit }
}

export function worldParts(parts, options = {}) {
  const config = auditOptions(options), scale = new Matrix4().makeScale(config.unitToMm, config.unitToMm, config.unitToMm)
  const { filterSubassemblies, activePropId } = config
  if (filterSubassemblies != null || activePropId != null) {
    const groups = filterSubassemblies == null ? null : new Set(typeof filterSubassemblies === 'string' ? [filterSubassemblies] : filterSubassemblies)
    parts = Array.from(parts).filter(part => {
      const data = (part.object ?? part.group ?? part).userData
      const group = part.subassemblyId ?? data?.subassemblyId
      return (!groups || groups.has(group)) && (activePropId == null || (part.propId ?? data?.propId ?? group) === activePropId)
    })
    if (!parts.length) throw Error('Empty subassembly or active prop selection')
  }
  const unique = new Set()
  return Array.from(parts, (part, index) => {
    const root = part.object ?? part.group ?? part
    const id = part.instanceId ?? (part.isObject3D ? root.name : part.id ?? root.name)
    if (!id || unique.has(id)) throw Error(`Missing or duplicate part: ${id}`)
    unique.add(id)
    root.updateWorldMatrix(true, true)
    const sources = [], box = new Box3(), policy = partSettings(part, config)
    root.traverse(mesh => {
      if (!mesh.isMesh || mesh.userData.isHelper || mesh.userData.isGhost) return
      const geometry = mesh.geometry, position = geometry.attributes.position
      const count = mesh.isInstancedMesh ? mesh.count : 1
      for (let instance = 0; instance < count; instance++) {
        const transform = new Matrix4().multiplyMatrices(scale, mesh.matrixWorld)
        if (mesh.isInstancedMesh) {
          const local = new Matrix4()
          mesh.getMatrixAt(instance, local)
          transform.multiply(local)
        }
        if (!transform.elements.every(Number.isFinite)) throw Error(`Invalid world matrix: ${id}`)
        const meshBox = new Box3(), point = vector()
        for (let vertex = 0; vertex < position.count; vertex++) meshBox.expandByPoint(point.fromBufferAttribute(position, vertex).applyMatrix4(transform))
        box.union(meshBox)
        sources.push({ geometry, transform, box: meshBox })
      }
    })
    if (!sources.length) throw Error(`No solid: ${id}`)
    const size = box.getSize(vector())
    let shortest = Math.min(size.x, size.y, size.z)
    if (sources.length === 1) {
      const { geometry, transform } = sources[0]
      const local = new Box3().setFromBufferAttribute(geometry.attributes.position).getSize(vector())
      local.multiply(vector().setFromMatrixScale(transform))
      shortest = Math.min(shortest, local.x, local.y, local.z)
    }
    const minThicknessMm = policy.minThicknessMm ?? shortest
    const effInset = policy.effectiveInsetMm ?? Math.max(policy.minInsetMm, Math.min(policy.insetMm, minThicknessMm * policy.adaptiveInsetThicknessRatio))
    if (!Number.isFinite(effInset) || effInset < 0) throw Error(`Invalid inset: ${id}`)
    const meshes = sources.map(source => meshWorldData(source, effInset))
    return { id, index, meshes, box, part, policy, minThicknessMm, effInset }
  })
}

function flatGap(left, first, right, second, shift) {
  const across = Math.max(0, left[first] - right[second + 3] - shift.x, right[second] + shift.x - left[first + 3])
  const height = Math.max(0, left[first + 1] - right[second + 4] - shift.y, right[second + 1] + shift.y - left[first + 4])
  const depth = Math.max(0, left[first + 2] - right[second + 5] - shift.z, right[second + 2] + shift.z - left[first + 5])
  return across * across + height * height + depth * depth
}

function unpack(data, index, points, shift) {
  for (let corner = 0; corner < 3; corner++) points[corner].fromArray(data, index * 9 + corner * 3).add(shift)
  return points
}

function visit(left, first, right, second, shift, result) {
  if (flatGap(left.nodes, first * 6, right.nodes, second * 6, shift) > result.bound) return
  const firstLink = left.links[first * 2], secondLink = right.links[second * 2]
  if (firstLink >= 0 && (secondLink < 0 || left.count >= right.count)) {
    visit(left, firstLink, right, second, shift, result)
    if (!result.hit) visit(left, left.links[first * 2 + 1], right, second, shift, result)
  } else if (secondLink >= 0) {
    visit(left, first, right, secondLink, shift, result)
    if (!result.hit) visit(left, first, right, right.links[second * 2 + 1], shift, result)
  } else {
    for (let row = ~firstLink; row < left.links[first * 2 + 1]; row++) {
      const source = left.order[row]
      for (let col = ~secondLink; col < right.links[second * 2 + 1]; col++) {
        const target = right.order[col]
        const lower = flatGap(left.bounds, source * 6, right.bounds, target * 6, shift)
        if (lower > result.bound) continue
        if (lower === 0 && result.intersects && moller(unpack(left.inner, source, pointsA, zero), unpack(right.inner, target, pointsB, shift))) {
          result.hit = true
          return
        }
        if (lower <= result.bound && result.best > 0 && result.measure) {
          const distance = distanceSq(unpack(left.raw, source, pointsA, zero), unpack(right.raw, target, pointsB, shift), Infinity)
          if (distance <= result.bound) result.bound = result.best = distance
        }
      }
    }
  }
}

const ray = new Ray(vector(), new Vector3(.931, .379, .217).normalize()), nodeBox = new Box3()
function contains(tree, sample) {
  ray.origin.copy(sample)
  const hits = new Set()
  function trace(node) {
    nodeBox.min.fromArray(tree.nodes, 6 * node)
    nodeBox.max.fromArray(tree.nodes, 6 * node + 3)
    if (!ray.intersectsBox(nodeBox)) return
    const start = tree.links[2 * node], end = tree.links[2 * node + 1]
    if (start >= 0) { trace(start); trace(end); return }
    for (let index = ~start; index < end; index++) {
      unpack(tree.raw, tree.order[index], pointsA, zero)
      if (ray.intersectTriangle(...pointsA, false, nearest)) hits.add(Math.round(nearest.distanceTo(sample) * 1e6))
    }
  }
  trace(0)
  return hits.size % 2 === 1 && !hits.has(0)
}

export function inspectPair(first, second, distanceLimit = Infinity, measure = distanceLimit > 0) {
  const result = { hit: false, best: Infinity, bound: distanceLimit ** 2, measure }
  const offset = vector()
  for (const left of first.meshes) for (const right of second.meshes) {
    if (gapSq(left.box, right.box, zero) > result.bound) continue
    offset.subVectors(right.origin, left.origin)
    let previous
    if (!measure) {
      previous = separationCache.get(left.tree)
      if (!previous) separationCache.set(left.tree, previous = new WeakMap())
      if (previous.get(right.tree)?.equals(offset)) continue
    }
    result.intersects = ['x', 'y', 'z'].every(axis => Math.min(left.box.max[axis], right.box.max[axis]) - Math.max(left.box.min[axis], right.box.min[axis]) > epsilon)
    visit(left.tree, 0, right.tree, 0, offset, result)
    if (!result.hit && result.intersects) {
      if (left.box.containsBox(right.box)) result.hit = contains(left.tree, vector().fromArray(right.tree.raw).add(offset))
      if (right.box.containsBox(left.box)) result.hit ||= contains(right.tree, vector().fromArray(left.tree.raw).sub(offset))
    }
    if (result.hit) return { overlap: true, distance: 0 }
    if (previous) previous.set(right.tree, offset.clone())
  }
  return { overlap: false, distance: Math.sqrt(result.best) }
}

function rootGap(solid) {
  const { part, id, policy, box } = solid
  const data = (part.object ?? part.group ?? part).userData
  const tags = new Set(part.tags ?? data?.tags ?? part.userData?.tags ?? [])
  if (policy.externalSubassemblies?.includes(part.subassemblyId)) return 0
  let best = Infinity
  for (const anchor of policy.rootAnchors) {
    if (anchor.type === 'ground_y') {
      const gap = Math.abs(box.min.y - anchor.y * policy.unitToMm)
      if (gap <= (anchor.tolMm ?? policy.groundToleranceMm)) best = Math.min(best, gap)
    } else if (anchor.type === 'part_ids') {
      if ((anchor.ids ?? anchor.partIds).includes(id)) return 0
    } else if (anchor.type === 'anchor_tag') {
      if (data?.supportRoot === true || part.userData?.supportRoot === true || (anchor.tag && tags.has(anchor.tag))) return 0
    } else if (anchor.type === 'wall_tag' || anchor.type === 'ceiling_tag') {
      if (tags.has(anchor.tag ?? anchor.type)) return 0
    } else throw Error(`Unsupported anchor: ${anchor.type}`)
  }
  return best
}

function supportGraph(solids, contacts, assembled, mode) {
  const roots = [], supports = Object.create(null), disconnectedParts = [], islands = []
  if (assembled) {
    const neighbors = new Map(solids.map(({ id }) => [id, []]))
    for (const [first, second, gap] of contacts) {
      neighbors.get(first).push([second, gap])
      neighbors.get(second).push([first, gap])
    }
    const pending = new Set()
    for (const solid of solids) {
      const supportGapMm = rootGap(solid)
      if (!Number.isFinite(supportGapMm)) continue
      roots.push(solid.id)
      if (mode === 'multi_root' || !pending.size) {
        pending.add(solid.id)
        supports[solid.id] = { parentInstanceId: null, supportGapMm }
      }
    }
    for (const parentInstanceId of pending) {
      for (const [id, supportGapMm] of neighbors.get(parentInstanceId)) {
        if (pending.has(id)) continue
        pending.add(id)
        supports[id] = { parentInstanceId, supportGapMm }
      }
    }
    for (const { id } of solids) if (!pending.has(id)) disconnectedParts.push(id)
    const remaining = new Set(disconnectedParts)
    for (const id of remaining) {
      const cluster = new Set([id])
      for (const member of cluster) {
        remaining.delete(member)
        for (const [other] of neighbors.get(member)) if (remaining.has(other)) cluster.add(other)
      }
      islands.push([...cluster])
    }
  }
  return { roots, supports, disconnectedParts, islands }
}

export function auditSpatial(parts, options = {}) {
  const config = auditOptions(options)
  const { assembled = true, final = false, supportMode, maxGapSearchMm, focus } = config
  const solids = worldParts(parts, config)
  const sorted = [...solids].sort((left, right) => left.box.min.x - right.box.min.x)
  const overlapPairs = [], gapViolations = [], contacts = [], minNeighborDistMm = Object.create(null)
  let candidates = 0, minimum = Infinity, maxTolerance = 0, maxRequired = 0, triangles = 0, degenerateTris = 0
  for (const solid of solids) {
    minNeighborDistMm[solid.id] = Infinity
    if (assembled) maxTolerance = Math.max(maxTolerance, solid.policy.contactToleranceMm)
    if (final) maxRequired = Math.max(maxRequired, solid.policy.terminalGapMm)
    for (const mesh of solid.meshes) {
      triangles += mesh.tree.count
      degenerateTris += mesh.tree.degenerate
    }
  }
  for (let index = 0; index < sorted.length; index++) {
    const left = sorted[index]
    for (let other = index + 1; other < sorted.length; other++) {
      const right = sorted[other]
      const search = final ? Math.min(minimum, maxGapSearchMm) : 0
      if (right.box.min.x - left.box.max.x > Math.max(maxTolerance, maxRequired, search)) break
      if (focus && !focus.has(left.id) && !focus.has(right.id)) continue
      const contact = Math.min(left.policy.contactToleranceMm, right.policy.contactToleranceMm)
      const required = Math.max(left.policy.terminalGapMm, right.policy.terminalGapMm)
      const limit = Math.max(assembled ? contact : 0, final ? required : 0, search)
      if (gapSq(left.box, right.box, zero) > limit ** 2) continue
      candidates++
      const { overlap, distance } = inspectPair(left, right, limit, assembled || final)
      const pair = left.index < right.index ? [left.id, right.id] : [right.id, left.id]
      if (overlap) overlapPairs.push(pair)
      minimum = Math.min(minimum, distance)
      if (final && distance < required) gapViolations.push([...pair, distance])
      if (!assembled || overlap || distance > contact) continue
      contacts.push([...pair, distance])
      for (const id of pair) minNeighborDistMm[id] = Math.min(minNeighborDistMm[id], distance)
    }
  }
  return { totalPairs: solids.length * (solids.length - 1) / 2, triangles, degenerateTris, candidates, overlapPairs, contacts,
    ...supportGraph(solids, contacts, assembled && !focus, supportMode), minNeighborDistMm, gapViolations,
    minGapMm: minimum, gapSearchCapped: final && !Number.isFinite(minimum) }
}

/**
 * Fast closedness, outward winding & non-manifold edge audit over world-space solids.
 */
export function auditTopology(parts, options = {}) {
  const solids = worldParts(parts, auditOptions(options))
  const openShellParts = [], nonManifoldParts = [], invertedWindingParts = []
  let degenerateTris = 0, watertightParts = 0
  const keyOf = (arr, o) => `${Math.round(arr[o] * 1000)},${Math.round(arr[o + 1] * 1000)},${Math.round(arr[o + 2] * 1000)}`
  for (const solid of solids) {
    const edges = new Map()
    let tris = 0, vol = 0
    for (const { tree, origin } of solid.meshes) {
      degenerateTris += tree.degenerate
      vol += tree.signedVolume
      tris += tree.count
      const raw = tree.raw
      for (let i = 0; i < tree.count; i++) {
        const b = i * 9
        const p = [
          raw[b] + origin.x, raw[b + 1] + origin.y, raw[b + 2] + origin.z,
          raw[b + 3] + origin.x, raw[b + 4] + origin.y, raw[b + 5] + origin.z,
          raw[b + 6] + origin.x, raw[b + 7] + origin.y, raw[b + 8] + origin.z,
        ]
        const k0 = keyOf(p, 0), k1 = keyOf(p, 3), k2 = keyOf(p, 6)
        for (const ek of [k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`, k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`, k2 < k0 ? `${k2}|${k0}` : `${k0}|${k2}`]) {
          edges.set(ek, (edges.get(ek) ?? 0) + 1)
        }
      }
    }
    let open = 0, nonManifold = 0
    for (const c of edges.values()) { if (c === 1) open++; else if (c > 2) nonManifold++ }
    if (tris >= 4 && open === 0) {
      watertightParts++
      if (vol < -1e-4) invertedWindingParts.push(solid.id)
    } else openShellParts.push(solid.id)
    if (nonManifold > 0) nonManifoldParts.push(solid.id)
  }
  return { parts: solids.length, watertightParts, openShellParts, nonManifoldParts, invertedWindingParts, degenerateTris }
}

function asVector(value) { return value?.isVector3 ? value.clone() : vector().fromArray(value) }
function mateAxis(mate, model, journal) {
  const explicit = mate.getAxisWorld?.(model)
  if (explicit) return asVector(explicit)
  if (!mate.axisLocal) return asVector(mate.axis)
  const frame = journal.frame ?? journal.object
  return asVector(mate.axisLocal).applyQuaternion(frame.getWorldQuaternion?.(new Quaternion()) ?? frame.quaternion)
}

function worldPosition(object) {
  return object.getWorldPosition ? object.getWorldPosition(vector()) : object.position.clone()
}

export function trackWithdrawal(model, progress, scope = null, options = {}) {
  const errors = [], scale = options.unitToMm ?? options.profile?.unitToMm ?? model.unitToMm ?? 1
  for (const mate of model.coaxialInsertPairs) {
    const { host, pin, insertionDepth } = mate
    const bore = model.registry.get(host), journal = model.registry.get(pin)
    if (scope && (bore.subassemblyId !== scope || journal.subassemblyId !== scope)) continue
    const axis = mateAxis(mate, model, journal)
    if (!(axis.lengthSq() > 0 && Number.isFinite(axis.lengthSq()) && insertionDepth > 0)) throw Error(`Invalid mate: ${host}/${pin}`)
    axis.normalize()
    const movement = worldPosition(journal.object).sub(worldPosition(bore.object))
    if (mate.restDeltaWorld) movement.sub(asVector(mate.restDeltaWorld))
    movement.multiplyScalar(scale)
    const signed = movement.dot(axis), axial = mate.withdrawalSign ? signed * mate.withdrawalSign : Math.abs(signed)
    const lateral = movement.addScaledVector(axis, -signed).length()
    const previous = progress.get(mate) ?? 0
    if (previous < insertionDepth && axial < insertionDepth && lateral > 1e-5) errors.push(`${host}/${pin}: lateral movement before withdrawal`)
    if (previous < insertionDepth && axial + 1e-5 < previous) errors.push(`${host}/${pin}: reversing while inserted`)
    progress.set(mate, Math.max(previous, axial))
  }
  return errors
}

function radiusAt(mesh, origin, axis, radius, scale) {
  const point = vector(), position = mesh.geometry.attributes.position
  const angular = new Set(), tangent = vector().crossVectors(axis, Math.abs(axis.y) > .9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).normalize()
  const across = vector().crossVectors(axis, tangent)
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld).sub(origin).multiplyScalar(scale)
    point.addScaledVector(axis, -point.dot(axis))
    if (Math.abs(point.length() - radius) < Math.min(.012, radius * .005)) angular.add(Math.round(Math.atan2(point.dot(tangent), point.dot(across)) * 500))
  }
  return angular.size
}

export function validateCoaxialPairs(model, options = {}) {
  model.root.updateMatrixWorld(true)
  const errors = [], config = auditOptions(options)
  for (const mate of model.coaxialInsertPairs) {
    const { host, pin, boreRadius, pinRadius, insertionDepth } = mate
    const first = model.registry.get(host), second = model.registry.get(pin)
    if (!first || !second) { errors.push(`${host}/${pin}: missing part`); continue }
    const [minimum, maximum] = mate.coaxialGapRangeMm ?? partSettings(first, config).coaxialGapRangeMm
    const gap = boreRadius - pinRadius, direction = mateAxis(mate, model, second)
    if (!Number.isFinite(insertionDepth) || insertionDepth <= 0 || !(pinRadius > 0 && gap >= minimum - epsilon && gap <= maximum + epsilon) || !(Math.abs(direction.length() - 1) <= 1e-7)) {
      errors.push(`${host}/${pin}: invalid dimensions`); continue
    }
    const pinMesh = mate.pinMesh ?? second.frame.children.find(mesh => mesh.userData.turning?.outer === pinRadius)
    if (!pinMesh) { errors.push(`${pin}: missing journal`); continue }
    const actual = vector()
    actual[mate.pinAxisName ?? pinMesh.userData.turning.axis] = 1
    actual.transformDirection(pinMesh.matrixWorld)
    const origin = vector().setFromMatrixPosition(pinMesh.matrixWorld)
    if (Math.abs(actual.dot(direction)) < 1 - 1e-8 || !first.frame.children.some(mesh => mesh.isMesh && radiusAt(mesh, origin, direction, boreRadius, config.unitToMm) >= 8)) {
      errors.push(`${host}/${pin}: eccentric journal or missing bore`)
    }
  }
  return errors
}

export async function selfTest(profile = fallback) {
  const { default: assert } = await import('node:assert/strict')
  const { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Mesh, Object3D, Path, Shape, SphereGeometry } = await import('three')
  const block = (name, across, height, depth, location) => {
    const mesh = new Mesh(new BoxGeometry(across, height, depth))
    mesh.name = name
    mesh.position.set(...location)
    return mesh
  }
  const base = block('base', 10, 10, 10, [0, 5, 0])
  for (const [gap, expected] of [[0, false], [.2, false], [-2, true]]) {
    const other = block('other', 10, 10, 10, [0, 15 + gap, 0])
    const result = auditSpatial([base, other])
    assert.equal(result.overlapPairs.length, Number(expected))
    if (!expected) assert.ok(Math.abs(result.contacts[0][2] - gap) < 1e-6)
  }
  assert.equal(auditSpatial([base, block('nested', 1, 1, 1, [0, 5, 0])]).overlapPairs.length, 1)
  const disk = new Shape(), hole = new Path()
  disk.absarc(0, 0, 10, 0, Math.PI * 2, false)
  hole.absarc(0, 0, 5, 0, Math.PI * 2, true)
  disk.holes.push(hole)
  const sleeve = new Mesh(new ExtrudeGeometry(disk, { depth: 12, bevelEnabled: false, curveSegments: 64 }))
  const pin = new Mesh(new CylinderGeometry(4.5, 4.5, 10, 128))
  sleeve.name = 'sleeve'; pin.name = 'pin'; pin.rotation.x = Math.PI / 2; pin.position.z = 6
  const fit = inspectPair(...worldParts([sleeve, pin]))
  assert.ok(!fit.overlap && Math.abs(fit.distance - .5) < .003)
  const sheets = [block('lower', 10, .4, 10, [0, 0, 0]), block('upper', 10, .4, 10, [0, .25, 0])]
  assert.ok(Math.abs(worldParts(sheets)[0].effInset - .1) < 1e-6)
  assert.equal(auditSpatial(sheets, { insetMm: .35 }).overlapPairs.length, 1)
  const room = ['desk', 'chair', 'lamp', 'floating'].map((name, index) => block(name, 6, 8, 6, [index * 20, index < 2 ? 4 : 40, 0]))
  room[2].userData.tags = ['lamp-anchor']
  const roots = { rootAnchors: [{ type: 'ground_y', y: 0 }, { type: 'ceiling_tag', tag: 'lamp-anchor' }] }
  assert.deepEqual(auditSpatial(room, { ...roots, supportMode: 'multi_root' }).disconnectedParts, ['floating'])
  assert.deepEqual(auditSpatial(room, { ...roots, supportMode: 'single_component' }).islands, [['chair'], ['lamp'], ['floating']])
  const mate = { host: 'hub', pin: 'shaft', axisLocal: [0, 1, 0], insertionDepth: 8 }
  const frame = new Object3D(), object = new Object3D(), progress = new Map()
  frame.rotation.set(.42, .73, -.56)
  const model = { coaxialInsertPairs: [mate], registry: new Map([['hub', { object: new Object3D() }], ['shaft', { frame, object }]]) }
  const direction = vector().fromArray(mate.axisLocal).applyQuaternion(frame.quaternion)
  object.position.copy(direction).multiplyScalar(4)
  assert.deepEqual(trackWithdrawal(model, progress), [])
  object.position.multiplyScalar(.5)
  assert.match(trackWithdrawal(model, progress)[0], /reversing/)
  object.position.x++
  assert.match(trackWithdrawal(model, progress)[0], /lateral/)
  object.position.copy(direction).multiplyScalar(9)
  assert.deepEqual(trackWithdrawal(model, progress), [])
  object.position.x++
  assert.deepEqual(trackWithdrawal(model, progress), [])
  clearGeometryCache()
  const many = Array.from({ length: 320 }, (_, index) => {
    const mesh = new Mesh(new SphereGeometry(5, 16, 9))
    mesh.name = `sample-${index}`
    mesh.position.set(index * 10.2, 5, 0)
    return mesh
  })
  const start = performance.now(), sample = auditSpatial(many), elapsedMs = performance.now() - start
  const rss = process.memoryUsage().rss
  assert.ok(sample.triangles >= 60000 && sample.contacts.length === many.length - 1)
  assert.ok(elapsedMs < 3000 && rss < 1024 ** 3, `ms=${elapsedMs}, rss=${rss}`)
  const configured = auditOptions({ profile })
  assert.deepEqual(configured.coaxialGapRangeMm, profile.spatialAudit.coaxialGapRangeMm)
  return { profile: profile.id, parts: many.length, triangles: sample.triangles, elapsedMs, rss, passed: true }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = parseArgs()
  if (args['self-test']) console.log(JSON.stringify(await selfTest(loadProfile(args.profile))))
  else {
    const { parts, options, pose, scene } = await openAudit(args)
    pose(0)
    const start = performance.now(), result = auditSpatial(parts, options)
    const elapsedMs = performance.now() - start, coaxialErrors = validateCoaxialPairs(scene, options)
    const { triangles, candidates, totalPairs, roots, overlapPairs: overlaps, disconnectedParts: floating } = result
    const partNumbers = new Set(parts.map(part => part.partNumber).filter(Boolean)).size
    const subassemblies = new Set(parts.map(part => part.subassemblyId)).size
    console.log(JSON.stringify({ parts: parts.length, partNumbers, subassemblies, coaxialPairs: scene.coaxialInsertPairs.length,
      triangles, candidates, totalPairs, contacts: result.contacts.length, roots,
      elapsedMs, peakRssBytes: process.resourceUsage().maxRSS * 1024, overlaps, floating, coaxialErrors }))
    if (overlaps.length || floating.length || coaxialErrors.length) process.exitCode = 1
  }
}

