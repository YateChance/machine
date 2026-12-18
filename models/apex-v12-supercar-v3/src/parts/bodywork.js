import * as THREE from 'three'
import { smooth } from '../kin.js'
import { add, beam, ellipsoid, extrude, halfPi, lerp, outline, pipe, plate, probeDatum, profile, ring, scale, shell, tau } from '../geometry.js'

const track = [[-2200, 893], [-2010, 970], [-1680, 990], [-1350, 990], [-1000, 976], [-720, 964], [-450, 931], [90, 894], [700, 933], [1080, 969], [1450, 985], [1710, 978], [1900, 955], [2050, 908], [2150, 835], [2230, 691]]
const deck = [[-2200, 685], [-2010, 714], [-1600, 733], [-1050, 771], [-660, 807], [-450, 803], [0, 765], [620, 741], [940, 717], [1190, 693], [1460, 661], [1610, 601], [1910, 484], [2100, 422], [2230, 356]]
const haunch = [[-2200, 619], [-2020, 685], [-1850, 728], [-1500, 780], [-1310, 784], [-1040, 763], [-765, 735], [-450, 712], [0, 677], [460, 661], [780, 677], [1024, 723], [1280, 767], [1420, 762], [1600, 720], [1770, 660], [1930, 562], [2090, 443], [2230, 311]]
export const widthAt = along => profile(track, along)
const sideTop = along => profile(haunch, along)
export function deckPoint(side, across, along) {
  const max = widthAt(along) - 33, unit = Math.abs(across) / max
  const center = profile(deck, along), shoulder = sideTop(along)
  const bulge = Math.exp(-(((unit - .805) / .195) ** 2))
  const arch = Math.exp(-(((Math.abs(along) - 1392) / 528) ** 2))
  const height = lerp(center, shoulder, smooth(unit, .39, .99)) + (27 + arch * 36) * bulge +
    (11 + 14 * arch) * Math.sin(unit * Math.PI) - 12 * Math.exp(-(((unit - .55) / .108) ** 2)) * arch
  return [side * across, height, along]
}
function edgeHeight(along) { return deckPoint(1, widthAt(along) - 33, along)[1] }
const waist = (along, down) => {
  const scoop = smooth(along, -971, -547) * (1 - smooth(along, -451, 631))
  return widthAt(along) - 33 + 44 * Math.sin(down ** .58 * Math.PI * .96) - 7 * down - scoop * 93 * Math.sin(down ** 1.65 * Math.PI) ** 2
}
export function archFloor(along) {
  const distance = Math.abs(Math.abs(along) - 1350)
  const front = along > 0, reach = front ? 430 : 386
  if (distance > reach) return 181
  const round = Math.sqrt(Math.max(0, 1 - (distance / reach) ** 2))
  return (front ? 375 : 350) + (front ? 353 : 389) * round + (front ? 21 : 5)
}
const roofKeys = [[-778, 812], [-592, 925], [-340, 1064], [-90, 1123], [147, 1133], [348, 1094], [611, 989], [923, 829], [1100, 706]]
const roofWidth = [[-778, 525], [-575, 542], [-230, 550], [116, 544], [321, 553], [675, 617], [932, 694], [1100, 722]]
const roofAt = along => profile(roofKeys, along)
const glassEdge = along => [profile(roofWidth, along), roofAt(along) - 49, along]
function roofPoint(across, along) {
  const [width] = glassEdge(along)
  return [width * across, roofAt(along) - 32 * across ** 2 - 17 * across ** 6, along]
}
const move = (across, rise, depth, begin = 0, end = 1) => [[across, rise, depth], begin, end]
const trim = (item, points, diameter, finish = 'dark', detail = 42) => item.solid(pipe(points, diameter, detail, 8), [0, 0, 0], [0, 0, 0], finish)
const sequence = (count, sample) => Array.from({ length: count + 1 }, (_, index) => sample(index / count))

function panel(item, side, first, last, low, high, color = 'white', rows = 18, columns = 14, lift = 0, thickness = 6) {
  const sample = (across, unit) => {
    const along = lerp(first, last, unit)
    const start = typeof low === 'function' ? low(along) : low
    const end = typeof high === 'function' ? high(along) : high
    return add(deckPoint(side, lerp(start, end, across), along), [0, lift, 0])
  }
  return item.solid(shell(columns, rows, sample, [0, -thickness, 0]), [0, 0, 0], [0, 0, 0], color)
}

const doorSeam = down => 32 * down + 134 * down ** 2

