import { Matrix4 } from 'three'
import { smooth } from '../kin.js'
import { beam, drilled, extrude, halfPi, lerp, outline, pipe, plate, ring, shell, tau } from '../geometry.js'
import { archLiner } from './bodywork.js'

function safetyCell(make) {
  const hoop = make('rollHoop', '钛合金主防滚弓', 'Titanium roll hoop', 'steel', [[[0, 512, 0], 0, .36]], { cage: true })
  hoop.solid(pipe([[-519, 648, -390], [-519, 790, -390], [-480, 919, -390], [-367, 960, -390], [0, 981, -390], [367, 960, -390], [480, 919, -390], [519, 790, -390], [519, 648, -390]], 18, 64, 12))
  for (const side of [-1, 1]) {
    const makeSide = (id, name, english, material, path, options) => make(`${id}${side}`, name, english, material, path, options)
    const backstay = makeSide('backstay', '防滚弓后斜撑', 'Rear hoop stay', 'steel', [[[side * 181, 178, -178], .04, .51]], { cage: true })
    backstay.solid(pipe([[side * 492, 901, -408.8], [side * 492, 901, -456], [side * 499, 846, -508], [side * 499, 785, -514], [side * 496, 759, -462], [side * 496, 756.4, -423]], 13, 36, 12))
    const strut = makeSide('cageBrace', '座舱防滚斜撑', 'Cockpit diagonal brace', 'steel', [[[side * 164, 197, 213], .05, .52]], { cage: true })
    strut.solid(pipe([[side * 540, 781, -390], [side * 578, 781, -390], [side * 625, 715, -317], [side * 648, 627, -198], [side * 648, 329, 229], [side * 648, 294, 273], [side * 648, 271, 273]], 13, 56, 12))
    const mount = makeSide('cageSeat', '斜撑锻造脚座', 'Brace anchor shoe', 'silver', [[[side * 161, 82, 0], .23, .49]], { cage: true })
    mount.solid(plate(89, 17, 53, 6, [], 1), [side * 655, 261.7, 273])
    const spine = makeSide('tunnelWeb', '碳纤维中央脊梁', 'Central tunnel web', 'carbon', [[[side * 48, 52, 0], .23, .57]])
    const web = outline([[-352, 0], [352, 0], [321, 50], [47, 83], [-245, 75]], 9)
    for (let window = -2; window <= 2; window++) web.holes.push(outline([[window * 101 - 39, 13], [window * 101 + 40, 13], [window * 101 + 21, 48], [window * 101 - 22, 48]], 5))
    spine.solid(extrude(web, 8, .4, 'x'), [side * 128, 141.1, 103])
    const ledge = makeSide('pedalRecess', '踏板盒凹槽边梁', 'Footwell channel', 'carbon', [[[side * 78, 106, 0], .14, .54]])
    ledge.solid(extrude(outline([[-196, 0], [196, 0], [196, 32], [171, 34], [150, 10], [-166, 10], [-178, 32], [-196, 32]], 3), 62, .6, 'x'), [side * 417, 141.3, 570])
    const pad = makeSide('toePlate', '踏板盒蜂窝托板', 'Heel rest insert', 'silver', [[[side * 78, 192, 0], .06, .47]])
    pad.solid(plate(123, 5, 229, 2), [side * 417, 155, 548])
    for (let bead = 0; bead < 8; bead++) pad.solid(plate(104, 2, 5, 1), [side * 417, 158, 459 + bead * 26], [0, 0, 0], 'dark')
  }
}

