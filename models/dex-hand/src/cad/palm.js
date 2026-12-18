import { Shape } from 'three'
import { HALF, TAU, round, polygon, bore, mill, turn, bush, cylinder, torus } from './features.js'
import { COVER_HOLES, FLANGE_HOLES, PCB_HOLES } from '../spec/dimensions.js'

export function wristPart(builder, part) {
  switch (part.kind) {
    case 'flange': {
      for (const [level, thickness, hole] of [[1.05, 4.9, 1.91], [-2.45, 2.1, 3.35]]) {
        const face = new Shape()
        face.absarc(0, 0, 25.6, 0, TAU)
        bore(face, 0, 0, 10.4)
        for (const [horizontal, depth] of FLANGE_HOLES) bore(face, horizontal, depth, hole)
        builder.add('alloy', mill(face, thickness, 0.27, 32).rotateX(HALF), 0, level)
      }
      builder.add('graphite', bush(25.95, 24.8, 1.28, 0.18, 80), 0, -0.9)
      builder.add('steel', bush(16.5, 10, 1.3, 0.2, 72), 0, -3.75)
      for (let index = 0; index < 32; index++) {
        const angle = index * TAU / 32
        builder.add('graphite', cylinder(0.19, index % 4 ? 1.25 : 2.26, 6), 25.81 * Math.cos(angle), 1.52, 25.81 * Math.sin(angle), false)
      }
      break
    }
    case 'race':
      builder.add('bearing', bush(23.62, 10.3, 4.9, 0.45, 72))
      builder.add('blue', bush(23.78, 22.4, 2.56, 0.18, 72))
      builder.add('gold', bush(23.86, 22.4, 0.58, 0.07, 72), 0, 1.92)
      break
    case 'seal': builder.add('rubber', torus(21.35, 0.72, 72).rotateX(HALF)); break
    case 'yoke': {
      const shoulder = polygon([[-29, 8], [-29, -8], [-18, -15], [18, -15], [29, -8], [29, 8], [18, 15], [-18, 15]])
      bore(shoulder, 0, 0, 8.2)
      for (const side of [-1, 1]) {
        bore(shoulder, side * 13, 0, 1.88)
        bore(shoulder, side * 22, 0, 3.18)
        for (const sign of [-1, 1]) {
          const lug = round(side * 22, 7.7, 11.3, 14.5, 4.2)
          bore(lug, side * 22, 9.4, 2.38)
          builder.add('alloy', mill(lug, 3.1, 0.32), 0, 0, sign * 10.84)
        }
      }
      builder.add('dark', mill(shoulder, 5.7, 0.58).rotateX(HALF), 0, 2.85)
      break
    }
    case 'connector':
      builder.add('steel', turn([[5.18, -7], [6, -7], [6.16, -6.8], [6.16, 2], [6.65, 2.2], [6.65, 5], [5.18, 5], [5.18, -7]]))
      builder.add('ink', cylinder(5.2, 5.3), 0, 1.5)
      for (let index = 0; index < 12; index++) {
        const radius = index < 8 ? 3.81 : 1.61, angle = index * TAU / (index < 8 ? 8 : 4)
        builder.add('copper', cylinder(0.53, 6, 12), radius * Math.cos(angle), -3.6, radius * Math.sin(angle))
      }
      break
    case 'collar':
      builder.add('bearing', bush(8.13, 6.31, 4.1, 0.32))
      for (let index = 0; index < 36; index++) {
        const angle = index * TAU / 36
        builder.add('steel', cylinder(0.32, 3.48, 6), 8.12 * Math.cos(angle), 0, 8.12 * Math.sin(angle), false)
      }
      break
    case 'dowel': builder.add('steel', cylinder(1.46, 10)); break
  }
}