function sideSkin(item, side, start, end, wheel = false) {
  const mid = (start + end) / 2
  const limit = mid > 0 ? 430 : 386
  const center = Math.sign(mid) * 1350
  const panels = wheel ? [[start, center - limit, 9], [center - limit, center + limit, 62], [center + limit, end, 14]] : [[start, end, 34]]
  for (const [first, last, count] of panels) {
    const cut = count === 62
    if (first >= last) continue
    const sample = (down, unit) => {
      const firstEdge = wheel ? first : first + doorSeam(down)
      const lastEdge = wheel && last === end && mid < 0 ? last + doorSeam(down) : last
      const along = lerp(firstEdge, lastEdge, cut ? .5 - Math.cos(unit * Math.PI) / 2 : unit)
      const lower = cut ? archFloor(along) : (along < -1800 ? lerp(234, 181, smooth(along, -2160, -1800)) : 181)
      return [side * waist(along, down), lerp(edgeHeight(along), lower, down), along]
    }
    item.solid(shell(14, count, sample, [-side * 6, 0, 0]))
    if (cut) {
      trim(item, sequence(56, unit => sample(1, unit)), 4.4, 'white', 78)
    }
  }
}

export function archLiner(item, side, front) {
  const center = front ? 1350 : -1350, limit = front ? 430 : 386
  const lip = (across, unit) => {
    const along = center - (limit - 2) * Math.cos(unit * Math.PI)
    const width = waist(along, 1) - 7 - across * 335
    const height = Math.min(archFloor(along) - 3, deckPoint(side, width, along)[1] - 12)
    return [side * width, height, along]
  }
  item.solid(shell(24, 62, lip, [0, 4, 0]))
  for (const end of [0, 1]) item.solid(shell(2, 2, (across, unit) => add(lip(across, end), [0, -155 * unit, 0]), [0, 0, end ? 2 : -2]))
}

function canopy(make) {
  const roof = make('roof', '双曲面车顶', 'Double curvature roof', 'white', [move(0, 745, 0, .18, .78)], { shell: true })
  const roofPanel = (item, low, high, color, depth, strips = 26) => {
    const sample = (unit, progress) => roofPoint(unit * 2 - 1, lerp(low, high, progress))
    return item.solid(shell(36, strips, sample, [0, -depth, 0]), [0, 0, 0], [0, 0, 0], color)
  }
  const roofMesh = roofPanel(roof, -386, 307, 'white', 11)
  roof.solid(shell(30, 3, (unit, along) => roofPoint((2 * unit - 1) * .94, lerp(306, 321.9, along)), [0, -10, 0]), [0, 0, 0], [0, 0, 0], 'rubber')
  const vent = make('snorkel', '车顶进气勺', 'Roof air scoop', 'carbon', [move(0, 973, -240, 0, .59)])
  const upper = probeDatum(roofMesh.geometry, [0, 1, 0], point => Math.abs(point.x) < 130)
  vent.solid(shell(18, 18, (across, unit) => {
    const chord = across * 2 - 1, along = lerp(-375, 148, unit)
    return [chord * (104 + 37 * unit), roofAt(along) + 6 + (upper - roofAt(148) + 36) * unit * (1 - chord ** 4), along]
  }, [0, -4.8, 0]))
  vent.solid(plate(222, 30, 7, 14), [0, upper + 19, 143], [0, 0, 0], 'dark')
  const screen = make('windscreen', '环抱式风挡', 'Panoramic windshield', 'glass', [move(0, 350, 354, .14, .7)], { shell: true })
  const windshield = (unit, progress) => {
    const across = unit * 2 - 1, end = 1122 - across ** 2 * 242
    const top = roofPoint(across, 323), bottom = deckPoint(1, across * 755, end)
    return [lerp(top[0], bottom[0], progress) + across * Math.sin(Math.PI * progress) * 18,
      lerp(top[1], bottom[1] + 27, progress) + 30 * Math.sin(progress * Math.PI), lerp(323, end, progress)]
  }
  screen.solid(shell(44, 25, windshield, [0, -5, 0]))
  trim(screen, sequence(30, unit => windshield(unit, .991)), 11, 'rubber')
  screen.solid(shell(48, 3, (across, down) => {
    const point = windshield(across, 1)
    return [point[0], point[1] - (Math.abs(point[0]) < 500 ? 25.8 : 20) * down, point[2] + down * 3]
  }, [0, 0, -5]), [0, 0, 0], [0, 0, 0], 'rubber')
  trim(screen, sequence(30, unit => windshield(unit, .01)), 7, 'rubber')
  for (const side of [-1, 1]) {
    const edge = (side + 1) / 2
    trim(screen, sequence(20, unit => windshield(edge, unit)), 12, 'dark')
    const pillar = (across, along) => {
      const point = windshield(edge, along)
      return add(point, [side * (7 + 30 * across), 8 - 10 * across ** 1.8, 18 * across])
    }
    screen.solid(shell(7, 22, pillar, [0, -13, 0]), [0, 0, 0], [0, 0, 0], 'white')
    trim(roof, sequence(20, unit => roofPoint(side, lerp(-372, 305, unit))), 7, 'white')
  }
  const rear = make('rearWindow', '后舱隔音玻璃', 'Rear bulkhead glazing', 'glass', [move(0, 380, -225, .24, .75)], { shell: true })
  rear.solid(shell(32, 16, (across, progress) => {
    const unit = across * 2 - 1, top = roofPoint(unit * .942, -387)
    const base = deckPoint(1, unit * 520, -775)
    return top.map((value, axis) => lerp(value, base[axis] + (axis === 1 ? 5.8 : 0), progress))
  }, [0, -5, 0]))
}