function spaceframe(make) {
  for (const side of [-1, 1]) for (const front of [true, false]) {
    const corner = `${front ? 'F' : 'R'}${side === 1 ? 'L' : 'R'}`
    const sign = front ? 1 : -1, width = front ? 415 : 407
    const base = front ? 195.1 : 182, top = front ? 396 : 520
    const stations = front ? [1598, 1711, 1824] : [805, 971, 1138]
    const crown = front ? 74 : 26, foot = front ? 12 : 0
    const point = (index, rise, inset = 0) => [side * (width + inset), rise, sign * stations[index]]
    const truss = (id, name, english, material, across, rise, depth) => make(`${id}_${corner}`, name, english, material,
      [[[side * across, rise, sign * depth], .1, .77]], { truss: { side, front } })
    for (const index of [0, 1, 2]) {
      const high = index === 1, center = high ? top : base + 15
      const node = truss(`trussNode${index}`, '铸铝桁架节点', 'Cast subframe junction', 'silver', 170, high ? 198 : 38, (index - 1) * 164)
      node.solid(plate(44, 30, 48, 8, [], 2), point(index, center, high ? crown : foot))
      node.solid(ring(10, 4, 5, 'x', 8), point(index, center, (high ? crown : foot) + 24), [0, 0, 0], 'gold')
    }
    for (const edge of [0, 2]) {
      const lower = point(edge, base + 30.7, foot), upper = point(1, top - 15.7, crown)
      upper[2] += sign * (edge - 1) * 12
      const run = upper[1] - lower[1]
      const cut = new Matrix4().makeShear(0, 0, (upper[0] - lower[0]) / run, (upper[2] - lower[2]) / run, 0, 0)
      const tube = truss(`trussTube${edge}`, '三角桁架斜管', 'Diagonal spaceframe tube', 'dark', 170, 107, (edge - 1) * 92)
      tube.solid(ring(11, 8, run, 'y', 20, .35).applyMatrix4(cut), lower.map((value, axis) => (value + upper[axis]) / 2))
    }
  }
}