function outline(inset = 0) {
  const shape = new Shape()
  shape.moveTo(-23, 19 + inset)
  shape.lineTo(23, 19 + inset)
  shape.quadraticCurveTo(29, 19 + inset, 31 - inset, 26)
  shape.lineTo(40 - inset, 51)
  shape.lineTo(40 - inset, 75)
  shape.quadraticCurveTo(40 - inset, 83 - inset, 33, 84 - inset)
  shape.lineTo(10, 87 - inset)
  shape.lineTo(-15, 85 - inset)
  shape.lineTo(-33, 80 - inset)
  shape.quadraticCurveTo(-40 + inset, 79 - inset, -40 + inset, 72)
  shape.lineTo(-40 + inset, 50)
  shape.lineTo(-31 + inset, 26)
  shape.quadraticCurveTo(-29, 19 + inset, -23, 19 + inset)
  shape.closePath()
  return shape
}

function chassis(builder) {
  const frame = outline(-1)
  frame.holes.push(polygon([[-23, 25], [23, 25], [36, 53], [36, 70], [29, 71], [28, 79], [-27, 77], [-27, 70], [-36, 67], [-36, 53]], true))
  for (const [horizontal, height] of COVER_HOLES) bore(frame, horizontal, height, 1.8)
  builder.add('alloy', mill(frame, 21.3, 0.54))
  const rails = polygon([[-35.4, 74], [-35.4, 49], [-23, 24], [23, 24], [35.4, 49], [35.4, 76], [25, 80], [-24, 79]])
  for (const horizontal of [-26.5, -9, 9, 26.5]) {
    const outer = Math.abs(horizontal) > 20
    rails.holes.push(round(horizontal, outer ? 59 : 52, 12.7, outer ? 27 : 43, 5.8, true))
  }
  for (const side of [-1, 1]) rails.holes.push(polygon([[side * 16.8, 29], [side * 22.2, 29], [side * 27.6, 41], [side * 16.8, 39]], true))
  builder.add('graphite', mill(rails, 2.7), 0, 0, 8.05)
  for (const side of [-1, 1]) {
    const bumper = round(0, 60.2, 17.7, 25.5, 5.3)
    for (const height of [53.6, 66.8]) bore(bumper, 0, height, 2.1)
    builder.add('dark', mill(bumper, 1.62, 0.32).rotateY(HALF), side * 41.1)
    for (const height of [53.6, 66.8]) builder.add('steel', bush(2.78, 1.31, 1).rotateZ(HALF), side * 42.08, height)
  }
}

function servicePanel(builder, dorsal) {
  const plate = outline(0.65)
  for (const [horizontal, height] of COVER_HOLES) {
    bore(plate, horizontal, height, 1.57)
    builder.add('bearing', bush(3.45, 2.08, 0.66).rotateX(HALF), horizontal, height, dorsal ? -1.57 : 1.57)
  }
  if (dorsal) {
    for (const side of [-1, 1]) {
      for (let index = 0; index < 5; index++) {
        plate.holes.push(round(side * 21, 48 + index * 4.35, 16.2, 2.68, 1.32, true))
      }
    }
    plate.holes.push(round(0, 56.2, 13.9, 30.8, 3.36, true))
  }
  builder.add(dorsal ? 'dark' : 'alloy', mill(plate, 2.8, 0.46, 8))
  if (!dorsal) return
  const rim = round(0, 56.2, 19.5, 36.5, 5.1)
  rim.holes.push(round(0, 56.2, 14.85, 31.6, 3.49, true))
  builder.add('graphite', mill(rim, 1.18, 0.21), 0, 0, -1.9)
  for (const side of [-1, 1]) {
    const trim = polygon([[side * 11.9, 68.8], [side * 27, 68.8], [side * 26.2, 75.3], [side * 12, 78], [side * 7.1, 78], [side * 7.1, 75.8]])
    builder.add('blue', mill(trim, 1.36, 0.39), 0, 0, -1.99)
    builder.add('alloy', mill(polygon([[side * 31, 46], [side * 34, 51], [side * 34, 67], [side * 32, 67]]), 1.23, 0.29), 0, 0, -1.86)
    const rail = polygon([[side * 11, 45], [side * 28.7, 45], [side * 26, 38.2], [side * 21.2, 32], [side * 17.5, 32], [side * 21, 40.4], [side * 11, 40.4]])
    builder.add('graphite', mill(rail, 1.6, 0.36), 0, 0, -1.95)
  }
  builder.add('black', mill(round(0, 30, 32, 11, 2), 0.84), 0, 0, -1.68)
  for (let index = 0; index < 3; index++) builder.add('sky', mill(round(0, 0, 1.55, 4.8, 0.42), 0.32, 0.09).rotateZ(-0.38), 10.7 - index * 3.12, 30, -2.2)
  for (let index = 0; index < 4; index++) builder.add(index === 3 ? 'sky' : 'steel', cylinder(0.86, 0.6).rotateX(HALF), 0, 62.6 - index * 4.3, 1.32)
  builder.add('blue', mill(round(0, 56, 5.22, 22.8, 1.71), 1.18), 0, 0, 1.99)
}