function doorHardware(make, part, door, side, pose) {
  const innerPoint = (down, unit, inset) => {
    const along = lerp(-445 + doorSeam(down), 780, unit)
    return [side * (waist(along, down) - inset), lerp(edgeHeight(along), 181, down), along]
  }
  const bridge = (item, top, bottom, first, last, inset, depth, finish = 'carbon') => {
    const sample = (across, unit) => innerPoint(lerp(top, bottom, across) / 14, lerp(first, last, unit) / 34, inset)
    item.solid(shell(bottom - top, last - first, sample, [-side * depth, 0, 0]), [0, 0, 0], [0, 0, 0], finish)
  }
  const motion = distance => [move(side * 665, 10, 0, .04, .69), move(-side * distance, 0, 0, .7, .98)]
  const member = (id, name, english, material, travel) => make(`${id}${side}`, name, english, material, motion(travel), { pose, doorDatum: door.doorDatum })
  const upper = member('doorRail', '车门窗沿加强梁', 'Door waist rail', 'carbon', 64)
  const lower = member('doorSpar', '车门防撞梁', 'Door crash spar', 'carbon', 86)
  bridge(upper, 2, 3, 7, 31, 6.8, 21)
  bridge(lower, 11, 12, 2, 31, 6.8, 20)
  for (const station of [5, 25]) {
    const web = member(`doorWeb${station}_`, '车门碳纤内骨', 'Door inner rib', 'carbon', 39)
    bridge(web, 4, 10, station, station + 1, 6.8, 17)
    door.blockedBy.push(web.id)
  }
  const lock = member('doorLatch', '门锁锁体', 'Door latch carrier', 'steel', 45)
  bridge(lock, 5, 7, 1, 3, 6.8, 11, 'steel')
  const catchPlate = member('doorPawl', '门锁旋转锁爪', 'Latch pawl', 'gold', 109)
  const center = innerPoint(6 / 14, 2 / 34, 29.4)
  catchPlate.solid(ring(20, 8, 8, 'x', 28).translate(-side * 4, 0, 0), center)
  lock.blockedBy.push(catchPlate.id)
  door.blockedBy.push(upper.id, lower.id, lock.id)
  const trimPart = (id, name, english, material, distance) => part(7, `${id}${side}`, name, english, material,
    (amount, global) => global == null ? [side * (1190 - distance) * smooth(amount, 0, .22), 0, 0] :
      [side * (665 * smooth(amount, .04, .69) - distance * smooth(amount, .7, .98)), 10 * smooth(amount, .04, .69), 0], { pose, doorDatum: door.doorDatum, doorTrim: true })
  const card = trimPart('doorCard', '碳纤维内门板', 'Carbon door card', 'carbon', 106)
  bridge(card, 4, 10, 7, 24, 6.85, 12)
  const handle = trimPart('doorPull', '内门拉手', 'Sculpted door pull', 'silver', 192)
  const grip = sequence(10, unit => innerPoint(7 / 14, (11 + unit * 9) / 34, 27.6 + 50 * Math.sin(Math.PI * unit)))
  trim(handle, grip, 9, 'silver', 28)
  trim(handle, grip.slice(2, -2), 11, 'leather', 20)
  card.blockedBy.push(handle.id); door.blockedBy.push(card.id)
}

