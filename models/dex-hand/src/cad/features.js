import { BufferGeometry, CatmullRomCurve3, CylinderGeometry, EdgesGeometry, ExtrudeGeometry, Group, LatheGeometry, LineSegments, Mesh, Path, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { edgeOf, materialOf } from './materials.js'

export const HALF = Math.PI / 2
export const TAU = Math.PI * 2
export const round = (centerX, centerY, width, height, radius, hole = false) => {
  const path = hole ? new Path() : new Shape()
  const left = centerX - width / 2, right = centerX + width / 2, bottom = centerY - height / 2, top = centerY + height / 2
  const fillet = Math.min(width / 2, height / 2, radius)
  path.moveTo(left + fillet, bottom)
  path.lineTo(right - fillet, bottom)
  path.absarc(right - fillet, bottom + fillet, fillet, -HALF, 0)
  path.lineTo(right, top - fillet)
  path.absarc(right - fillet, top - fillet, fillet, 0, HALF)
  path.lineTo(left + fillet, top)
  path.absarc(left + fillet, top - fillet, fillet, HALF, Math.PI)
  path.lineTo(left, bottom + fillet)
  path.absarc(left + fillet, bottom + fillet, fillet, Math.PI, 3 * HALF)
  path.closePath()
  return path
}

export function polygon(points, hole = false) {
  const shape = hole ? new Path() : new Shape()
  shape.setFromPoints(points.map(([horizontal, height]) => new Vector2(horizontal, height)))
  shape.closePath()
  return shape
}

export function bore(shape, centerX, centerY, radius, sides = 0) {
  const path = new Path()
  if (!sides) path.absarc(centerX, centerY, radius, 0, TAU, true)
  else {
    for (let index = 0; index <= sides; index++) {
      const angle = index * TAU / sides
      path[index ? 'lineTo' : 'moveTo'](centerX + radius * Math.cos(angle), centerY + radius * Math.sin(angle))
    }
  }
  shape.holes.push(path)
  return shape
}

export function mill(shape, thickness, bevel = 0.2, detail = 6) {
  const size = Math.min(bevel, thickness * 0.44)
  const depth = thickness - size * 2
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: size > 0, bevelSize: size, bevelThickness: size, bevelSegments: 2, curveSegments: detail }).translate(0, 0, -depth / 2)
}

export function turn(profile, divisions = 40) {
  return new LatheGeometry(profile.map(([radius, height]) => new Vector2(radius, height)), divisions)
}

export function bush(outer, inner, length, chamfer = 0.1, divisions = 36) {
  const half = length / 2
  const size = Math.min(half * 0.7, chamfer, (outer - inner) * 0.42)
  return turn([[inner + size, -half], [outer - size, -half], [outer, -half + size], [outer, half - size], [outer - size, half],
    [inner + size, half], [inner, half - size], [inner, -half + size], [inner + size, -half]], divisions)
}

export const tube = (points, radius, segments = 30, radial = 8) => new TubeGeometry(
  new CatmullRomCurve3(points.map(point => point.isVector3 ? point : new Vector3(...point))), segments, radius, radial, false)
export const torus = (radius, thickness, detail = 36) => new TorusGeometry(radius, thickness, 8, detail)
export const ball = (radius, detail = 12) => new SphereGeometry(radius, detail, 8)
export const cylinder = (radius, length, sides = 32) => new CylinderGeometry(radius, radius, length, sides)

export class Machining {
  solids = new Map()
  contours = []
  add(finish, geometry, horizontal = 0, height = 0, depth = 0, edges = true) {
    geometry.translate(horizontal, height, depth)
    if (!this.solids.has(finish)) this.solids.set(finish, [])
    this.solids.get(finish).push(geometry.index ? geometry.toNonIndexed() : geometry)
    if (edges) {
      const contour = new EdgesGeometry(geometry, 28)
      if (contour.attributes.position.count) this.contours.push(contour)
    }
    return this
  }
  finish() {
    const group = new Group()
    for (const [finish, solids] of this.solids) {
      const mesh = new Mesh(solids.length > 1 ? mergeGeometries(solids) : solids[0], materialOf(finish))
      mesh.userData.finish = finish
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
    if (this.contours.length) {
      const lines = new LineSegments(this.contours.length === 1 ? this.contours[0] : mergeGeometries(this.contours), edgeOf('solid', false))
      lines.userData.contour = true
      lines.raycast = () => {}
      group.add(lines)
    }
    return group
  }
}

export function helicalThread(radius, length, pitch, width, depth) {
  const vertices = [], indices = []
  const turns = length / pitch, steps = Math.ceil(turns * 24)
  for (let index = 0; index <= steps; index++) {
    const phase = index / steps
    const angle = phase * TAU * turns
    for (const [offset, rise] of [[-0.5, 0], [-0.24, depth], [0.24, depth], [0.5, 0]]) {
      vertices.push(new Vector3((radius + rise) * Math.sin(angle), (phase - 0.5) * length + width * offset, (radius + rise) * Math.cos(angle)))
    }
    if (index) for (let flank = 0; flank < 3; flank++) {
      const first = 4 * (index - 1) + flank
      indices.push(first, first + 4, first + 1, first + 1, first + 4, first + 5)
    }
  }
  const geometry = new BufferGeometry().setFromPoints(vertices).setIndex(indices)
  geometry.setAttribute('uv', new CylinderGeometry(1, 1, 1, 3, steps, true).attributes.uv)
  geometry.computeVertexNormals()
  return geometry
}