function circuit(builder) {
  const panel = polygon([[-31, 74], [-34, 70], [-34, 50], [-26, 27], [26, 27], [34, 50], [34, 70], [31, 74]])
  for (const [horizontal, height] of PCB_HOLES) {
    bore(panel, horizontal, height, 1.34)
    builder.add('copper', bush(2.5, 1.2, 1.82).rotateX(HALF), horizontal, height)
  }
  builder.add('pcb', mill(panel, 1.6, 0.15))
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      const center = 38 + row * 12.25
      builder.add('ink', mill(round(0, 0, 9.4, 7.25, 0.68), 1.46), side * 17.5, center, -1.48)
      for (let index = 0; index < 8; index++) for (const end of [-1, 1]) {
        builder.add('steel', mill(round(0, 0, 0.54, 1.33, 0.12), 0.45, 0, 2), side * 17.5 + (index - 3.5) * 1.02, center + end * 4.06, -1.04, false)
      }
    }
    for (let index = 0; index < 11; index++) {
      builder.add('copper', cylinder(0.63, 1.43, 10).rotateX(HALF), side * 27.4, 43.5 + 2.15 * index, -1.51, false)
      builder.add('gold', mill(round(0, 0, 0.26, 6.1, 0.13), 0.12, 0, 2), side * (2.5 + index * 0.52), 67.2, -0.84, false)
    }
  }
  builder.add('black', mill(round(0, 51.5, 13.8, 13.8, 0.9), 1.83), 0, 0, -1.72)
  builder.add('graphite', mill(round(0, 51.5, 9.1, 9.1, 0.42), 0.31), 0, 0, -2.64)
  for (let index = 0; index < 12; index++) builder.add('gold', cylinder(0.62, 1.82, 8).rotateX(HALF), (index - 5.5) * 2.1, 31, -1.7)
}

export function palmPart(builder, part) {
  switch (part.kind) {
    case 'cover': case 'plate': servicePanel(builder, part.kind === 'cover'); break
    case 'pcb': circuit(builder); break
    case 'post': builder.add('gold', bush(2.06, 1, 5, 0.16, 6).rotateX(HALF)); break
    case 'chassis': chassis(builder); break
    case 'grip': {
      const pad = polygon([[-24, 46], [-17, 33], [6, 33], [16, 46], [25, 54], [26, 68], [18, 73], [-16, 73], [-26, 65]])
      builder.add('rubber', mill(pad, 3.6, 1.3), 0, 0, 1.6)
      for (let index = 0; index < 15; index++) {
        const width = Math.min(20 + index * 2.1, 38)
        builder.add('grip', mill(round(0, 0, width, 0.96, 0.45), 0.58, 0.21, 3), Math.min(0, index - 7), 36.8 + 2.36 * index, 3.51, false)
      }
      break
    }
    default: throw new Error(part.kind)
  }
}