function doorParts(make, part, side) {
  const hinge = [side * 822, 757, 977], axis = new THREE.Vector3(.85, -.54 * side, -.055 * side).normalize()
  const rotation = new THREE.Quaternion()
  const hingePose = (frame, state) => {
    rotation.setFromAxisAngle(axis, state.doorAngle)
    frame.position.set(...hinge).applyQuaternion(rotation).negate().add(new THREE.Vector3(...hinge))
    frame.quaternion.copy(rotation)
  }
  const outward = (across, height, along) => [move(side * across, height, along, .04, .69)]
  const door = make(`door${side}`, '斜轴剪刀门', 'Dihedral door', 'white', outward(665, 10, 0), { mate: 'Revolute', axis: axis.toArray(), doorDatum: hinge, pose: hingePose, shell: true })
  const low = -445, high = 780
  sideSkin(door, side, low, high)
  doorHardware(make, part, door, side, hingePose)
  panel(door, side, low, high, 755, along => widthAt(along) - 33, 'white', 29, 12)
  const window = (progress, unit) => {
    const baseZ = lerp(-420, 757, unit), roofZ = lerp(-338, 281, unit)
    const base = deckPoint(side, 755, baseZ), crown = roofPoint(side, roofZ)
    return [lerp(base[0], crown[0] + side * 12, progress) + side * 18 * Math.sin(progress * Math.PI),
      lerp(base[1] + 3.5, crown[1] - 21, progress), lerp(baseZ, roofZ, progress)]
  }
  door.solid(shell(12, 32, window, [-side * 4.5, 0, 0]), [0, 0, 0], [0, 0, 0], 'glass')
  for (const end of [0, 1]) {
    trim(door, sequence(12, progress => window(progress, end)), 12.5, 'dark')
    trim(door, sequence(28, unit => window(end, unit)), 11, 'rubber')
  }
  door.solid(shell(8, 24, (across, height) => {
    const point = window(height, 1)
    return add(point, [side * (4 * across + 2), -4 * across, 29 * across * Math.sin(Math.PI * height)])
  }, [-side * 5, 0, 0]), [0, 0, 0], [0, 0, 0], 'rubber')
  const gap = (across, unit) => {
    const down = lerp(.28 + .622 * unit ** .7, .972, across), along = lerp(-438 + doorSeam(down), 485, unit)
    return [side * (waist(along, down) + 9.1), lerp(edgeHeight(along), 181, down), along]
  }
  door.solid(shell(15, 36, gap, [-side * 10, 0, 0]), [0, 0, 0], [0, 0, 0], 'rubber')
  for (const across of [.27, .56, .85]) trim(door, sequence(18, unit => add(gap(across, unit * .84), [side * 3, 0, 0])), 4, 'dark')
  trim(door, sequence(24, unit => gap(0, unit)), 5, 'white')
  door.solid(plate(8, 21, 124, 4), [side * (waist(-252, .165) + 1), lerp(edgeHeight(-252), 181, .165), -252], [0, .052 * side, 0], 'dark')
  const mirror = make(`mirror${side}`, '碳纤后视镜', 'Carbon wing mirror', 'carbon', outward(946, 221, 86), { pose: hingePose, doorDatum: hinge })
  const anchor = deckPoint(side, 825, 543)
  mirror.solid(pipe([add(anchor, [0, 5, 0]), [side * 869, 777, 526], [side * 977, 807, 502]], 14, 19, 12))
  mirror.solid(ellipsoid(211, 78, 132, 24), [side * 1032, 816, 500], [0, .24 * side, -.09 * side])
  mirror.solid(ellipsoid(166, 58, 20, 20), [side * 1031, 816, 449], [0, .24 * side, -.09 * side], 'steel')
  const joint = make(`hinge${side}`, '剪刀门铰座', 'Dihedral pivot bracket', 'steel', [move(0, -97, 0, .02, .15), move(side * 361, 0, 45, .56, .86)])
  joint.solid(plate(31, 80, 33, 11, [], 2), [side * 870, 611, 799])
  joint.solid(beam([side * 866, 641, 797], [side * 900, 641, 797], 10), [0, 0, 0], [0, 0, 0], 'gold')
  joint.solid(beam([side * 869, 641, 797], [side * 869, deckPoint(side, 869, 797)[1] - 8.9, 797], 8))
  for (const index of [-1, 1]) {
    const ear = make(`hingeEar${side}_${index}`, '剪刀门铰链叉耳', 'Hinge clevis ear', 'silver',
      [move(0, -97, 0, .02, .15), move(side * 361, 0, 45, .56, .86), move(side * index * 56, 0, 0, .87, 1)])
    ear.solid(ring(15, 7, 8, 'x', 24), [side * (870 + index * 20.3), 595, 799])
    joint.blockedBy.push(ear.id)
  }
  const socket = new THREE.Vector3(side * 864, 577, 770.6), ball = new THREE.Vector3(side * 834, 665.45, 426)
  const target = new THREE.Vector3(), origin = new THREE.Vector3(...hinge), direction = new THREE.Vector3(0, 0, 1)
  const strut = make(`strut${side}`, '气撑杆筒体', 'Gas strut cylinder', 'dark', outward(458, 10, -57), { mate: 'Spherical', pose(frame, state) {
    target.copy(ball).sub(origin).applyAxisAngle(axis, state.doorAngle).add(origin)
    frame.position.copy(socket)
    frame.quaternion.setFromUnitVectors(direction, target.sub(socket).normalize())
  } })
  strut.solid(ring(10, 4.43, 288, 'z', 20), [0, 0, 149])
  strut.solid(ellipsoid(22, 22, 22))
  const rod = make(`ram${side}`, '气撑伸缩轴', 'Strut ram', 'silver', [move(side * 458, 10, -57, .04, .69), move(...ball.clone().sub(socket).normalize().multiplyScalar(311).toArray(), .7, 1)], { mate: 'Prismatic', pose(frame, state) {
    target.copy(ball).sub(origin).applyAxisAngle(axis, state.doorAngle).add(origin)
    frame.position.copy(target)
    frame.quaternion.setFromUnitVectors(direction, target.sub(socket).normalize())
  } })
  rod.solid(ring(4, 0, 333, 'z', 16), [0, 0, -166.5])
  rod.solid(ellipsoid(15, 15, 15))
}

