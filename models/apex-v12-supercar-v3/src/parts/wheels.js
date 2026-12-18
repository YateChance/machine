import * as THREE from 'three'
import { axleOf, corners, kingpin, sideOf, smooth, tireHalf, tireRadius, trackHalf } from '../kin.js'
import { beam, drilled, extrude, halfPi, outline, pipe, plate, revolved, ring, tau } from '../geometry.js'

function tireBlank(half, radius) {
  const outer = [[254.5, -half + 13], [263, -half + 6], [278, -half + 1], [294, -half],
    [radius - 28, -half + 3], [radius - 15, -half + 7], [radius - 6, -half + 15], [radius - 1, -half + 27]]
  const grooves = []
  for (const center of [-.52, -.19, .19, .52]) {
    const width = half * center
    grooves.push([radius, width - 5], [radius - 6, width - 3], [radius - 6, width + 3], [radius, width + 5])
  }
  return revolved([...outer, ...grooves, ...outer.toReversed().map(([height, across]) => [height, -across]), outer[0]], 'x', 88)
}

function discBlank() {
  const profile = new THREE.Shape()
  profile.absarc(0, 0, 197, 0, tau, false)
  const holes = [[0, 0, 110.45]]
  for (let segment = 0; segment < 26; segment++) for (let row = 0; row < 3; row++) {
    const angle = tau * (segment + row * .24) / 26
    holes.push([(130 + row * 26) * Math.cos(angle), (130 + row * 26) * Math.sin(angle), 3.6])
  }
  const opening = new THREE.Path()
  opening.absarc(0, 0, 110.45, 0, tau, true)
  profile.holes.push(opening)
  drilled(profile, holes.slice(1))
  const denseCircle = (path, radius) => {
    path.curves.length = 0
    path.moveTo(radius, 0)
    for (let index = 1; index <= 72; index++) path.lineTo(radius * Math.cos(index * tau / 72), radius * Math.sin(index * tau / 72))
  }
  denseCircle(profile, 197)
  denseCircle(opening, 110.45)
  return extrude(profile, 8, 0, 'x', 4)
}

function sidewall(tire, side, half) {
  const glyphs = {
    A: ['0602204266', '1444'], P: ['06003041423003'], E: ['40000646', '0333'], X: ['0046', '0640'],
    V: ['002640'], 1: ['112026', '0636'], 2: ['0110304142230646'], G: ['4010010516464323'], T: ['0040', '2026']
  }
  const words = 'APEX V12 GT'
  for (const start of [0, Math.PI]) for (const [index, glyph] of [...words].entries()) {
    const point = (column, row) => {
      const angle = start + side * ((index - 5) * 23 + (column - 2) * 3.5) / 295
      const radius = 305 - row * 3.4
      return [side * (half - .65), radius * Math.cos(angle), -radius * Math.sin(angle)]
    }
    for (const stroke of glyphs[glyph] ?? []) for (let offset = 2; offset < stroke.length; offset += 2) {
      const first = point(stroke[offset - 2], stroke[offset - 1]), last = point(stroke[offset], stroke[offset + 1])
      tire.solid(beam(first, last, 1.85, 6), [0, 0, 0], [0, 0, 0], 'dark')
    }
  }
}

function sector(inner, outer, span, thickness) {
  const path = []
  for (let index = 0; index <= 20; index++) {
    const angle = (index / 10 - 1) * span
    path.push([outer * Math.cos(angle), outer * Math.sin(angle)])
    path.unshift([inner * Math.cos(angle), inner * Math.sin(angle)])
  }
  return extrude(outline(path, 3), thickness, .75, 'x', 2)
}

export function wheelPose(corner, rolling) {
  const side = sideOf(corner), offset = trackHalf(corner) - kingpin
  return (frame, state) => {
    const wheel = state.wheelStates[corner]
    frame.position.set(side * (state.suspension.lower[0] + offset * Math.cos(wheel.yaw)), wheel.height, axleOf(corner) - side * offset * Math.sin(wheel.yaw))
    frame.rotation.set(rolling ? wheel.roll : 0, wheel.yaw, 0, 'YXZ')
  }
}

