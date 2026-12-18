import { Shape, Vector2 } from 'three'
import { HALF, TAU, round, polygon, bore, mill, bush, cylinder, ball, torus } from './features.js'
import { FINGERS, mechanism, polar } from '../spec/dimensions.js'

const transverse = geometry => geometry.rotateZ(-HALF)
const flank = (shape, width, bevel = 0.15) => mill(shape, width, bevel).rotateY(HALF)

function knuckle(builder, part) {
  const { length, radius, station } = part
  const terminal = station === 2
  const body = new Shape()
  body.moveTo(-radius, 0)
  body.absarc(0, 0, radius, Math.PI, TAU)
  body.quadraticCurveTo(radius, 5.6, radius - 1.1, 8)
  body.lineTo(radius - 1.55, length - 6)
  if (terminal) {
    body.quadraticCurveTo(4.5, length + 4.6, -0.5, length + 4.6)
    body.quadraticCurveTo(-4.5, length + 4.6, -4.5, length - 4)
  } else {
    body.lineTo(5.15, length - 1)
    body.absarc(0, length - 1, 5.15, 0, Math.PI)
    bore(body, 0, length, 2.15)
  }
  body.lineTo(-radius + 1, 7.2)
  body.closePath()
  bore(body, 0, 0, 4.22)
  body.holes.push(round(0, length / 2 + 0.45, 4.6, length - 13, 2.2, true))
  const width = station === 0 ? 13.8 : station === 1 ? 12.9 : 12.3
  for (const side of [-1, 1]) {
    builder.add('alloy', flank(body, 1.55), side * (width / 2 - 0.78))
    if (!terminal) builder.add('graphite', transverse(bush(3.4, 1.56, 1.5)), side * 4.6, length)
    builder.add('steel', transverse(bush(4.97, 4.22, 0.48)), side * width / 2, 0)
  }
  const shellLength = terminal ? length - 1 : length - 11.5
  const centerY = 5.95 + shellLength * 0.5
  const cap = round(0, centerY, width - 1.1, shellLength, terminal ? 4.8 : 2.8)
  if (!terminal) {
    cap.holes.push(round(0, centerY + 0.95, 4.1, shellLength - 5.5, 1.95, true))
    builder.add('black', mill(round(0, centerY + 0.9, 5, shellLength - 4.4, 2), 0.62), 0, 0, -radius + 2.02)
    builder.add('blue', mill(round(0, centerY + 1.4, 2.1, shellLength - 8, 1), 0.42, 0.12), 0, 0, -radius + 1.6)
  }
  builder.add('silver', mill(cap, 1.75, 0.37), 0, 0, -radius + 0.85)
  if (terminal) {
    builder.add('dark', mill(round(0, centerY + 1, 8.65, shellLength - 3.4, 3.6), 0.72), 0, 0, -radius - 0.16)
    for (let index = -1; index <= 1; index++) builder.add('graphite', mill(round(0, centerY + 1 + index * 2.2, 5.2 - Math.abs(index), 0.65, 0.32), 0.43, 0.1), 0, 0, -radius - 0.56, false)
    builder.add('alloy', mill(round(0, centerY - 0.4, 11.1, shellLength - 0.5, 4), 1.3), 0, 0, 3.5)
    builder.add('silver', cylinder(5.55, 9.75, 36).rotateZ(HALF).scale(1, 1.1, 0.82), 0, length - 1.6, -0.3)
  } else {
    const backing = round(0, centerY, width - 2, shellLength - 0.3, 2)
    builder.add('graphite', mill(backing, 1.5), 0, 0, radius - 1.9)
    const cushion = round(0, centerY, width - 2.25, shellLength - 1.7, 2.1)
    builder.add('rubber', mill(cushion, 2.15, 0.57), 0, 0, radius - 0.32)
    const count = Math.floor((shellLength - 3) / 2.25)
    for (let index = 0; index < count; index++) {
      const height = centerY + (index - (count - 1) / 2) * 2.25
      builder.add('grip', mill(round(0, height, width - 4.1, 0.55, 0.25), 0.36, 0.13, 3), 0, 0, radius + 0.8, false)
    }
  }
  const design = mechanism(FINGERS.find(finger => finger.key === part.key))
  const rocker = [polar(design.crankRadius, design.crank), polar(design.primary.rockerRadius, design.primary.rocker), polar(design.secondary.rockerRadius, design.secondary.rocker)][station]
  const ear = round(0, 0, 5.4, Math.hypot(rocker.y, rocker.z) + 5.4, 2.65)
  const half = Math.hypot(rocker.y, rocker.z) / 2
  bore(ear, 0, -half, 1.58)
  bore(ear, 0, half, 1.04)
  const earGeo = flank(ear, 1.7).translate(0, half, 0).rotateX(Math.atan2(rocker.z, rocker.y))
  if (station !== 0 || part.key !== 'th') builder.add('graphite', earGeo, station === 1 ? 1.97 : -1.97)
  if (station === 0) {
    const anchor = polar(design.secondary.anchorRadius, design.secondary.anchor)
    builder.add('dark', transverse(bush(2.18, 1.05, 2.1)), -2, length + anchor.y, anchor.z)
  }
}

function clevis(builder, part) {
  const { span, grade } = part
  const profile = round(0, span / 2, 4.2, span + 4.2, 2.1)
  bore(profile, 0, 0, 1.12)
  bore(profile, 0, span, 1.12)
  profile.holes.push(round(0, span / 2, 1.44, span - 7.5, 0.72, true))
  for (const side of [-1, 1]) builder.add(grade, flank(profile, 0.59, 0.09), side * 0.78)
  for (const end of [0, span]) builder.add('gold', transverse(bush(1.52, 1.02, 2.32)), 0, end)
  for (const offset of [4.1, span - 4.1]) builder.add(grade, transverse(bush(1.6, 0.54, 1.1)), 0, offset)
}