function engineDeck(make) {
  const frame = make('engineFrame', '机舱盖承力框', 'Engine lid perimeter', 'carbon', [move(0, 362, -484, .4, .86)], { shell: true })
  const window = make('engineGlass', '透明后引擎盖', 'Engine viewing glass', 'glass', [move(0, 62, 0, .22, .29), move(0, 459, -508, .29, .74)], { shell: true })
  for (const side of [-1, 1]) {
    panel(frame, side, -1999, -783, 469, 522, 'carbon', 32, 6)
    panel(window, side, -1949, -826, 0, 468.4, 'glass', 34, 15, -.5, 4)
    for (const [low, high] of [[-1999, -1950], [-825, -783]]) panel(frame, side, low, high, 0, 470, 'carbon', 4)
  }
  const spine = make('engineSpine', '进气中央脊梁', 'Intake spine', 'carbon', [move(0, 656, -551, .13, .66)])
  panel(spine, 1, -1570, -838, -86, 86, 'carbon', 26, 9, 13, 12.5)
  for (let row = 0; row < 6; row++) {
    const along = -1877 + row * 180
    const slat = make(`louver${row}`, '发动机散热百叶', 'Engine bay louver', 'carbon', [move(0, 762 + row * 26, -702 + row * 33, 0, .5)])
    for (const side of [-1, 1]) {
      slat.solid(shell(16, 5, (across, depth) => {
        const point = deckPoint(side, lerp(319, 512, across), along + 42 * depth + 24 * across)
        return add(point, [0, 8 + 19 * depth, 0])
      }, [0, -7, 0]))
    }
  }
  const wing = make('wing', '主动碳纤尾翼', 'Active rear aerofoil', 'carbon', [move(0, 992, -921, 0, .56)], {
    mate: 'Revolute', pose(frame, state) { frame.position.set(0, 858 + state.wingLift, -2076); frame.rotation.x = state.wingAngle }
  })
  wing.solid(shell(55, 12, (unit, chord) => {
    const across = unit * 2 - 1
    return [across * 905, 34 * across ** 4 + 20 * (chord - .6) ** 2 + 3 * Math.sin(chord * Math.PI), -94 + chord * 183 + across ** 2 * 58]
  }, [0, -13, 0]), [0, 0, 0], [0, 0, 0], 'dark')
  for (const side of [-1, 1]) {
    wing.solid(extrude(outline([[-141, 7], [30, -11], [21, 54], [-129, 69]], 12), 9, 1, 'x'), [side * 904, 0, 0])
    const support = make(`wingStay${side}`, '液压尾翼支座', 'Wing actuator base', 'dark', [move(0, 435, -803, .18, .73)])
    const base = deckPoint(side, 560, -2070)
    const length = 805 - base[1]
    support.solid(ring(18, 10.4, length, 'y'), add(base, [0, length / 2 + 5, 0]))
    const piston = make(`wingPiston${side}`, '尾翼液压推杆', 'Wing piston', 'steel', [move(0, 145, 0, .08, .18), move(0, 516, -843, .18, .65)], {
      mate: 'Prismatic', pose(frame, state) { frame.position.y = state.wingLift }
    })
    piston.solid(ring(10, 0, 123.4, 'y'), [side * 560, 790.7, -2070])
    piston.pose = (frame, state) => { frame.position.y = state.wingLift - 17 * state.wingAngle }
  }
}

function headlamps(item, side, make) {
  function lens(unit, depth, lift = 0) {
    const value = unit * 2 - 1, along = 1777 + depth * 314 + value * (31 - depth * 96)
    const across = lerp(828, 671, depth) + value * (19 + 98 * Math.sin(depth ** .81 * 2.48))
    return add(deckPoint(side, across, along), [0, 6 + lift, 0])
  }
  item.solid(shell(14, 28, lens, [0, -8, 0]), [0, 0, 0], [0, 0, 0], 'dark')
  for (const across of [.19, .51, .82]) {
    trim(item, sequence(14, unit => lens(across + .045 * unit, lerp(.28 + across * .17, .854, unit), 4)), 7, 'lamp', 24)
  }
  trim(item, sequence(18, unit => lens(.1 + .8 * unit, .90, 4)), 5, 'lamp', 24)
  trim(item, sequence(18, unit => lens(.93, .18 + .702 * unit, 3)), 3, 'silver', 24)
  const cover = make(`headOptic${side}`, '前灯光学透镜罩', 'Headlamp optical cover', 'optic',
    [move(side * 532, 110, 401, .37, .94), move(0, 127, 0, 0, .33)], { shell: true })
  cover.solid(shell(14, 28, (across, unit) => lens(across, unit, 16 + 3 * Math.sin(Math.PI * across)), [0, -3, 0]))
  item.blockedBy.push(cover.id)
}