export function wheels({ part, insert }) {
  const rotor = discBlank()
  const branches = [[39, -19], [85, -20], [144, -33], [219, -74], [226, -66], [168, -22], [128, 0],
    [168, 22], [226, 66], [219, 74], [144, 33], [85, 20], [39, 19]]
  const spoke = extrude(outline(branches, 7), 16, 2.4, 'x')
  for (const corner of corners) {
    const side = sideOf(corner), half = tireHalf(corner), radius = tireRadius(corner), front = corner[0] === 'F'
    const axle = [side, 0, 0], direction = front ? 1 : -1
    const make = (key, name, english, material, path, blockers = [], rolling = true, meta = {}) => {
      const drives = rolling ? ['crank', 'flywheel', 'clutch', 'inputShaft', 'outputShaft', 'differential', ...(front ? [] : [`axle_${corner}`])] : []
      if (rolling && key !== 'hub') drives.push(`hub_${corner}`)
      return part(4, `${key}_${corner}`, `${corner} · ${name}`, english, material, path, { corner, axis: axle, mate: rolling ? 'Revolute' : 'Fastened',
        pose: wheelPose(corner, rolling), drives, blockedBy: blockers.map(id => `${id}_${corner}`), rolling, ...meta })
    }
    const axial = (distance, start, end) => [[[side * distance, 0, 0], start, end]]
    const at = (distance, height = 0, depth = 0) => [side * distance, height, depth]
    const tire = make('tire', '半热熔轮胎', 'Semi slick tire', 'rubber', axial(1460, .1, .41), ['lock'])
    tire.solid(tireBlank(half, radius))
    sidewall(tire, side, half)
    for (const ridge of [270, 278, radius - 31]) {
      tire.solid(ring(ridge + 1.25, ridge - 1.25, 2.4, 'x', 80, .32), at(half - (ridge === 270 ? 3 : 1)))
    }
    for (let slot = 0; slot < 64; slot++) {
      const angle = slot * tau / 64
      const tread = [[radius - 16, half - 6], [radius - 5, half - 14], [radius - 1, half - 26], [radius - 1, half - 47]]
      tire.solid(pipe(tread.map(([distance, width], index) => [side * width, distance * Math.sin(angle + .023 * index), -distance * Math.cos(angle + .023 * index)]), 1.45, 6, 5), [0, 0, 0], [0, 0, 0], 'dark')
    }
    const rim = make('barrel', '锻造轮辋桶', 'Spun rim barrel', 'silver', axial(1130, .13, .42), ['tire'])
    rim.solid(revolved([[237, -half + 15], [240, -half + 10], [253.8, -half + 10], [253.8, half - 7],
      [252, half - 3], [247, half - 3], [243, half - 8], [237, half - 10], [237, -half + 15]], 'x', 80), [0, 0, 0], [0, 0, 0], 'dark')
    rim.solid(ring(252, 236.9, 10, 'x', 80, 2), at(half - 8))
    const stem = make('valveStem', '金属气门嘴', 'Inflation valve stem', 'steel', axial(1540, .1, .39), ['lock'])
    stem.solid(ring(4, 1.25, 21, 'x', 16), at(half + 8.2, 0, -247))
    stem.solid(ring(5, 2, 7, 'x', 8), at(half + 19, 0, -247), [0, 0, 0], 'gold')
    const spider = make('spider', '分叉 Y 型轮心', 'Y-spoke forged wheel face', 'silver', axial(810, .15, .43), ['barrel'])
    spider.solid(ring(62, 30.4, 21, 'x', 60, 2), at(half - 18))
    for (let index = 0; index < 7; index++) {
      const angle = (index + .5) * tau / 7
      spider.solid(spoke, at(half - 18), [angle, 0, 0])
      spider.solid(ring(5.5, 0, 2, 'x', 10), at(half - 7.5, 49 * Math.sin(angle), -49 * Math.cos(angle)), [angle, 0, 0], 'dark')
    }
    const lock = make('lock', '中央锁止螺母', 'Centre lock nut', 'gold', axial(1580, 0, .31), [], true, { fastener: true, mate: 'Screw' })
    lock.solid(ring(40, 30.45, 6, 'x', 48), at(half - 4))
    lock.solid(ring(36, 30.45, 11, 'x', 12), at(half + 4))
    lock.solid(ring(29, 0, 3, 'x', 36), at(half + 9), [0, 0, 0], 'carbon')
    lock.solid(ring(17, 13, 2, 'x', 8), at(half + 11))
    const rotorPart = make('disc', '打孔碳陶制动盘', 'Drilled carbon ceramic outer rotor', 'ceramic', axial(680, .62, .91), ['caliper', 'padIn', 'padOut'])
    rotorPart.solid(rotor, at(44))
    const vent = make('vane', '径向通风叶片环', 'Radial ventilation core', 'ceramic', axial(645, .62, .91), ['disc'])
    const inner = make('innerDisc', '内侧碳陶摩擦环', 'Inner ceramic friction ring', 'ceramic', axial(610, .62, .91), ['vane'])
    inner.solid(rotor, at(26))
    const vane = extrude(outline([[112, -2], [138, -2], [192, 10], [192, 15], [138, 3], [112, 3]], 2), 8.8, .3, 'x')
    for (let index = 0; index < 42; index++) vent.solid(vane, at(35), [index * tau / 42, 0, 0])
    const bell = make('bell', '浮动制动合头', 'Rotor bell', 'dark', axial(570, .64, .94), ['disc'])
    const flange = outline(Array.from({ length: 80 }, (_, step) => [109.5 * Math.cos(step * tau / 80), 109.5 * Math.sin(step * tau / 80)]))
    const windows = Array.from({ length: 10 }, (_, index) => [88 * Math.cos(index * tau / 10), 88 * Math.sin(index * tau / 10), 10])
    bell.solid(extrude(drilled(flange, [[0, 0, 47.45], ...windows]), 20, 0, 'x', 18), at(35))
    bell.solid(ring(79, 47.45, 19, 'x', 48), at(53))
    for (let index = 0; index < 10; index++) {
      const angle = (index + .5) * tau / 10
      bell.solid(ring(7, 1.8, 6, 'x', 12), at(47, 102 * Math.sin(angle), -102 * Math.cos(angle)), [angle, 0, 0], 'silver')
    }
    const hub = make('hub', '锻钢轴头', 'Centrelock spindle', 'steel', axial(435, .71, 1), ['bell'])
    hub.solid(ring(30, 17.4, half + 88, 'x', 52), at((half - 76) / 2))
    hub.solid(ring(47, 29, half - 34, 'x', 40), at((half - 24) / 2))
    const bearing = make('bearing', '双列轴承', 'Duplex wheel bearing', 'silver', axial(334, .78, 1), ['hub'], false, { fastener: true })
    bearing.solid(ring(47.5, 30.4, 52, 'x', 44), at(-21.4))
    insert(spider.id, hub.id, axle, half + 88, 30.4, 30)
    insert(bearing.id, hub.id, axle, 87, 30.4, 30)
    insert(lock.id, hub.id, axle, 13, 30.45, 30)
    const radial = distance => amount => [side * 395 * smooth(amount, .79, 1), 0, -direction * distance * smooth(amount, .38, .62)]
    const caliper = make('caliper', '六活塞固定卡钳', 'Six piston monobloc caliper', 'gold', radial(341), ['spider', 'bridge'], false)
    const normal = [front ? 0 : Math.PI, 0, 0]
    for (const distance of [-13, 79]) caliper.solid(sector(139, 221, .57, 26), at(distance), normal)
    for (const offset of [-.42, 0, .42]) caliper.solid(sector(203, 221, .095, 68), at(33), [normal[0] + offset, 0, 0])
    for (const end of [-1, 1]) {
      const retainer = make(`padPin${end}`, '刹车片防震定位销', 'Anti-rattle pad pin', 'steel', radial(385), ['spider'], false, { fastener: true })
      retainer.solid(ring(4.2, 0, 64.8, 'x', 16), at(33, end * 45, -direction * 204))
      for (const shoulder of [5, 61]) retainer.solid(ring(6, 3.8, 6, 'x', 16), at(shoulder, end * 45, -direction * 204), normal, 'silver')
      caliper.blockedBy.push(retainer.id)
    }
    for (let index = -1; index <= 1; index++) {
      const angle = index * .36
      caliper.solid(ring(23, 0, 8, 'x', 24, 2), at(94, 177 * Math.sin(angle), -direction * 177 * Math.cos(angle)))
      caliper.solid(ring(6, 2, 3, 'x', 8), at(99, 177 * Math.sin(angle), -direction * 177 * Math.cos(angle)), [0, 0, 0], 'dark')
      for (const bank of [-1, 1]) {
        const piston = make(`brakePiston${bank}_${index}`, '钛合金制动活塞', 'Titanium brake piston', 'silver', amount => {
          const path = radial(279)(amount)
          path[0] += side * bank * 29 * smooth(amount, .72, .83)
          path[1] += index * 33 * smooth(amount, .79, .92)
          return path
        }, ['caliper'], false, { mate: 'Prismatic' })
        const pressurePoint = at(bank < 0 ? 6.1 : 60.1, 173 * Math.sin(angle), -direction * 173 * Math.cos(angle))
        piston.solid(ring(18, 12, 10, 'x', 28), pressurePoint)
        piston.solid(ring(13, 0, 5, 'x', 24), pressurePoint, normal, 'steel')
      }
    }
    const banjo = make('banjo', '制动油管空心螺栓', 'Banjo union bolt', 'steel', radial(427), ['spider'], false, { fastener: true })
    banjo.solid(ring(8, 3, 17, 'x', 12), at(-35, 86, -direction * 171))
    const hose = make('brakeLine', '编织制动钢喉', 'Braided brake hose', 'steel', radial(491), ['spider'], false)
    hose.solid(pipe([at(-44, 86, -direction * 171), at(-63, 86, -direction * 171), at(-70, 113, -direction * 136), at(-75, 143, -direction * 99)], 4.2, 25, 9))
    const flexible = make('brakeFlex', '编织制动软管', 'Flexible brake feed', 'dark', amount => {
      const position = radial(491)(amount)
      if (front) position[2] = -491 * smooth(amount, .83, .99)
      position[1] -= 48 * smooth(amount, front ? .45 : .34, front ? .63 : .52)
      return position
    }, ['brakeLine'], false, {
      mate: 'Spherical', pose(frame, state) {
        const { inboard, delta, freeSpan } = state.wheelStates[corner].brakeFlex
        const tangent = new THREE.Vector3(...delta).normalize()
        frame.position.set(...inboard).addScaledVector(tangent, 5.9)
        frame.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tangent)
        frame.scale.x = freeSpan / 200
      }
    })
    flexible.solid(pipe([[0, 0, 0], [20, 0, 0], [87, 0, 18], [159, 0, 4], [200, 0, 0]], 3.6, 38, 9))
    for (const [key, distance] of [['padIn', 16.5], ['padOut', 51.5]]) {
      const pad = make(key, '陶瓷刹车片', 'Ceramic brake pad', 'rubber', radial(232), ['spider'], false)
      pad.solid(sector(143, 192, .44, key === 'padIn' ? 8.5 : 5.5), at(distance), normal)
    }
    const bridge = make('bridge', '卡钳刚性桥架', 'Caliper mounting bridge', 'steel', radial(550), ['spider'], false)
    bridge.solid(plate(20, 65, 138, 8, [], 2), at(-37, 0, -direction * 116))
    for (const height of [-21, 21]) bridge.solid(ring(8, 3, 6, 'x', 6), at(-49, height, -direction * 152), normal, 'gold')
  }
}
