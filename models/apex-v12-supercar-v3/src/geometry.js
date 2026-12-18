import * as THREE from 'three'

export const halfPi = Math.PI / 2, tau = 2 * Math.PI
export const vec = point => new THREE.Vector3(...point)
export const add = (...vectors) => vectors.reduce((sum, item) => sum.map((value, axis) => value + item[axis]), [0, 0, 0])
export const scale = (vector, amount) => vector.map(value => value * amount)
export const lerp = (first, last, factor) => first + (last - first) * factor
export function profile(keys, value) {
  let index = 0
  while (index + 2 < keys.length && value > keys[index + 1][0]) index++
  const [from, start] = keys[index], [to, end] = keys[index + 1]
  const [before, prev] = keys[Math.max(0, index - 1)], [after, next] = keys[Math.min(keys.length - 1, index + 2)]
  const param = Math.max(0, Math.min(1, (value - from) / (to - from)))
  const derivA = (end - prev) * (to - from) / (to - before)
  const derivB = (next - start) * (to - from) / (after - from)
  return lerp(start, end, param * param * (3 - 2 * param)) + param * (1 - param) * ((1 - param) * derivA - param * derivB)
}

export function metricGeometry(source) {
  if (source.userData.metric) return source
  const geometry = source.index ? source.toNonIndexed() : source
  const positions = geometry.attributes.position
  if (!geometry.attributes.normal) geometry.computeVertexNormals()
  const uv = new Float32Array(positions.count * 2)
  const first = new THREE.Vector3(), second = first.clone(), third = first.clone(), normal = first.clone()
  let volume = 0
  for (let index = 0; index < positions.count; index += 3) {
    first.fromBufferAttribute(positions, index)
    second.fromBufferAttribute(positions, index + 1)
    third.fromBufferAttribute(positions, index + 2)
    volume += first.dot(normal.crossVectors(second, third)) / 6
    normal.crossVectors(second.sub(first), third.sub(first))
    const nx = Math.abs(normal.x), ny = Math.abs(normal.y), nz = Math.abs(normal.z)
    const omit = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2
    for (let vertex = index; vertex < index + 3; vertex++) {
      uv[2 * vertex] = positions.getComponent(vertex, omit === 0 ? 2 : 0) / 64
      uv[2 * vertex + 1] = positions.getComponent(vertex, omit === 1 ? 2 : 1) / 64
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.clearGroups()
  geometry.userData = { ...source.userData, metric: true, volume: Math.abs(volume) }
  geometry.computeBoundingBox()
  return geometry
}

export function orient(geometry, axis) {
  if (axis === 'x') geometry.rotateY(halfPi)
  if (axis === 'y') geometry.rotateX(-halfPi)
  return geometry
}

export function revolved(points, axis = 'z', segments = 48, start = 0, sweep = tau) {
  const path = points.map(point => new THREE.Vector2(...point))
  const geometry = new THREE.LatheGeometry(path, segments, start, sweep)
  geometry.rotateX(halfPi)
  return orient(geometry, axis)
}

export function ring(outer, inner, length, axis = 'z', segments = 36, bevel = 1) {
  const cap = length / 2, chamfer = Math.min(bevel, length * .28, (outer - inner) * .28)
  const low = inner ? inner + chamfer : 0
  const path = [[low, -cap], [outer - chamfer, -cap], [outer, -cap + chamfer], [outer, cap - chamfer], [outer - chamfer, cap], [low, cap]]
  if (inner > 0) path.push([inner, cap - chamfer], [inner, -cap + chamfer], [low, -cap])
  const geometry = revolved(chamfer ? path : path.filter((point, index) => !index || point[0] !== path[index - 1][0] || point[1] !== path[index - 1][1]), axis, segments)
  geometry.userData.turning = { outer, inner, axis, length }
  return geometry
}

export function outline(points, rounding = 0) {
  const shape = new THREE.Shape()
  const toward = (point, next) => {
    const distance = Math.hypot(point[0] - next[0], point[1] - next[1])
    return point.map((value, axis) => lerp(value, next[axis], Math.min(.48, rounding / distance)))
  }
  points.forEach((point, index) => {
    const entry = toward(point, points[(index + points.length - 1) % points.length])
    if (!index) shape.moveTo(...entry)
    else shape.lineTo(...entry)
    if (rounding) shape.quadraticCurveTo(...point, ...toward(point, points[(index + 1) % points.length]))
  })
  shape.closePath()
  return shape
}

export function extrude(shape, depth, bevel = 0, axis = 'z', detail = 4) {
  const lip = Math.min(depth * .4, bevel)
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: depth - lip * 2, curveSegments: detail,
    bevelEnabled: lip > 0, bevelSize: lip, bevelThickness: lip, bevelSegments: 2 })
  geometry.translate(0, 0, -depth / 2 + lip)
  return orient(geometry, axis)
}