function hoodFrame(make, nose) {
  const rib = (id, name, english, first, last, low, high, travel) => {
    const member = make(id, name, english, 'carbon', [move(0, 385, 963, .39, .89), move(0, -travel, 0, .89, 1)])
    for (const side of [-1, 1]) panel(member, side, first, last, low, high, 'carbon', 24, 10, -6.85, 14)
    nose.blockedBy.push(id)
  }
  rib('hoodYoke', '机盖内骨后横梁', 'Hood rear yoke', 1120, 1163, 0, 475, 74)
  rib('hoodBow', '机盖内骨前横梁', 'Hood leading bow', 1700, 1738, 0, 480, 104)
  for (const side of [-1, 1]) {
    for (const [index, first, last] of [[0, 55, 306], [1, 443, 447]]) {
      const id = `hoodRib${side}_${index}`
      const member = make(id, '前蚌盖碳纤支撑筋', index ? 'Outer clamshell stringer' : 'Diagonal clamshell rib', 'carbon',
        [move(0, 385, 963, .39, .89), move(0, -145 - index * 43, 0, .89, 1)])
      const lateral = along => lerp(first, last, (along - 1168) / 527)
      panel(member, side, 1168, 1695, lateral, along => lateral(along) + 31, 'carbon', 35, 4, -6.85, 17)
      nose.blockedBy.push(id)
    }
  }
}

function fairings(make) {
  const nose = make('nose', '前机盖与鼻锥', 'Front hood', 'white', [move(0, 385, 963, .39, .89)], { shell: true })
  hoodFrame(make, nose)
  const crest = outline([[-24, 12], [0, -28], [24, 12], [0, 25]], 4)
  nose.solid(extrude(crest, 3, .6), add(deckPoint(1, 0, 2026), [0, 2.2, 0]), [-1.225, 0, 0], 'dark')
  nose.solid(extrude(outline([[-14, -8], [0, 15], [13, -8], [0, 2]], 1), 3), add(deckPoint(1, 0, 2026), [0, 4, 0]), [-1.225, 0, 0], 'gold')
  const tail = make('tail', '后围横板', 'Tail fairing', 'white', [move(0, 192, -974, .39, .85)], { shell: true })
  for (const side of [-1, 1]) {
    panel(nose, side, 957, 2230, 0, along => Math.min(567, widthAt(along) - 33), 'white', 54, 22)
    panel(nose, side, 782, 957, 551, 567, 'white', 12, 2)
    panel(tail, side, -2200, -2000, 0, 522, 'white', 13, 17)
    const front = make(`frontFender${side}`, '前轮罩与灯腔', 'Front fender', 'white', [move(side * 532, 110, 401, .37, .94)], { shell: true })
    panel(front, side, 781.1, 2230, 568, along => widthAt(along) - 33, 'white', 62, 26)
    sideSkin(front, side, 781.1, 2230, true)
    headlamps(front, side, make)
    trim(front, sequence(22, unit => [side * (waist(782, unit) + .5), lerp(edgeHeight(782), 181, unit), 783.4]), 2, 'dark', 30)
    const seam = (across, along) => add(deckPoint(side, across, along), [0, 1, 0])
    trim(front, sequence(42, unit => seam(569.5, 800 + 1429 * unit)), 2.4, 'rubber', 56)
    for (let row = 0; row < 4; row++) {
      const along = 1055 + row * 60
      front.solid(shell(12, 4, (unit, down) => seam(698 + unit * 156, along + 28 * down + unit * 14), [0, -6, 0]), [0, 0, 0], [0, 0, 0], 'carbon')
    }
    const rear = make(`rearFender${side}`, '后翼子板', 'Rear clamshell', 'white', [move(side * 562, 187, -192, .35, .9)], { shell: true })
    panel(rear, side, -2200, -450, 523, along => widthAt(along) - 33, 'white', 64, 24)
    sideSkin(rear, side, -2200, -450, true)
    trim(rear, sequence(22, unit => {
      const along = -453 + doorSeam(unit)
      return [side * (waist(along, unit) + .5), lerp(edgeHeight(along), 181, unit), along]
    }), 2.1, 'dark', 30)
    rear.solid(shell(12, 22, (across, unit) => {
      const along = lerp(-973, -450, unit), from = deckPoint(side, 525, along)
      const height = Math.max(from[1], 798 + 200 * unit ** 1.97)
      const point = deckPoint(side, lerp(525, 786, across), along)
      return [point[0], lerp(height, point[1] + 1, Math.sin(across * halfPi)), point[2]]
    }, [0, -9, 0]))
    rear.solid(plate(30, 99, 85, 14), [side * 607, 690.2, -663], [0, 0, 0], 'carbon')
    rear.solid(beam([side * 622, 736, -663], [side * 622, deckPoint(side, 622, -663)[1] - 4, -663], 14), [0, 0, 0], [0, 0, 0], 'carbon')
    const skirt = make(`skirt${side}`, '碳纤维侧裙', 'Carbon sill blade', 'carbon', [move(side * 1009, 0, 0, 0, .54), move(0, -123, 0, .56, .85)])
    skirt.solid(shell(10, 36, (across, unit) => {
      const along = -943 + unit * 1833
      return [side * lerp(756, widthAt(along) + 24, across), 153 + 21 * Math.sin(Math.PI * across) + 4 * unit ** 7 * across, along]
    }, [0, -13, 0]))
    skirt.solid(plate(27, 19, 1280, 7), [side * 770, 167, 0])
    const pillar = make(`quarter${side}`, '侧窗后支柱', 'Rear quarter fin', 'white', [move(side * 246, 320, 46, .25, .68)], { shell: true })
    const sample = (across, unit) => {
      const foot = deckPoint(side, lerp(528, 753, across), -449), crown = roofPoint(side, -386)
      return [lerp(foot[0], crown[0] + side * (25 * across + 16), unit), lerp(foot[1] + 1.24, crown[1] - 9 * across, unit),
        lerp(-440.7, -376, unit) - 3.9 * (1 - across)]
    }
    pillar.solid(shell(12, 14, sample, [0, 0, -6]))
  }
}