export function structure({ part, insert }) {
  const make = (...args) => part(6, ...args)
  safetyCell(make)
  spaceframe(make)
  const bolts = []
  const floor = make('floor', '碳纤维蜂窝底板', 'Honeycomb floor', 'carbon', [[[0, -468, 0], .45, .8]], { shell: true, blockedBy: bolts })
  const perimeter = [[-442, -2140], [442, -2140], [459, -1700], [470, -955], [746, -774], [765, 782],
    [476, 978], [476, 1875], [711, 2050], [674, 2166], [-674, 2166], [-711, 2050], [-476, 1875],
    [-476, 978], [-765, 782], [-746, -774], [-470, -955], [-459, -1700]]
  const holes = []
  for (const side of [-1, 1]) {
    for (const along of [-1730, -950, -290, 332, 892, 1578, 1918]) {
      const bolt = make(`floorBolt${side}_${along}`, '底板沉头螺钉', 'Undertray countersunk fastener', 'steel', [[[0, -610, 0], 0, .38]], { fastener: true, mate: 'Screw' })
      bolt.solid(ring(5, 0, 15, 'y', 18), [side * 389, 131.3, along])
      bolt.solid(ring(10, 3.5, 4, 'y', 6), [side * 389, 121.5, along])
      holes.push([389 * side, -along, 5.41])
      bolts.push(bolt.id)
      insert(floor.id, bolt.id, [0, -1, 0], 15, 5.41, 5)
    }
    const sill = make(`sill${side}`, '单体壳侧梁', 'Monocoque side cell', 'carbon', [[[side * 295, 0, 0], .05, .25]], { shell: true })
    const cell = outline([[-49, -56], [49, -56], [49, 28], [26, 56], [-49, 56]], 14)
    cell.holes.push(outline([[-39, -45], [39, -45], [39, 24], [21, 45], [-39, 45]], 10))
    sill.solid(extrude(cell, 1480), [side * 705, 196.6, 0])
    for (let web = -3; web <= 3; web++) sill.solid(plate(87, 99, 6, 16), [side * 705, 196.6, web * 201], [0, 0, 0], 'steel')
    for (const front of [false, true]) {
      const key = `${front ? 'F' : 'R'}${side > 0 ? 'L' : 'R'}`
      const liner = make(`liner_${key}`, '轮拱曲面内衬', 'Wheelhouse liner', 'rubber', [[[side * 490, 0, 0], 0, .38]], { arch: { side, front }, shell: true })
      archLiner(liner, side, front)
    }
    const rail = make(`chassisRail${side}`, '纵向溃缩梁', 'Longitudinal crash rail', 'silver', [[[side * 125, 0, 0], .44, .84]])
    const railSection = outline([[-29, -27], [29, -27], [29, 27], [-29, 27]], 8)
    railSection.holes.push(outline([[-23, -21], [23, -21], [23, 21], [-23, 21]], 6))
    rail.solid(extrude(railSection, 870), [side * 415, 167.5, 1500])
    const rearRail = make(`aftRail${side}`, '后舱纵向管架', 'Aft tubular frame', 'dark', [[[side * 109, 0, 0], .54, .94]])
    rearRail.solid(beam([side * 407, 161, -1939], [side * 407, 161, -755], 20.4, 18, 13))
    rearRail.solid(beam([side * 407, 161, -1917], [side * 407, 398, -1917], 17, 12))
    rearRail.solid(beam([side * 407, 397, -1917], [side * 407, 177, -1650], 15, 12))
    const box = make(`crash${side}`, '前吸能盒', 'Front impact box', 'silver', [[[0, 89, 119], .47, .86]])
    box.solid(plate(75, 125, 314, 18, [], 4), [side * 292, 203, 1810])
    for (let index = 0; index < 4; index++) box.solid(plate(82, 129, 7, 15), [side * 292, 205, 1692 + index * 63], [0, 0, 0], 'steel')
    const tunnel = make(`venturi${side}`, '文丘里扩散槽', 'Venturi channel', 'carbon', [[[side * 50, -158, -326], .05, .45]])
    tunnel.solid(shell(10, 14, (across, along) => [side * lerp(454.9, 890, across), 131 + along ** 2 * 89, -1856 - along * 340], [0, -9, 0]))
    for (let index = 0; index <= 4; index++) tunnel.solid(extrude(outline([[-182, -7], [162, 82], [160, -5], [-180, -8]], 3), 9, 1, 'x'), [side * (459 + index * 106), 133, -2026])
    const bulkhead = make(`outerWall${side}`, '单体壳肩部隔框', 'Tub shoulder bulkhead', 'carbon', [[[side * 200, 0, 0], .27, .48]])
    bulkhead.solid(plate(118, 499, 149, 35, [], 6), [side * 595, 390.4, -653])
  }
  floor.solid(extrude(drilled(outline(perimeter.map(([across, along]) => [across, -along]), 35), holes), 16, 0, 'y', 18), [0, 132, 0])
  const bulkhead = make('firewall', '隔热防火墙', 'Rear firewall', 'carbon', [[[0, 335, -72], .47, .88]], { shell: true })
  const firewall = outline([[-601, 143.4], [85, 143.4], [85, 177], [127, 177], [127, 143.4], [601, 143.4],
    [601, 700], [560, 739.4], [-560, 739.4], [-601, 700]], 9)
  bulkhead.solid(extrude(firewall, 24, 3), [0, 0, -421])
  const front = make('frontBulkhead', '前舱防火墙', 'Forward bulkhead', 'carbon', [[[0, 300, 135], .36, .84]], { shell: true })
  front.solid(plate(1154, 521, 24, 45, [], 3), [0, 401, 922])
  const impact = make('bumperBeam', '前碰撞横梁', 'Bumper crossmember', 'dark', [[[0, 0, 386], .07, .33]])
  impact.solid(plate(1430, 104, 74, 30, [], 5), [0, 208, 2004.5])
  const rear = make('tailBeam', '后碰撞横梁', 'Aft crossmember', 'dark', [[[0, 0, -342], .1, .3]])
  rear.solid(plate(827, 93, 65, 23, [], 3), [0, 187, -1972])
}

