import { Vector3 } from 'three'
import { GEAR, LEAD } from '../spec/dimensions.js'
import { HALF, TAU, round, polygon, bore, mill, turn, bush, cylinder, torus, helicalThread } from './features.js'

function socketScrew(builder, part) {
  const { diameter, length, explodeAxisLocal } = part
  const axis = new Vector3(...explodeAxisLocal)
  const orient = geometry => {
    if (axis.z) geometry.rotateX(axis.z * HALF)
    if (axis.y === -1) geometry.rotateX(Math.PI)
    return geometry
  }
  const radius = diameter * 0.5
  const cap = round(0, 0, 3.57 * radius, 3.57 * radius, 1.78 * radius)
  bore(cap, 0, 0, radius * 1.03, 6)
  builder.add('steel', orient(mill(cap, diameter * 0.61, 0.08).rotateX(-HALF).translate(0, diameter * 0.655, 0)))
  builder.add('bearing', orient(turn([[0, -length], [radius * 0.69, -length], [radius * 0.83, -length + 0.25],
    [radius * 0.83, -0.25], [radius, 0], [radius * 1.72, 0], [radius * 1.86, 0.15], [radius * 1.86, diameter * 0.36], [0, diameter * 0.36]], 28)))
  builder.add('ink', orient(cylinder(1.04 * radius, 0.17, 6).rotateY(Math.PI / 6).translate(0, diameter * 0.36, 0)))
  builder.add('steel', orient(helicalThread(radius * 0.8, length - 0.58, diameter * 0.28, diameter * 0.23, radius * 0.2).translate(0, -length / 2, 0)), 0, 0, 0, false)
}

function gear(builder, pinion) {
  const count = pinion ? GEAR.pinion : GEAR.sector
  const pitch = GEAR.module * count / 2
  const step = TAU / count
  const points = []
  const start = pinion ? 0 : 8, end = pinion ? count : 32
  for (let tooth = start; tooth < end; tooth++) {
    for (const [phase, offset] of [[-0.5, -0.78], [-0.33, -0.78], [-0.19, 0.22], [-0.115, 0.64], [0.115, 0.64], [0.19, 0.22], [0.33, -0.78]]) {
      const angle = (tooth + phase) * step
      points.push([Math.cos(angle) * (pitch + offset), Math.sin(angle) * (pitch + offset)])
    }
  }
  if (!pinion) {
    for (let sample = 0; sample <= 14; sample++) {
      const angle = (end - 0.5 + sample * (count - end + start) / 14) * step
      points.push([5.7 * Math.cos(angle), 5.7 * Math.sin(angle)])
    }
  }
  const shape = polygon(points)
  bore(shape, 0, 0, pinion ? 1.88 : 2.65)
  if (!pinion) for (let index = 0; index < 5; index++) {
    const angle = 1.8 + index * 0.78
    bore(shape, 8.28 * Math.cos(angle), 8.28 * Math.sin(angle), 1.88)
  }
  const cut = mill(shape, 4, 0.035)
  const vertices = cut.attributes.position
  for (let index = 0; index < vertices.count; index++) {
    const angle = (pinion ? 1 : -1) * 0.21 * vertices.getZ(index) / pitch
    const horizontal = vertices.getX(index), vertical = vertices.getY(index)
    vertices.setXY(index, horizontal * Math.cos(angle) - vertical * Math.sin(angle), horizontal * Math.sin(angle) + vertical * Math.cos(angle))
  }
  cut.computeVertexNormals()
  builder.add(pinion ? 'gold' : 'steel', cut.rotateX(-HALF))
  builder.add('graphite', bush(pinion ? 2.7 : 5, pinion ? 1.82 : 2.54, 5.3))
}

export function drivePart(builder, part) {
  switch (part.kind) {
    case 'screw': socketScrew(builder, part); break
    case 'spindle': {
      const half = part.key === 'th' ? 10 : 13
      builder.add('bearing', turn([[0, -half], [1.33, -half], [1.44, -half + 0.3], [1.44, half - 0.35], [1.2, half], [0, half]]))
      builder.add('steel', helicalThread(1.4, half * 2 - 1.1, LEAD, 1.12, 0.45), 0, 0, 0, false)
      break
    }
    case 'motor':
      builder.add('black', bush(5, 3.6, 21, 0.45))
      builder.add('dark', cylinder(4.46, 22.6))
      for (const sign of [-1, 1]) {
        builder.add('steel', bush(5.09, 3.86, 1.5), 0, sign * 10.6)
        builder.add('blue', bush(5.06, 4.62, 1.36), 0, sign * 8.86)
      }
      for (let index = 0; index < 6; index++) builder.add('copper', cylinder(0.51, 1.94, 10), 2.95 * Math.cos(index * TAU / 6), -11.9, 2.95 * Math.sin(index * TAU / 6))
      builder.add('bearing', cylinder(1.5, 2.8), 0, 11.8)
      break
    case 'reducer':
      builder.add('steel', turn([[1.54, -3], [4.7, -3], [5, -2.65], [5, -1.45], [4.35, -1.28], [4.35, 1.48], [3.2, 1.72], [3.2, 2.85], [2.95, 3], [1.54, 3], [1.54, -3]]))
      builder.add('gold', bush(4.47, 4, 0.88))
      break
    case 'nut': {
      const nut = round(0, 0, 9.4, 8.25, 2)
      bore(nut, 0, 0, 2.04)
      builder.add('gold', mill(nut, 5.5).rotateX(HALF))
      builder.add('copper', bush(3.44, 1.85, 6.7))
      for (const side of [-1, 1]) builder.add('gold', bush(2.3, 1.04, 1).rotateZ(HALF), side * 4.7)
      break
    }
    case 'clamp': {
      const clamp = round(0, 0, 13.68, 13.85, 3.1)
      bore(clamp, 0, 0, 5.36)
      builder.add('alloy', mill(clamp, 5.45).rotateX(HALF))
      builder.add('blue', bush(2.54, 1.03, 0.55).rotateX(HALF), 0, 0, -7.04)
      break
    }
    case 'cmcBase':
      for (const side of [-1, 1]) {
        const mount = round(-4.4, 0, 25.8, 17.2, 7.4)
        bore(mount, 0, 0, 5.18)
        bore(mount, -11.8, 0, 2.35)
        builder.add('dark', mill(mount, 2.4, 0.35).rotateX(HALF), 0, side * 6.1)
        builder.add('blue', bush(6.9, 5.01, 0.83), 0, side * 7.7)
      }
      builder.add('graphite', bush(6.25, 2.6, 4.8))
      break
    case 'cmcShaft': builder.add('steel', cylinder(2.46, 18.8)); break
    case 'pinion': case 'sector': gear(builder, part.kind === 'pinion'); break
    default: throw new Error(part.kind)
  }
}