export function drilled(shape, holes) {
  for (const [across, height, radius] of holes) {
    const bore = new THREE.Path()
    bore.absarc(across, height, radius, 0, tau, true)
    shape.holes.push(bore)
  }
  return shape
}

export function plate(width, height, depth, radius = 2, holes = [], bevel = 0) {
  const dx = width / 2 - bevel, dy = height / 2 - bevel
  return extrude(drilled(outline([[-dx, -dy], [dx, -dy], [dx, dy], [-dx, dy]], radius), holes), depth, bevel, 'z', holes.length ? 18 : 3)
}

export function beam(first, last, radius, sides = 12, inner = 0) {
  const start = vec(first), end = vec(last), direction = end.clone().sub(start)
  const geometry = ring(radius, inner, direction.length(), 'z', sides, 0)
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.normalize()))
  return geometry.translate(...start.lerp(end, .5).toArray())
}

export function pipe(points, radius, segments = 24, sides = 10, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map(vec), closed)
  const tube = new THREE.TubeGeometry(curve, segments, radius, sides, closed)
  if (!closed) {
    const indices = Array.from(tube.index.array), base = (sides + 1) * segments
    for (let index = 1; index < sides - 1; index++) {
      indices.push(0, index + 1, index, base, base + index, base + index + 1)
    }
    tube.setIndex(indices)
  }
  return tube
}

export function shell(columns, rows, sample, thickness) {
  const vertices = [], indices = [], stride = columns + 1, layer = (rows + 1) * stride
  for (let surface = 0; surface <= 1; surface++) {
    for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
      const across = column / columns, along = row / rows
      const point = sample(across, along)
      vertices.push(...(surface ? add(point, typeof thickness === 'function' ? thickness(across, along) : thickness) : point))
      if (column && row) {
        const end = surface * layer + row * stride + column
        const corners = [end - stride - 1, end - stride, end, end - 1]
        if (surface) corners.reverse()
        indices.push(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3])
      }
    }
  }
  const edge = (first, last) => {
    const base = vertices.length / 3
    for (const index of [first, first + layer, last + layer, last]) vertices.push(...vertices.slice(index * 3, index * 3 + 3))
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  for (let col = 0; col < columns; col++) { edge(col, col + 1); edge(layer - col - 1, layer - col - 2) }
  for (let row = 0; row < rows; row++) { edge((row + 1) * stride - 1, (row + 2) * stride - 1); edge((row + 1) * stride, row * stride) }
  const middle = Math.floor(rows / 2) * stride + Math.floor(columns / 2)
  const vertex = index => new THREE.Vector3().fromArray(vertices, 3 * index)
  const normal = THREE.Triangle.getNormal(vertex(middle), vertex(middle + 1), vertex(middle + stride), new THREE.Vector3())
  if (normal.dot(vertex(middle + layer).sub(vertex(middle))) > 0) indices.reverse()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function ellipsoid(width, height, depth, detail = 16) {
  return new THREE.SphereGeometry(1, detail, Math.ceil(detail * .65)).scale(width / 2, height / 2, depth / 2)
}

export function probeDatum(geometry, normal, filter) {
  const position = geometry.attributes.position, point = new THREE.Vector3(), outward = vec(normal).normalize()
  let distance = -Infinity
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index)
    if (filter(point)) distance = Math.max(distance, point.dot(outward))
  }
  if (!Number.isFinite(distance)) throw Error('No datum in mounting window')
  return distance
}