function harness(make, side, middle, seatPath, padPath) {
  const buckle = make(`buckle${side}`, '铝合金四点快拆扣', 'Four-point cam lock', 'silver', [...padPath, [[0, 0, 98], 0, .21]])
  buckle.solid(ring(37, 0, 14), [middle, 324, -107])
  buckle.solid(ring(30, 0, 7), [middle, 324, -97], [0, 0, 0], 'dark')
  buckle.solid(plate(44, 17, 7, 6), [middle, 324, -91], [0, 0, -.35], 'red')
  for (const direction of [-1, 1]) {
    const suffix = `${side}_${direction}`
    const trim = make(`beltFrame${suffix}`, '头枕安全带穿孔护框', 'Shoulder belt eyelet', 'carbon', [...seatPath, [[0, 0, 54], .73, .95]])
    const rim = outline([[-41, -31], [41, -31], [41, 31], [-41, 31]], 10)
    rim.holes.push(outline([[-30, -20], [30, -20], [30, 20], [-30, 20]], 6))
    trim.solid(extrude(rim, 8, 1.3), [middle + direction * 76, 642, -235 - 426 * 122 / 589 + 5.9], [-.204, 0, 0])
    const shoulder = make(`shoulderBelt${suffix}`, '四点式肩带', 'Shoulder webbing', 'webbing', [...padPath, [[direction * 10, 0, 42], 0, .21]], { blockedBy: [buckle.id] })
    const strap = (unit, progress) => [middle + direction * (28 + 48 * progress + (unit - .5) * 43),
      361.2 + progress * 280.8, -112 - 154 * progress - 38 * Math.sin(Math.PI * progress)]
    shoulder.solid(shell(3, 24, strap, [0, 0, -4]))
    shoulder.solid(plate(44, 9, 52, 4), [middle + direction * 76, 642, -291], [0, 0, 0], 'dark')
    for (const progress of [.61, .68]) {
      shoulder.solid(plate(51, 7, 8, 2), strap(.5, progress), [-.42, 0, -.16 * direction], 'silver')
    }
    const lap = make(`lapBelt${suffix}`, '四点式腰带', 'Lap webbing', 'webbing', [...padPath, [[0, 0, 30], 0, .2], [[-direction * 15, 0, 0], .065, .12], [[0, 23, 0], .12, .21]], { blockedBy: [buckle.id] })
    lap.solid(shell(2, 14, (unit, progress) => [middle + direction * (37 + 106 * progress),
      317 - progress * 14 + (unit - .5) * 36, -106 + progress * 37], [0, 0, -4]))
    lap.solid(plate(12, 37, 10, 3), [middle + direction * 128, 306, -79], [0, 0, 0], 'silver')
    lap.solid(plate(18, 13, 14, 3), [middle + direction * 149, 303, -73], [0, 0, 0], 'steel')
  }
}

