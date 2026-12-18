import * as THREE from 'three'
import { axleOf, controlLength, corners, kingpin, pushLength, rackHalf, sideOf, smooth, tieLength, tireRadius, trackHalf } from '../kin.js'
import { beam, drilled, ellipsoid, extrude, halfPi, outline, pipe, plate, ring, tau } from '../geometry.js'

const alongX = new THREE.Vector3(1, 0, 0)
function between(frame, start, end) {
  frame.position.set(...start)
  frame.quaternion.setFromUnitVectors(alongX, new THREE.Vector3(...end).sub(frame.position).normalize())
}

export function suspension({ part, insert }) {
  for (const corner of corners) {
    const front = corner[0] === 'F', side = sideOf(corner), height = tireRadius(corner), axle = axleOf(corner)
    const make = (id, name, english, material, moves, options = {}) =>
      part(front ? 2 : 3, `${id}_${corner}`, `${corner} · ${name}`, english, material, moves, { corner, ...options })
    const at = (across, rise, depth) => [side * across, rise + height, axle + depth]
    const pivotZ = end => !front && end > 0 ? 124 : end * 182
    const carrier = make('upright', front ? '前转向节' : '后轮羊角', 'Upright', 'silver', [[[side * 350, 0, 0], .14, .52]], {
      mate: front ? 'Revolute' : 'FourBarPin', blockedBy: [`bearing_${corner}`], pose(frame, state) {
        frame.position.set(side * state.suspension.lower[0], state.wheelStates[corner].height, axle)
        frame.rotation.y = state.wheelStates[corner].yaw
      }
    })
    const width = trackHalf(corner) - 48 - kingpin + 12
    const web = drilled(outline([[-46, -27], [-28, -71], [-17, -77], [17, -77], [28, -71], [46, -27], [48, 18], [22, 77], [-22, 77], [-48, 18]], 9), [[0, 0, 30.42]])
    for (const vertical of [-1, 1]) {
      web.holes.push(outline([[-23, vertical * 37], [23, vertical * 37], [13, vertical * 64], [-13, vertical * 64]], 7))
      for (const edge of [-1, 1]) web.holes.push(outline([[edge * 33, vertical * 4], [edge * 43, vertical * 4], [edge * 38, vertical * 25], [edge * 28, vertical * 25]], 3))
    }
    carrier.solid(extrude(web, width, 0, 'x', 22), [side * (width / 2 - 12), 0, 0])
    carrier.solid(ring(37, 30.42, 9, 'x', 48), [-side * 12, 0, 0], [0, 0, 0], 'steel')
    for (const direction of [-1, 1]) {
      for (const ear of [-1, 1]) carrier.solid(plate(15, 7, 43, 3), [side * (5 + ear * 13), direction * 80.5, 0], [0, 0, 0], 'steel')
      carrier.solid(plate(17, 7, 20, 3), [0, direction * 80.5, 0])
      carrier.solid(ring(10, 4.4, 12, 'x', 20), [side * (width - 19), direction * 22, (front ? -1 : 1) * 46])
    }
    if (front) {
      carrier.solid(beam([0, 0, -48], [-side * 34, 0, -118], 10))
      const tie = make('tie', '定长横拉杆', 'Steering tie rod', 'steel', [[[side * 222, 0, 0], .43, .61], [[0, 0, -320], .61, .88]], { mate: 'Spherical',
        pose(frame, state) {
          const wheel = state.wheelStates[corner]
          between(frame, [wheel.rackPoint[0], height, axle + wheel.rackPoint[1]], [wheel.tie[0], wheel.height, axle + wheel.tie[1]])
        } })
      tie.solid(ring(7, 0, tieLength - 21, 'x', 14), [tieLength / 2, 0, 0])
      for (const end of [0, tieLength]) tie.solid(ellipsoid(22, 22, 22), [end, 0, 0], [0, 0, 0], 'gold')
    }
    for (const vertical of [-1, 1]) {
      const key = vertical === 1 ? 'upper' : 'lower', rise = vertical * 98
      const pins = []
      const arm = make(key, vertical > 0 ? '上三角臂' : '下三角臂', `${key} wishbone`, 'dark',
        [[[0, vertical * 151, 0], .32, .64], [[side * 202, 0, 0], .66, .86]], {
          mate: 'Revolute', axis: [0, 0, 1], blockedBy: pins, pose(frame, state) {
            frame.position.set(...at(300, rise, 0)); frame.rotation.z = side * state.suspension.armAngle
          } })
      const outer = make(`${key}Ball`, '外端鱼眼球头', 'Outer spherical rod end', 'gold', amount => {
        const offset = arm.path(amount)
        offset[0] += side * 68 * smooth(amount, .86, 1)
        return offset
      }, { mate: 'Spherical', pose: arm.pose })
      outer.solid(ellipsoid(29, 27, 29), [side * controlLength, 0, 0])
      outer.solid(ring(13, 5, 12, 'y', 20), [side * controlLength, 0, 0], [0, 0, 0], 'steel')
      for (const end of [-1, 1]) {
        const depth = pivotZ(end)
        const eye = make(`${key}Eye${end}`, '内端鱼眼轴承', 'Inboard Heim joint', 'silver', amount => {
          const offset = arm.path(amount)
          offset[2] += end * 52 * smooth(amount, .87, 1)
          return offset
        }, { mate: 'Spherical', pose: arm.pose, blockedBy: [`${key}Pin${end}_${corner}`] })
        eye.solid(ring(17, 8.39, 30, 'z', 32), [0, 0, depth])
        eye.solid(ring(13, 8.39, 2, 'z', 26), [0, 0, depth - end * 15], [0, 0, 0], 'gold')
        const root = [side * 20.5, 0, depth - end * 7]
        const tip = [side * (controlLength - 14), 0, end * 6.4]
        arm.solid(beam(root, tip, 11.2, 12).scale(1, .73, 1))
        arm.solid(beam(root, tip, 3, 8).translate(0, 7, 0), [0, 0, 0], [0, 0, 0], 'silver')
        const exit = front && end < 0 ? -134 : front || end < 0 ? end * 218 : -92
        const pin = make(`${key}Pin${end}`, '控制臂枢轴销', 'Wishbone pivot pin', 'gold', [[[0, 0, exit], 0, .25], [[-side * 56, vertical * 160, 0], .33, .6]], { fastener: true, mate: 'Revolute' })
        pin.solid(ring(8, 0, 68, 'z', 24), at(300, rise, depth + end * 12))
        pin.solid(ring(12, 4, 6, 'z', 6), at(300, rise, depth + (exit < 0 && end > 0 ? -25 : end * 49)))
        pins.push(pin.id)
        insert(eye.id, pin.id, [0, 0, end], 37, 8.39, 8)
      }
    }
    for (const end of [-1, 1]) {
      const support = make(`hardpoint${end}`, '叉臂安装隔框', 'Wishbone bulkhead', 'silver', [[[0, 0, end * (!front && end > 0 ? 5 : 114)], .35, .57], [[side * 96, 0, 0], .65, .89]])
      const base = 140.6 - height, high = 132
      support.solid(plate(50, high - base, 25, 13, [-98, 98].map(rise => [0, rise - (base + high) / 2, 8.4])), at(300, (base + high) / 2, pivotZ(end) + end * 28.2))
    }
    const pickupDepth = front ? 72.5 : -72.5
    const rocker = make('rocker', '推杆摇臂', 'Suspension bellcrank', 'gold', [[[0, 0, 145], .1, .36], [[side * 104, 158, 0], .54, .9]], {
      mate: 'Revolute', axis: [0, 0, 1], blockedBy: [`rockerPin_${corner}`], pose(frame, state) {
        frame.position.set(...at(314, 214, pickupDepth)); frame.rotation.z = side * state.suspension.rockerAngle
      }
    })
    const lever = [[-13, -13], [52, -13], [52, 10], [10, 61], [-13, 61]].map(([across, rise]) => [side * across, rise])
    const rockerProfile = drilled(outline(lever, 8), [[0, 0, 8.42]])
    rockerProfile.holes.push(outline([[side * 9, 11], [side * 33, 6], [side * 5, 40]], 4))
    rocker.solid(extrude(rockerProfile, 17, 0, 'z', 18))
    for (const edge of [-1, 1]) rocker.solid(ring(12, 8.42, 2, 'z', 24), [0, 0, edge * 7.5], [0, 0, 0], 'steel')
    const rockerPin = make('rockerPin', '摇臂中心销', 'Rocker pivot', 'steel', [[[0, 0, front ? 278 : 344], 0, .21]], { fastener: true })
    rockerPin.solid(ring(8, 0, 53, 'z', 24), at(314, 214, pickupDepth - 14))
    rockerPin.solid(ring(12, 4, 5, 'z', 6), at(314, 214, pickupDepth + 15))
    insert(rocker.id, rockerPin.id, [0, 0, 1], 49, 8.42, 8)
    const tower = make('tower', '推杆塔架', 'Rocker pedestal', 'dark', [[[0, 0, front ? -18 : -46], .38, .57], [[side * 51, 0, 0], .65, .95]])
    const bottom = 140.6 - height
    tower.solid(plate(35, 239 - bottom, 22, 13, [[0, 214 - (bottom + 239) / 2, 8.4]]), at(314, (239 + bottom) / 2, pickupDepth - 20.2))
    const pushrod = make('pushrod', '钛合金推杆', 'Pushrod', 'silver', [[[side * 166, 0, 0], .65, .94]], { mate: 'Spherical', pose(frame, state) {
      const { pickup, rocker: point } = state.suspension
      between(frame, at(...pickup, pickupDepth), at(...point, pickupDepth))
    } })
    pushrod.solid(ring(7.5, 0, pushLength - 49, 'x', 18), [pushLength / 2, 0, 0])
    for (const [end, distance] of [23.8, pushLength - 18.1].entries()) {
      pushrod.solid(ring(7.5, 0, 11, 'x', 14), [distance, 0, 0], [0, 0, 0], 'gold')
      const collar = make(`pushAdjuster${end}`, '推杆调节螺套', 'Pushrod threaded adjuster', 'gold', amount => {
        const offset = pushrod.path(amount)
        const shift = (end ? -1 : 1) * 76 * smooth(amount, .91, 1)
        offset[0] += side * shift * 194 / pushLength
        offset[1] -= shift * 312 / pushLength
        return offset
      }, { pose: pushrod.pose })
      const location = end ? pushLength - 46 : 49
      collar.solid(ring(10.5, 8, 26, 'x', 24), [location, 0, 0])
      collar.solid(ring(12, 8, 7, 'x', 6), [location, 0, 0], [0, 0, 0], 'dark')
    }
    const damperPose = (frame, state) => {
      const end = state.suspension.springEnd
      frame.position.set(...at(60, 267, pickupDepth)); frame.rotation.z = (side > 0 ? 0 : Math.PI) + side * Math.atan2(end[1] - 267, end[0] - 60)
    }
    const damper = make('damper', '氮气减振筒', 'Damper body', 'dark', [[[0, 75, 0], .31, .55]], { pose: damperPose })
    damper.solid(ring(15, 7.44, 147, 'x', 28), [73.5, 0, 0])
    damper.solid(ring(29, 14.4, 9, 'x', 32), [21, 0, 0], [0, 0, 0], 'gold')
    for (let thread = 0; thread < 14; thread++) damper.solid(ring(16.2, 14, 1.4, 'x', 24, .2), [31 + thread * 3, 0, 0], [0, 0, 0], 'steel')
    const lateral = front ? 1 : -1
    const remote = (height, length) => [[[0, height, lateral * length], .12, .49]]
    const tank = make('reservoir', '外置氮气副筒', 'Piggyback gas reservoir', 'gold', remote(119, 95), { pose: damperPose })
    tank.solid(ring(17, 0, 105, 'x', 32), [79, 0, lateral * 54])
    for (const position of [34, 121]) tank.solid(ring(19, 16, 8, 'x', 24), [position, 0, lateral * 54], [0, 0, 0], 'steel')
    const adjust = make('damperDial', '阻尼调节旋钮', 'Compression adjuster', 'red', [[[side * 64, 0, 0], 0, .14], ...remote(119, 95)], { pose: damperPose })
    adjust.solid(ring(13, 0, 12, 'x', 16), [138.1, 0, lateral * 54])
    adjust.solid(ring(7, 2, 3, 'x', 6), [145, 0, lateral * 54], [0, 0, 0], 'gold')
    const clamp = make('reservoirClamp', '副筒跨接座', 'Reservoir bridge', 'silver', remote(65, 53), { pose: damperPose })
    clamp.solid(plate(21, 13, 5, 2), [24, 0, lateral * 32.2])
    const springSeat = make('springSeat', '螺纹弹簧托盘', 'Threaded spring seat', 'gold', [[[0, 75, 0], .31, .55], [[-side * 25, 0, 0], .58, .78]], { pose: damperPose })
    springSeat.solid(ring(26, 15.5, 9, 'x', 28), [11.4, 0, 0])
    const stop = make('damperStop', '回弹限位螺母', 'Rebound locknut', 'silver', [[[0, 75, 0], .31, .55], [[-side * 46, 0, 0], .58, .78]], { pose: damperPose })
    stop.solid(ring(21, 16, 5, 'x', 12), [3.4, 0, 0])
    const damperRod = make('damperRod', '减振器活塞杆', 'Damper piston rod', 'silver', [[[0, 75, 0], .31, .55], [[side * 353, 0, 0], .58, .78]], {
      mate: 'Prismatic', pose(frame, state) { damperPose(frame, state); frame.translateX(state.suspension.springLength - 254) } })
    damperRod.solid(ring(6.8, 0, 161, 'x', 20), [156, 0, 0])
    damperRod.solid(ring(23, 0, 7, 'x', 32), [224.5, 0, 0], [0, 0, 0], 'gold')
    damperRod.solid(ellipsoid(9.6, 9.6, 9.6), [235, 0, 0])
    const coil = make('coil', '螺旋压缩弹簧', 'Coil spring', 'gold', [[[0, 75, 0], .31, .55], [[side * 151, 0, 0], .79, .92], [[0, 94, 0], .92, 1]], {
      pose(frame, state) { damperPose(frame, state); frame.translateX(30); frame.scale.x = (state.suspension.springLength - 68) / 186 }
    })
    coil.solid(pipe(Array.from({ length: 129 }, (_, index) => [186 * index / 128, 23 * Math.cos(index * tau / 16), 23 * Math.sin(index * tau / 16)]), 4.25, 144, 8))
    const brace = make('damperMount', '减振器安装座', 'Damper clevis', 'silver', [[[0, 14, front ? -125 : 70], .62, .95]])
    brace.solid(plate(23, 44, 44, 7, [], 2), at(48, 267, pickupDepth))
    brace.solid(beam(at(47, 249, pickupDepth), at(47, front ? bottom + 1 : 165, pickupDepth), 11))
    if (!front) brace.solid(beam(at(47, 165, pickupDepth), at(294.8, 165, pickupDepth - 20), 11))
  }
  const rack = part(2, 'rack', '转向齿条', 'Steering rack', 'silver', [[[0, 61, 0], .93, 1]], { mate: 'Prismatic', pose(frame, state) { frame.position.x = state.rack } })
  rack.solid(ring(12, 0, 2 * (rackHalf - 11.6), 'x', 24), [0, 342, 1221])
  for (const side of [-1, 1]) {
    const guide = part(2, `rackGuide_${side}`, '转向器导套', 'Rack bushing', 'dark', [[[side * 283, 0, 0], .72, .91]], { blockedBy: ['tie_FL', 'tie_FR'] })
    guide.solid(ring(21, 12.4, 94, 'x', 32), [side * 118, 342, 1221])
    guide.solid(plate(26, 180, 24, 5), [side * 118, 231, 1221])
    insert(guide.id, rack.id, [side, 0, 0], 179, 12.4, 12)
    const boot = part(2, `rackBoot${side}`, '转向齿条波纹套', 'Rack gaiter', 'rubber', [[[side * 395, 0, 0], .65, .91]])
    boot.solid(ring(17, 13, 30, 'x', 24), [side * 180.7, 342, 1221])
    for (let ridge = 0; ridge < 6; ridge++) boot.solid(ring(22 - ridge * .65, 15, 3.5, 'x', 20), [side * (168 + 5 * ridge), 342, 1221])
    for (const edge of [-1, 1]) guide.solid(ring(25, 20, 11, 'x', 24), [side * (118 + edge * 27), 342, 1221], [0, 0, 0], 'silver')
    const hanger = part(3, `arbSupport_${side}`, '防倾杆吊耳', 'Anti-roll bar clevis', 'silver', [[[side * 72, 0, 0], .55, .88]])
    hanger.solid(plate(28, 318, 30, 6), [side * 235, 300, -1460])
    hanger.solid(ring(18, 10.4, 26, 'x', 32), [side * 235, 475, -1460])
    for (const front of [true, false]) {
      const system = front ? 2 : 3, axle = front ? 1477 : -1460, height = front ? 465 : 475
      const blade = part(system, `arbBlade${system}_${side}`, '防倾杆调节刀片', 'Adjustable anti-roll blade', 'gold', [[[side * (front ? 228 : 89), 0, 0], .52, .86]])
      blade.solid(plate(11, 23, 66, 5, [], 1), [side * 273, height, axle + 21])
      const link = part(system, `arbLink${system}_${side}`, '防倾杆吊杆', 'Anti-roll drop link', 'steel', [[[side * (front ? 292 : 115), 0, 0], .46, .81]])
      link.solid(ring(5, 0, 99, 'y', 16), [side * 273, height - 62, axle + 47])
      for (const rise of [-107, -20]) link.solid(ring(8, 3, 12, 'x', 18), [side * 273, height + rise, axle + 47], [0, 0, 0], 'gold')
      if (front) {
        const support = part(2, `arbMount${side}`, '前扭杆安装座', 'Anti-roll bearing strut', 'dark', [[[side * 161, 0, 0], .54, .86]])
        support.solid(beam([side * 221, 141, axle], [side * 221, 447, axle], 10, 12))
        support.solid(ring(18, 10.4, 25, 'x', 28), [side * 221, height, axle])
      }
    }
  }
  const frontBar = part(2, 'frontArb', '前防倾扭杆', 'Front anti-roll bar', 'steel', [[[0, 167, 0], .88, 1]])
  frontBar.solid(ring(10, 0, 534, 'x', 28), [0, 465, 1477])
  const joint = part(2, 'steeringJoint', '转向管柱万向节', 'Steering column U-joint', 'gold', [[[0, 90, -153], .05, .32]])
  joint.solid(ring(19, 5, 31, 'z', 20), [118, 342, 1184])
  joint.solid(ring(9, 3, 54, 'x', 18), [118, 342, 1184], [0, 0, 0], 'steel')
  const bar = part(3, 'arb', '后防倾扭杆', 'Rear anti-roll bar', 'steel', [[[0, 165, 0], .88, 1]])
  bar.solid(ring(10, 0, 534, 'x', 28), [0, 475, -1460])
}