function bearing(builder, part) {
  const axial = part.kind === 'cmcBearing'
  const align = geometry => axial ? geometry : transverse(geometry)
  const inner = axial ? 2.53 : 1.54
  const scale = axial ? 1.17 : 1
  builder.add('bearing', align(bush(4.1 * scale, 3.44 * scale, 2.5, 0.12)))
  builder.add('steel', align(bush(2.32 * scale, inner, 2.64, 0.1)))
  builder.add('black', align(bush(3.54 * scale, 2.24 * scale, 0.5)))
  const side = part.side || 1
  builder.add('steel', align(bush(4.58 * scale, 3.65 * scale, 0.48).translate(0, side * 1.17, 0)))
  for (let index = 0; index < 10; index++) {
    const angle = TAU * index / 10
    builder.add('steel', align(ball(0.53 * scale, 9).translate(2.89 * scale * Math.cos(angle), 0, 2.89 * scale * Math.sin(angle))), 0, 0, 0, false)
  }
  builder.add('gold', align(bush(3.44 * scale, 2.37 * scale, 0.25).translate(0, side * 0.96, 0)))
  builder.add('black', align(bush(3.24 * scale, 2.63 * scale, 0.26).translate(0, side * 0.99, 0)))
}

export function digitPart(builder, part) {
  const { kind, length } = part
  switch (kind) {
    case 'saddle': {
      const cheek = round(0, -3.8, 13.8, 20.4, 6.6)
      bore(cheek, 0, 0, 4.18)
      bore(cheek, 0, -9, 2.24)
      for (const side of [-1, 1]) {
        builder.add('dark', flank(cheek, 2.3), side * 5.15)
        builder.add('blue', transverse(bush(3.25, 1.26, 1.5)), side * 6.78, -9)
      }
      const seat = round(0, -10.6, 15, 8, 1.8)
      bore(seat, 0, -10.6, 2.24)
      builder.add('graphite', mill(seat, 2), 0, 0, -6.65)
      builder.add('steel', bush(2.85, 1.2, 1).rotateX(HALF), 0, -10.6, -7.8)
      const anchor = polar(7.25, -72 * Math.PI / 180)
      builder.add('dark', transverse(bush(2.36, 1.02, 2.3)), 2.05, anchor.y, anchor.z)
      if (part.key === 'th') {
        const fixed = round(0, 4.75, 5.2, 14.7, 2.56)
        bore(fixed, 0, 0, 1.62)
        bore(fixed, 0, 9.5, 1.07)
        builder.add('graphite', flank(fixed, 1.7).rotateX(-46 * Math.PI / 180), -1.97)
      }
      break
    }
    case 'tip': case 'bone': knuckle(builder, part); break
    case 'link': clevis(builder, part); break
    case 'cmcBearing': case 'bearing': bearing(builder, part); break
    case 'axle':
      builder.add('steel', transverse(cylinder(1.48, 16.65)))
      builder.add('steel', transverse(bush(2.35, 0.85, 0.64)), 7.95)
      builder.add('ink', transverse(cylinder(0.85, 0.12, 6)), 8.34)
      break
    case 'linkPin':
      builder.add('steel', transverse(cylinder(0.98, 5.3)))
      builder.add('bearing', transverse(bush(1.56, 0.51, 0.52)), Math.sign(part.lateral) * 2.57)
      break
    case 'clip': {
      const clip = new Shape()
      clip.absarc(0, 0, 3.05, 0.55, TAU - 0.55)
      clip.absarc(0, 0, 1.83, TAU - 0.86, 0.86, true)
      clip.closePath()
      builder.add('black', flank(clip, 0.46, 0.075))
      for (const angle of [-1.04, Math.PI, 1.04]) builder.add('black', transverse(cylinder(0.53, 0.45)), 0, 1.8 * Math.sin(angle), -1.8 * Math.cos(angle))
      break
    }
    case 'pulley':
      builder.add('idler', transverse(bush(3.2, 1.54, 1.96)))
      for (const side of [-1, 1]) builder.add('gold', transverse(bush(3.93, 1.7, 0.36)), side * 0.93)
      break
    case 'pad': {
      const height = length - 0.1, center = length / 2 + 2.9
      builder.add('rubber', mill(round(0, center, 9.65, height - 1.4, 4.6), 3.65, 1.28), 0, 0, 6.6)
      for (let index = 0; index < 12; index++) {
        const ratio = index / 11, width = 9.8 - 3.1 * Math.pow(2 * ratio - 1, 4)
        builder.add('grip', mill(round(0, 5.6 + ratio * (length - 5), width, 0.47, 0.22), 0.4, 0.13, 3), 0, 0, 8.46, false)
      }
      break
    }
    case 'sensor': {
      const center = length / 2 + 2.8
      builder.add('flex', mill(round(0, center, 11.5, length - 0.3, 4), 0.56, 0.13), 0, 0, 4.52)
      for (let row = -2; row <= 2; row++) for (let column = -1; column <= 1; column++) {
        builder.add('copper', cylinder(0.84, 0.19, 12).rotateX(HALF), column * 2.85, center + row * 2.28, 4.9, false)
      }
      break
    }
    default: throw new Error(`No finger feature: ${kind}`)
  }
}