export function cockpit({ part }) {
  const make = (...args) => part(7, ...args)
  for (const side of [-1, 1]) {
    const middle = side * 363
    const seatPath = [[[side * 140, 84, 0], .76, .97]]
    const padPath = [[[0, 18, 87], .02, .22], [[side * 758, 283, 0], .22, .55]]
    const base = make(`seat${side}`, '碳纤维桶椅', 'Carbon bucket seat', 'carbon', seatPath, { shell: true, blockedBy: [`backPad${side}`, `beltFrame${side}_1`, `beltFrame${side}_-1`] })
    base.solid(plate(434, 39, 497, 17, [], 6), [middle, 204, -20])
    const back = (low, high, left, right) => base.solid(shell(24, Math.ceil((high - low) / 26), (across, rise) => {
      const height = lerp(low, high, rise), along = (height - 216) / 589
      const width = 218 + 33 * Math.sin(along * Math.PI) - 73 * along ** 6
      const lateral = lerp(left ?? -width, right ?? width, across)
      return [middle + lateral, height, -235 - along * 122 + 25 * (lateral / width) ** 4 * (1 - along ** 3)]
    }, [0, 0, -16]))
    back(216, 621); back(663, 805)
    back(621, 663, null, -107); back(621, 663, -45, 45); back(621, 663, 107, null)
    const pads = make(`seatPad${side}`, '麂皮椅面与侧翼', 'Bolstered seat cushion', 'leather', padPath, { blockedBy: [-1, 1].flatMap(direction => [`shoulderBelt${side}_${direction}`, `lapBelt${side}_${direction}`]) })
    harness(make, side, middle, seatPath, padPath)
    pads.solid(plate(364, 58, 403, 27, [], 9), [middle, 253, 14])
    for (const direction of [-1, 1]) {
      pads.solid(plate(51, 109, 391, 25, [], 8), [middle + direction * 184, 278.5, 16])
      pads.solid(pipe([[middle + direction * 157, 332, -169], [middle + direction * 157, 333, 15], [middle + direction * 157, 324, 201]], 2, 15, 6), [0, 0, 0], [0, 0, 0], 'gold')
    }
    const backrest = make(`backPad${side}`, '肩部支撑垫', 'Seat back and head restraint', 'leather', [[[0, 15, 155], .56, .72], [[side * 321, 288, 42], .72, .95]], { blockedBy: [`seatPad${side}`] })
    for (let index = 0; index < 5; index++) {
      const rise = [104, 204, 304, 370, 519][index]
      backrest.solid(plate(index === 4 ? 195 : 247, index === 3 ? 28 : 94, 42, index === 3 ? 8 : 24, [], 5), [middle, 216 + rise, -235 - rise * 122 / 589 + 24], [-.204, 0, 0])
    }
    for (const direction of [-1, 1]) {
      const slidePath = [[[side * 154, 0, direction * 174], .71, .98]]
      const rack = make(`railRack${side}_${direction}`, '滑轨调节齿板', 'Slider locking rack', 'silver', [...slidePath, [[direction * 41, 0, 0], .4, .67]])
      const slide = make(`seatRail${side}_${direction}`, '座椅滑轨', 'Seat slider', 'steel', slidePath, { blockedBy: [rack.id] })
      slide.solid(plate(44, 43.6, 462, 9, [], 3), [middle + direction * 151, 162.4, -20])
      slide.solid(plate(50, 14, 437, 4), [middle + direction * 151, 176.6, -20], [0, 0, 0], 'silver')
      const lateral = middle + direction * 177
      rack.solid(plate(6, 9, 334, 2), [lateral, 157, -20])
      for (let tooth = -8; tooth <= 8; tooth++) rack.solid(plate(6, 6, 10, 1), [lateral, 164.5, -20 + 19 * tooth])
    }
  }
  const consolePart = make('console', '中控仪表隧道', 'Centre console', 'carbon', [[[0, 158, 0], .41, .73]], { blockedBy: ['gearIsland', ...Array.from({ length: 6 }, (_, index) => `switch${index}`)] })
  consolePart.solid(plate(177, 220, 840, 29, [], 6), [0, 250.5, 159])
  const stack = (id, name, english, finish, travel, blockedBy = []) => make(id, name, english, finish, [[[0, travel, 0], .04, .45]], { blockedBy })
  const island = stack('gearIsland', '换挡中控岛', 'Selector island', 'carbon', 242, ['gearGate', 'startBezel'])
  island.solid(plate(142, 15, 207, 7, [], 2), [0, 368.6, -116])
  const gate = stack('gearGate', '换挡座圈', 'Selector gate', 'silver', 276, ['gearLever'])
  gate.solid(ring(34, 0, 9, 'y'), [0, 381.2, -154])
  const lever = stack('gearLever', '碳纤换挡拨杆', 'Sequential selector', 'carbon', 319)
  lever.solid(ring(16, 0, 14, 'y'), [0, 393.5, -154])
  lever.solid(beam([0, 396, -154], [0, 461, -129], 14))
  lever.solid(plate(43, 52, 43, 18, [], 6), [0, 468, -126], [.27, 0, 0])
  lever.solid(plate(31, 7, 28, 3), [0, 493, -120], [.27, 0, 0], 'gold')
  const bezel = stack('startBezel', '启动键防误触圈', 'Ignition guard', 'silver', 276, ['startButton'])
  bezel.solid(ring(25, 19, 9, 'y'), [0, 381.2, -50])
  stack('startButton', '发动机启动键', 'Engine start', 'red', 317).solid(ring(18, 0, 12, 'y'), [0, 382.65, -50])
  for (let index = 0; index < 6; index++) {
    const key = make(`switch${index}`, '中控旋钮', 'Console selector', index === 0 ? 'gold' : 'silver', [[[0, 255 + index * 13, 0], .06, .46]])
    key.solid(ring(21, 8, 14, 'y', 24), [0, 368, 34 + index * 71])
  }
  const dash = make('dash', '仪表台横梁', 'Cockpit fascia', 'leather', [[[0, 226, 191], .32, .61]], { shell: true })
  dash.solid(plate(1325, 117, 226, 43, [], 12), [0, 610, 796])
  dash.solid(plate(1303, 9, 17, 3), [0, 604, 682], [0, 0, 0], 'silver')
  for (const across of [-570, -92, 92, 570]) {
    const duct = (id, name, english, finish, travel) => make(`${id}${across}`, name, english, finish,
      [[[0, 226, 191], .32, .61], [[0, 0, -travel], .02, .24]])
    const bezel = duct('ventRing', '空调出风口饰圈', 'Vent bezel', 'silver', 54)
    bezel.solid(ring(25, 20, 12), [across, 636, 676.5])
    const louver = duct('airVent', '可调百叶风口', 'Air vent register', 'dark', 84)
    louver.solid(ring(19.4, 0, 3), [across, 636, 680.6])
    for (let index = -2; index <= 2; index++) louver.solid(plate(35 - 3 * index ** 2, 2, 8, .8), [across, 636 + 6 * index, 675.5], [.2, 0, 0], 'steel')
    dash.blockedBy.push(bezel.id); bezel.blockedBy.push(louver.id)
  }
  const hood = make('cluster', '液晶仪表罩', 'Instrument cowl', 'carbon', [[[0, 363, 81], .08, .4]])
  hood.solid(plate(347, 122, 131, 44, [], 9), [363, 730, 754])
  hood.solid(plate(290, 89, 5, 21, [], 1), [363, 722, 688], [0, 0, 0], 'glass')
  const column = make('column', '转向柱', 'Steering column', 'dark', [[[0, 0, -114], .17, .43]], { blockedBy: ['quickRelease', 'paddle1', 'paddle-1'] })
  column.solid(ring(33, 0, 128), [363, 646, 617.75])
  const steeringPose = (frame, state) => { frame.position.set(363, 646, 494); frame.rotation.z = -state.steeringAngle }
  const rotor = { pose: steeringPose, mate: 'Revolute', axis: [0, 0, 1], drives: ['column', 'rack'] }
  const hub = make('quickRelease', '转向快拆毂', 'Quick-release hub', 'gold', [[[0, 0, -166], .12, .39]], { ...rotor, blockedBy: ['steeringWheel'] })
  hub.solid(ring(31, 15, 36), [0, 0, 41], [0, 0, 0], 'steel')
  hub.solid(ring(38, 31, 18), [0, 0, 34])
  for (let tooth = 0; tooth < 20; tooth++) {
    const angle = tooth * tau / 20
    hub.solid(plate(3, 4, 14, 1), [38 * Math.sin(angle), 38 * Math.cos(angle), 34], [0, 0, -angle])
  }
  const steering = make('steeringWheel', '平底碳纤赛车方向盘', 'Flat-bottom steering wheel', 'carbon', [[[0, 0, -210], .1, .39]], {
    ...rotor, drives: [...rotor.drives, 'quickRelease'], blockedBy: ['manettino', 'traction', 'diffDial', 'shiftBar'] })
  steering.solid(pipe(Array.from({ length: 32 }, (_, index) => [152 * Math.cos(tau * index / 32), Math.max(-109, 148 * Math.sin(tau * index / 32)), 0]), 16, 72, 10, true))
  steering.solid(plate(113, 84, 45, 21, [], 5), [0, 0, 0], [0, 0, 0], 'carbon')
  steering.solid(ring(22, 0, 6), [0, 7, -23], [0, 0, 0], 'gold')
  steering.solid(plate(43, 81, 24, 13, [], 3), [0, -71, 0])
  const accessory = (id, name, english, finish, extra) => make(id, name, english, finish,
    [[[0, 0, -210], .1, .39], [[0, 0, -extra], 0, .25]], { pose: steeringPose, drives: [...steering.drives, steering.id] })
  for (const [id, name, english, finish, across, rise, depth] of [
    ['manettino', '驾驶模式旋钮', 'Manettino', 'red', 0, -66, 12], ['traction', '牵引力旋钮', 'Traction control', 'cobalt', 86, 0, 14],
    ['diffDial', '差速器旋钮', 'Differential dial', 'gold', -86, 0, 14]]) {
    const dial = accessory(id, name, english, finish, 58)
    dial.solid(ring(19, 0, 4, 'z', 32), [across, rise, -depth - 2.6], [0, 0, 0], 'silver')
    dial.solid(ring(15, 0, 11, 'z', 16), [across, rise, -depth - 10])
    dial.solid(plate(4, 19, 2, 1), [across, rise + 3, -depth - 16], [0, 0, .28], 'lamp')
  }
  const bar = accessory('shiftBar', '换挡指示灯板', 'Shift LED rail', 'dark', 82)
  bar.solid(plate(138, 19, 6, 8), [0, 138, -19.65])
  for (let index = 0; index < 11; index++) {
    const diode = bar.solid(plate(9, 9, 3, 4), [(index - 5) * 12, 138, -23.5], [0, 0, 0], index < 5 ? 'signal' : index < 8 ? 'amber' : 'red')
    diode.userData.shiftIndex = index
  }
  for (const side of [1, -1]) {
    steering.solid(beam([side * 49, 0, 0], [side * 142, 0, 0], 14), [0, 0, 0], [0, 0, 0], 'silver')
    const paddle = make(`paddle${side}`, '碳纤维换挡拨片', 'Shift paddle', 'carbon', [[[side * 121, 0, 0], .03, .29]])
    const blade = outline([[-12, -81], [11, -73], [18, 26], [8, 91], [-15, 84], [-9, 15]], 7)
    paddle.solid(extrude(drilled(blade, [[0, 47, 5], [0, 64, 5]]), 8, 1.5), [363 + side * 109, 646, 567])
    paddle.solid(beam([363 + side * 33.6, 646, 567], [363 + side * 108, 646, 567], 6), [0, 0, 0], [0, 0, 0], 'silver')
  }
  for (const index of [-1, 0, 1]) {
    const pedal = make(`pedal${index}`, ['加速踏板', '制动踏板', '离合踏板'][index + 1], 'Milled pedal', 'silver', [[[0, 0, -148], .3, .72]])
    pedal.solid(plate(61, 107, 14, 12, [], 3), [363 + index * 98, 253, 765], [-.24, 0, 0])
    pedal.solid(beam([363 + index * 98, 253, 767], [363 + index * 98, 335, 903], 11), [0, 0, 0], [0, 0, 0], 'steel')
  }
}