function bumpers(make) {
  const grille = make('grille', '前进气与风道', 'Front intake', 'carbon', [move(0, 0, 1216, .54, .96)])
  const bumper = make('fascia', '前保险杠', 'Front bumper', 'white', [move(0, -93, 1457, .05, .59)], { shell: true })
  const lip = make('splitter', '碳纤前分流器', 'Front splitter', 'dark', [move(0, 0, 1594, 0, .46), move(0, -211, 0, .46, .6)])
  const intakeShape = outline([[-850, 26], [-761, 176], [-526, 147], [-393, 150], [0, 122], [393, 150], [526, 147], [761, 176], [850, 26], [684, -44], [0, -31], [-684, -44]], 63)
  grille.solid(extrude(intakeShape, 35, 5), [0, 222, 2059.8], [0, 0, 0], 'rubber')
  for (const side of [-1, 1]) {
    for (let row = 0; row < 6; row++) grille.solid(plate(565, 6, 42, 2), [side * 300, 193 + row * 19, 2097], [.12, 0, 0], 'rubber')
    const face = (across, down) => {
      const lateral = lerp(0, 643, across)
      const top = deckPoint(side, lateral, 2230)
      return [side * lateral, lerp(top[1] - 1, 290 + 20 * across ** 2 + 17 * Math.sin(across * tau), down), 2239 + Math.sin(down * 2.7) * 12 - 5 * down ** 3]
    }
    bumper.solid(shell(30, 12, face, [0, 0, -8]))
    const inlet = (across, rise) => {
      const lateral = 9 + (437 + 67 * (1 - rise)) * across
      return [side * lateral, lerp(172 + across * 11, 294 + 12 * Math.sin(across * Math.PI), rise), 2187 + across * 11 - 7 * Math.cos(rise * Math.PI)]
    }
    bumper.solid(shell(20, 5, inlet, [0, 0, -14]), [0, 0, 0], [0, 0, 0], 'intake')
    const duct = (id, name, english, travel) => {
      const item = make(`${id}_${side}`, name, english, 'carbon', [move(0, -93, 1457, .05, .59), move(0, 0, travel, .61, .96)])
      bumper.blockedBy.push(item.id)
      return item
    }
    const frame = duct('frontDuct', '前进气导风框', 'Front intake duct surround', 75)
    const strip = (item, left, right, low, high, depth) => item.solid(shell(16, 4, (unit, rise) =>
      add(inlet(lerp(left, right, unit), lerp(low, high, rise)), [0, 0, 1]), [0, 0, depth]))
    strip(frame, .01, .032, .04, .81, 15)
    strip(frame, .83, .85, .04, .81, 15)
    strip(frame, .03, .84, .04, .09, 13)
    for (let blade = 0; blade < 4; blade++) {
      const slat = duct(`frontSlat${blade}`, '进气横栅', 'Intake vane', 119 + 18 * blade)
      strip(slat, .05, .81, .15 + blade * .18, .193 + blade * .18, 13)
    }
    bumper.solid(shell(13, 18, (across, down) => {
      const along = 2208 - 102 * down + 20 * Math.sin(Math.PI * across)
      return [side * (lerp(582, 609, down) + 43 * across), lerp(303 - 21 * across, 175, down), along - 12 * across]
    }, [0, 0, -16]))
    bumper.solid(shell(8, 18, (across, down) => {
      const lateral = 407 + 139 * Math.sin(down * halfPi) - 37 * down ** 4
      return [side * (lateral + 68 * across), 309 - 129 * down, 2207 + 20 * across + 7 * down - 16 * Math.sin(down * Math.PI)]
    }, [0, 0, -9]))
    lip.solid(shell(32, 12, (unit, depth) => {
      const across = 930 * unit, edge = 2280 - unit ** 3 * 237
      return [side * across, 157 + 15 * unit ** 4 + 5 * Math.cos(unit * Math.PI * 2.4) * depth, lerp(2043, edge, depth)]
    }, [0, -14, 0]))
    trim(lip, sequence(28, unit => [side * 930 * unit, 147 + 21 * unit ** 4 + 12 * Math.cos(unit * Math.PI * 2.4), 2280 - unit ** 3 * 237]), 5, 'dark')
  }
  const back = make('tailGrille', '后散热格栅', 'Rear heat extractor', 'carbon', [move(0, -34, 0, .07, .14), move(0, 0, -1267, .14, .66)])
  back.solid(plate(1680, 375, 41, 88, [], 8), [0, 445, -2167])
  back.solid(plate(418, 56, 14, 11), [0, 651.9, -2181], [0, 0, 0], 'rubber')
  for (const side of [-1, 1]) {
    back.solid(ring(62, 48, 18.6, 'z', 36), [side * 97, 431, -2197.5], [0, 0, 0], 'steel')
    const outlet = (id, name, english, travel) => {
      const item = make(`${id}_${side}`, name, english, 'dark', [move(0, -34, 0, .07, .14), move(0, 0, -1267, .14, .66), move(0, 0, -travel, .67, .96)])
      back.blockedBy.push(item.id)
      return item
    }
    const rim = outline([[-291, -113], [291, -113], [291, 113], [-291, 113]], 34)
    rim.holes.push(outline([[-279, -101], [279, -101], [279, 101], [-279, 101]], 24))
    outlet('rearDuct', '后部导风风道框', 'Rear extractor shroud', 59).solid(extrude(rim, 17, 1.5), [side * 498, 454, -2197])
    for (let index = 0; index < 8; index++) {
      const slat = outlet(`rearSlat${index}`, '后散热横格栅', 'Heat extractor blade', 106 + index * 14)
      slat.solid(plate(524, 5, 18, 2), [side * 498, 370 + index * 24, -2197.5], [-.24, 0, 0])
    }
  }
  const tailLight = make('tailLight', '贯穿式尾灯', 'Rear light bar', 'red', [move(0, 119, -1410, 0, .48)])
  trim(tailLight, sequence(42, unit => { const lateral = unit * 2 - 1; return [lateral * 865, 631 - 32 * lateral ** 2, -2198.3 - lateral ** 6 * 4] }), 10, 'red', 64)
  for (const side of [-1, 1]) {
    const path = (unit, offset) => {
      const lateral = .055 + .921 * unit
      return [side * lateral * 865, 631 - 32 * lateral ** 2, -2198.3 - lateral ** 6 * 4 - offset]
    }
    const guide = make(`tailGuide${side}`, '尾灯内导光条', 'Tail light guide', 'red', [move(0, 119, -1410, 0, .48), move(0, 0, -65, .5, .83)])
    trim(guide, sequence(32, unit => path(unit, 14.7)), 4, 'red', 52)
    const cover = make(`tailOptic${side}`, '尾灯光学透镜', 'Rear optical lens', 'optic', [move(0, 119, -1410, 0, .48), move(0, 0, -128, .5, .83)])
    cover.solid(shell(4, 42, (across, unit) => add(path(unit, 19.5 + 2 * (across - .5) ** 2), [0, 27 * (across - .5), 0]), [0, 0, -3]))
    tailLight.blockedBy.push(guide.id); guide.blockedBy.push(cover.id)
    const exhaust = make(`tip${side}`, '隔热双层尾嘴', 'Exhaust outlet', 'heat', [move(side * 96, -35, -1518, 0, .47)])
    exhaust.solid(ring(56, 50, 72, 'z', 36), [side * 97, 431, -2243.5])
    exhaust.solid(ring(47, 41, 65, 'z', 36), [side * 97, 431, -2246], [0, 0, 0], 'dark')
  }
}

export function bodywork({ part }) {
  const make = (...args) => part(5, ...args)
  canopy(make)
  doorParts(make, part, -1)
  doorParts(make, part, 1)
  engineDeck(make)
  fairings(make)
  bumpers(make)
}
