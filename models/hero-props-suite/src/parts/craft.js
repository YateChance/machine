import * as THREE from 'three'
import { bridge, finish, raw, turn, vec } from '../solids.js'
import { applyPrincipalAxisUV0 } from '../../templates/check-metric-uv.mjs'

export const woods = ['oakWarm', 'oak', 'oakHoney', 'oakEnd', 'oakWarm', 'oakHoney', 'oak']
export const grain = (geometry, axis) => applyPrincipalAxisUV0(geometry, { tileMm: 150, grainAxis: axis })
export const upright = geometry => grain(geometry.clone(), [0, 1, 0])
export const axisY = direction => new THREE.Quaternion().setFromUnitVectors(vec([0,1,0]), vec(direction).normalize())
export const dome = (radius = 6.6) => turn([[0,0],[.89,0],[1,.09],[1,.2],[.94,.34],[.8,.48],[.56,.59],[.3,.65],[0,.67]].map(pair => pair.map(value => value * radius)), 20)

export function loft(rings, projection = ([across, height]) => [across, height], crease = 36) {
  const triangles = []
  for (let index = 1; index < rings.length; index++) bridge(triangles, rings[index - 1], rings[index])
  for (const [index, loop] of [rings[0], rings.at(-1)].entries()) {
    const perimeter = loop.map(point => new THREE.Vector2(...projection(point)))
    const reverse = THREE.ShapeUtils.isClockWise(perimeter) !== Boolean(index)
    for (const face of THREE.ShapeUtils.triangulateShape(perimeter, [])) {
      if (!reverse) face.reverse()
      for (const vertex of face) triangles.push(...loop[vertex])
    }
  }
  return finish(raw(triangles), false, crease)
}

export function plate(outline, thickness, bevel = 1) {
  const loop = outline.map(point => new THREE.Vector2(...point))
  if (THREE.ShapeUtils.isClockWise(loop)) loop.reverse()
  const perimeter = (level, inset) => loop.map((point, index) => {
    const normal = edge => new THREE.Vector2(-edge.y, edge.x).normalize()
    const first = normal(point.clone().sub(loop.at(index - 1)))
    const second = normal(loop[(index + 1) % loop.length].clone().sub(point))
    const offset = first.clone().add(second).multiplyScalar(inset / (1 + first.dot(second)))
    return [point.x + offset.x, point.y + offset.y, level]
  })
  const half = thickness / 2
  return loft([perimeter(-half, bevel), perimeter(-half + bevel, 0), perimeter(half - bevel, 0), perimeter(half, bevel)])
}

export function roundBoard(radius, count, index, thickness, seam, bevel) {
  const lower = Math.asin(-1 + (2 * index / count) + (index ? seam / (2 * radius) : 0))
  const upper = Math.asin(-1 + 2 * (index + 1) / count - (index < count - 1 ? seam / (2 * radius) : 0))
  const steps = Math.ceil((upper - lower) * 36)
  const top = Array.from({ length: steps + 1 }, (_, step) => {
    const angle = lower + (upper - lower) * step / steps
    return [radius * Math.sin(angle), radius * Math.cos(angle)]
  })
  const bottom = top.filter(point => point[1] > .001).reverse().map(([across, height]) => [across, -height])
  return upright(plate([...top, ...bottom], thickness, bevel))
}

export function arcBoard(sections, span, bevel, steps = 10) {
  const rings = sections.map(([depth, outer, inner, end = 0]) => {
    const half = span / 2
    const point = (angle, radius) => [Math.sin(angle) * radius, Math.cos(angle) * radius, depth]
    const arc = radius => Array.from({length: steps + 1}, (_, index) => point((index * 2 / steps - 1) * (half - bevel / radius), radius))
    return [...arc(outer - end), point(half, outer - end - bevel), point(half, inner + end + bevel), ...arc(inner + end).reverse(), point(-half, inner + end + bevel), point(-half, outer - end - bevel)]
  })
  const geometry = grain(loft(rings), [0,0,1])
  const { position, uv } = geometry.attributes
  const lengths = [0]
  for (let index = 1; index < sections.length; index++) {
    const prev = sections[index - 1], current = sections[index]
    lengths.push(lengths.at(-1) + Math.hypot(current[0] - prev[0], current[1] - prev[1]))
  }
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], normal = new THREE.Vector3()
  for (let start = 0; start < position.count; start += 3) {
    vertices.forEach((point, corner) => point.fromBufferAttribute(position, start + corner))
    THREE.Triangle.getNormal(...vertices, normal)
    if (Math.abs(normal.y) < .83) continue
    vertices.forEach((point, corner) => {
      const index = sections.findIndex(section => Math.abs(section[0] - point.z) < .001)
      uv.setXY(start + corner, lengths[index] / 150, Math.atan2(point.x, point.y) * Math.hypot(point.x, point.y) / 150)
    })
  }
  return geometry
}
