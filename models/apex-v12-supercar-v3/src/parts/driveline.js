import { gearPairs, smooth } from '../kin.js'
import { beam, drilled, extrude, halfPi, outline, plate, revolved, ring, shell, tau } from '../geometry.js'

function gearProfile(teeth, hand) {
  const pitch = teeth * 1.5, points = []
  for (let tooth = 0; tooth < teeth; tooth++) {
    for (const [fraction, offset] of [[-.46, -3.6], [-.29, -2.8], [-.21, 0], [-.1, 2.65], [.1, 2.65], [.21, 0], [.29, -2.8], [.46, -3.6]]) {
      const angle = (tooth + fraction) * tau / teeth
      points.push([(pitch + offset) * Math.cos(angle), (pitch + offset) * Math.sin(angle)])
    }
  }
  const gear = extrude(drilled(outline(points), [[0, 0, 14.38]]), 26, 0, 'z', 28)
  const vertices = gear.attributes.position
  for (let index = 0; index < vertices.count; index++) {
    const across = vertices.getX(index), rise = vertices.getY(index)
    if (Math.hypot(across, rise) < 15) continue
    const angle = hand * vertices.getZ(index) * .09 / pitch
    vertices.setXY(index, across * Math.cos(angle) - rise * Math.sin(angle), across * Math.sin(angle) + rise * Math.cos(angle))
  }
  gear.computeVertexNormals()
  return gear
}

function bellhousing(make) {
  const bell = make('bellhousing', '放射筋钟形离合器罩', 'Clutch bellhousing', 'silver', [[[0, 0, 355], 0, .3]], { shell: true })
  bell.solid(revolved([[88, -30], [92, -30], [94, -20], [96, 6], [97, 19], [97, 28], [92, 28], [90, 17], [88, -22], [88, -30]], 'z', 64), [0, 305, -1239])
  for (let index = 0; index < 16; index++) {
    const angle = index * tau / 16, radial = (radius, depth) => [radius * Math.cos(angle), 305 + radius * Math.sin(angle), depth]
    if (Math.sin(angle) < -.8) continue
    bell.solid(beam(radial(92, -1265), radial(98, -1214), 3.5, 8))
    const ear = radial(105.5, -1216)
    bell.solid(ring(9, 4.4, 10, 'z', 18), ear)
    const stud = make(`bellBolt${index}`, '钟形罩法兰螺栓', 'Bellhousing flange bolt', 'steel', [[[0, 0, 423], 0, .23]], { fastener: true, mate: 'Screw' })
    stud.solid(ring(4, 0, 14, 'z', 16), ear)
    stud.solid(ring(7, 2.5, 5, 'z', 6), radial(105.5, -1207.9))
    bell.blockedBy.push(stud.id)
  }
  for (const [index, radius] of [37, 58, 78].entries()) {
    const plate = make(`clutchHub${index}`, '双离合器压盘毂', 'Twin clutch pressure hub', 'steel', [[[0, 0, 56 - index * 8], .12, .34]], { mate: 'Revolute', drives: ['crank', 'clutch'],
      pose(frame, state) { frame.position.set(0, 305, -1266); frame.rotation.z = state.crank } })
    plate.solid(ring(radius, radius - 20, 5, 'z', 40))
  }
}

function selectorTrain(make, driven, rotation) {
  const guideX = [-117, 0, 117]
  for (const [index, across] of guideX.entries()) {
    const guide = make(`selectorRail${index}`, '拨叉导轨轴', 'Selector guide rail', 'steel', [[[0, 186, 0], .38, .55], [[0, 0, -228], .57, .79]])
    guide.solid(ring(5, 0, 402, 'z', 20), [across, 417, -1657])
    for (const end of [-1, 1]) {
      const seat = make(`railSeat${index}_${end}`, '拨叉轴开口座', 'Selector rail shoe', 'gold', [[[0, 292, 0], .32, .54], [[0, 0, end * 78], .55, .74]])
      seat.solid(plate(25, 8, 17, 3), [across, 426, -1657 + 191 * end])
      guide.blockedBy.push(seat.id)
    }
  }
  for (const [index, [side, gap, rail]] of [[-1, 0, 0], [1, 1, 2], [-1, 3, 1], [1, 5, 2]].entries()) {
    const depth = -1517 - 56 * gap, across = 60 * side
    const path = (spread, height) => [[[side * 72, 0, 0], .65, .83], [[0, height, (2.5 - gap) * 40 + spread], .84, 1]]
    const options = { mate: 'Revolute', drives: driven, blockedBy: [side < 0 ? 'inputShaft' : 'outputShaft'],
      pose: rotation([across, 320, depth], state => side < 0 ? state.crank : state.gears[state.gear - 1].output) }
    const sleeve = make(`sleeve${index}`, '花键结合套', 'Synchronizer sliding sleeve', 'steel', path(0, 0), options)
    sleeve.solid(ring(27, 14.4, 9, 'z', 36))
    for (let tooth = 0; tooth < 24; tooth++) {
      const angle = tooth * tau / 24
      sleeve.solid(plate(3, 5, 8, 1), [-27 * Math.sin(angle), 27 * Math.cos(angle), 0], [0, 0, angle])
    }
    for (const edge of [-1, 1]) {
      const blocker = make(`synchro${index}_${edge}`, '铜质同步器齿环', 'Bronze synchronizer ring', 'gold', path(edge * 11, 0), options)
      blocker.solid(ring(31, 14.4, 3, 'z', 36, .45), [0, 0, edge * 6.4])
    }
    const fork = make(`shiftFork${index}`, '换挡拨叉', 'Milled shift fork', 'silver', [[[0, 124, 0], .55, .63], [[side * 62, 0, (2.5 - gap) * 21], .67, .89]], { blockedBy: [`selectorRail${rail}`] })
    const arc = []
    for (let step = 0; step <= 24; step++) {
      const angle = step * Math.PI / 24
      arc.push([38 * Math.cos(angle), 38 * Math.sin(angle)])
      arc.unshift([30.4 * Math.cos(angle), 30.4 * Math.sin(angle)])
    }
    fork.solid(extrude(outline(arc), 7), [across, 320, depth])
    fork.solid(extrude(outline([[-8, 36], [8, 36], [guideX[rail] - across + 10, 91.5], [guideX[rail] - across - 10, 91.5]], 3), 7, .4), [across, 320, depth])
  }
}

function differential(make, driven) {
  const lift = [[0, 108, 65], .45, .64]
  const carrier = { drives: [...driven, 'outputShaft'], mate: 'Revolute', pose(frame, state) {
    frame.position.set(0, 350, -1350)
    frame.rotation.x = state.wheelAngle
  } }
  const cage = make('differential', '限滑差速器行星架', 'Open planetary carrier', 'steel', [lift], carrier)
  cage.solid(ring(22, 17.4, 150, 'x', 48))
  cage.solid(ring(69, 63, 19, 'x', 56))
  for (const side of [-1, 1]) {
    const rim = [], windows = [[0, 0, 21]]
    for (let segment = 0; segment < 64; segment++) rim.push([69 * Math.cos(segment * tau / 64), 69 * Math.sin(segment * tau / 64)])
    for (let slot = 0; slot < 8; slot++) {
      const angle = (slot + .5) * tau / 8
      windows.push([44 * Math.cos(angle), 44 * Math.sin(angle), 12])
    }
    cage.solid(extrude(drilled(outline(rim), windows), 12, 0, 'x', 10), [side * 57, 0, 0])
    cage.solid(ring(35, 21, 10, 'x', 36), [side * 67, 0, 0], [0, 0, 0], 'silver')
    const bevel = [[21, 19], [29, 19], [48, 38], [48, 43], [26, 43], [26, 52], [21, 52], [21, 19]]
    cage.solid(revolved(bevel.map(([radius, axial]) => [radius, side * axial]), 'x', 40), [0, 0, 0], [0, 0, 0], 'dark')
    for (let tooth = 0; tooth < 24; tooth++) {
      const angle = tooth * tau / 24
      const pitch = (width, radius) => [side * width, radius * Math.cos(angle), radius * Math.sin(angle)]
      cage.solid(beam(pitch(19, 29), pitch(38, 48), 2.4, 5), [0, 0, 0], [0, 0, 0], 'silver')
    }
  }
  for (let spoke = 0; spoke < 4; spoke++) {
    const angle = spoke * tau / 4
    const at = radius => [0, radius * Math.cos(angle), radius * Math.sin(angle)]
    cage.solid(plate(107, 9, 18, 4, [], 1.5), at(63.5), [angle, 0, 0])
    cage.solid(ring(7, 0, 44, 'y', 16), at(42), [angle, 0, 0], 'silver')
    cage.solid(revolved([[6, 30], [12, 30], [24, 43], [24, 47], [6, 47], [6, 30]], 'y', 24), [0, 0, 0], [angle, 0, 0], 'gold')
  }
  const crown = make('finalDriveRing', '主减速从动大齿轮', 'Final drive crown gear', 'gold', [lift, [[189, 0, 0], .68, .91]],
    { ...carrier, drives: [...carrier.drives, cage.id], teeth: 48 })
  const teeth = []
  for (let tooth = 0; tooth < crown.teeth; tooth++) for (const [offset, radius] of [[-.44, 75], [-.19, 80], [.19, 80], [.44, 75]]) {
    const angle = (tooth + offset) * tau / crown.teeth
    teeth.push([radius * Math.cos(angle), radius * Math.sin(angle)])
  }
  crown.solid(extrude(drilled(outline(teeth), [[0, 0, 69.6]]), 16, 0, 'x', 40))
  cage.blockedBy.push(crown.id)
}

export function driveline({ part, insert }) {
  const make = (...args) => part(1, ...args)
  const sources = ['crank', 'flywheel']
  const driven = [...sources, 'clutch', 'inputShaft']
  const rotation = (center, selector) => (frame, state) => { frame.position.set(...center); frame.rotation.z = selector(state) }
  bellhousing(make)
  selectorTrain(make, driven, rotation)
  const clutch = make('clutch', '湿式双离合器', 'Twin clutch basket', 'steel', [[[0, 0, 203], .05, .28]],
    { drives: sources, mate: 'Revolute', pose: rotation([0, 305, -1231], state => state.crank) })
  clutch.solid(ring(85, 0, 28, 'z', 52))
  for (let index = 0; index < 3; index++) {
    const item = make(`pressure_${index}`, '离合器摩擦片', 'Clutch friction plate', index % 2 ? 'silver' : 'gold', [[[0, 0, 150 - index * 43], .08, .29]],
      { mate: 'Revolute', drives: [...sources, 'clutch'], pose: rotation([0, 305, -1248 - 6 * index], state => state.crank) })
    item.solid(ring(83, 20, 5.3, 'z', 44))
  }
  differential(make, driven)
  const cradle = make('gearCradle', '齿轮箱下壳', 'Transaxle cradle', 'silver', [[[0, -178, 0], .32, .55]], { shell: true })
  const cradleProfile = [[-59, 141], [59, 141], [105, 158], [156, 179], [177, 203], [177, 207], [-177, 207], [-177, 203], [-156, 179], [-105, 158]]
  cradle.solid(extrude(outline(cradleProfile, 7), 216, .4), [0, 0, -1331])
  cradle.solid(extrude(outline([[-175, 207], [-150, 187], [-114, 178], [114, 178], [150, 187], [175, 207]], 6), 439, .5), [0, 0, -1659])
  const valve = make('mechatronics', '机电液压控制阀体', 'Mechatronic valve body', 'dark', [[[0, -309, 0], .14, .42]])
  valve.solid(plate(209, 28, 372, 11, [], 3), [0, 163, -1652])
  for (let fin = -6; fin <= 6; fin++) valve.solid(plate(5, 10, 354, 2), [fin * 15, 146, -1652], [0, 0, 0], 'steel')
  for (let index = 0; index < 7; index++) {
    const solenoid = make(`solenoid${index}`, '换挡压力电磁阀', 'Shift pressure solenoid', 'steel', [[[197, 0, 0], 0, .24], [[0, -334, 0], .24, .56]])
    solenoid.solid(ring(13, 0, 36, 'x', 20), [123, 162, -1500 - index * 51])
    solenoid.solid(ring(11, 3, 6, 'x', 8), [143, 162, -1500 - index * 51], [0, 0, 0], 'gold')
    valve.blockedBy.push(solenoid.id)
  }
  cradle.solid(plate(116, 8, 19, 3), [0, 211.5, -1279])
  for (const side of [-1, 1]) {
    const suffix = side === 1 ? 'RL' : 'RR'
    const axlePose = (frame, state) => {
      const span = 514 + state.suspension.lower[0] - 714
      frame.position.set(side * 118, 350, -1350)
      frame.rotation.set(state.wheelAngle, 0, side * Math.atan2(state.bump, span), 'ZXY')
      frame.scale.x = Math.hypot(state.bump, span) / 514
    }
    const axle = make(`axle_${suffix}`, '等速传动半轴', 'CV half shaft', 'steel', [[[side * 255, 0, 0], 0, .28]],
      { mate: 'Revolute', drives: [...driven, 'outputShaft', 'differential'], pose: axlePose })
    axle.solid(ring(15, 0, 513, 'x', 32), [side * 257, 0, 0])
    for (const [key, center] of [['inner', 118], ['outer', 632]]) {
      const inner = key === 'inner'
      const cv = make(`${key}Cv_${suffix}`, '等速万向节与短轴', 'CV joint and stub shaft', 'rubber',
        [[[side * (inner ? 85 : 820), 0, 0], 0, .44], [[0, 0, inner ? 152 : 0], .44, .68]], { drives: [axle.id, ...axle.drives], mate: 'Revolute', pose(frame, state) {
          frame.position.set(side * (inner ? 0 : state.suspension.lower[0] - 714), 350 + (inner ? 0 : state.bump), -1350)
          frame.rotation.x = state.wheelAngle
        } })
      cv.solid(ring(27, 19.5, 72, 'x', 32), [side * center, 0, 0])
      cv.solid(ring(17, 0, inner ? 117.4 : 124, 'x', 32), [side * (inner ? 59 : 694.2), 0, 0], [0, 0, 0], 'steel')
      cv.solid(ring(24, 16, 31, 'x', 28), [side * (center + (inner ? -20 : 20)), 0, 0], [0, 0, 0], 'steel')
      for (let ridge = -2; ridge <= 2; ridge++) cv.solid(ring(35 - Math.abs(ridge) * 2, 26, 8, 'x', 24), [side * center + ridge * 13, 0, 0])
      if (inner) insert('differential', cv.id, [side, 0, 0], 74.7, 17.4, 17)
    }
    const post = make(`diffPost_${suffix}`, '差速器托座', 'Differential mount', 'silver', [[[0, -127, 0], .34, .57]])
    post.solid(plate(42, 72, 65, 5, [], 2), [side * 46, 244.6, -1350])
    const wall = make(`gearWall_${side}`, '变速箱侧壳', 'Transaxle side housing', 'silver', [[[side * 258, 0, 0], .08, .35]], { shell: true })
    const wallPoint = (rise, length, offset = 0) => [side * (169.5 + Math.sin(Math.PI * rise) * (20 + 9 * Math.sin(Math.PI * length)) + offset), 208 + 222 * rise, -1871 + 428 * length]
    wall.solid(shell(20, 18, (rise, length) => wallPoint(rise, length), [side * 9, 0, 0]))
    for (let index = 0; index < 9; index++) wall.solid(shell(16, 1, (rise, span) => wallPoint(rise, .025 + index * .118 + span * .012, 8), [side * 10, 0, 0]))
    for (let index = 1; index <= 5; index++) wall.solid(shell(1, 12, (span, length) => wallPoint(index / 6 + span * .018, length, 8), [side * 7, 0, 0]))
  }
  const bolts = []
  const lid = make('gearLid', '变速箱上盖', 'Transaxle cover', 'dark', [[[0, 315, 0], .06, .32]], { shell: true, blockedBy: bolts })
  const holes = []
  for (const side of [1, -1]) for (const along of [-188, -64, 64, 188]) {
    const bolt = make(`gearBolt_${side}_${along}`, 'M8 箱盖螺钉', 'M8 gearbox fastener', 'gold', [[[0, 399, 0], 0, .27]], { fastener: true, mate: 'Screw' })
    holes.push([160 * side, -along, 4.38])
    bolt.solid(ring(4, 0, 15, 'y', 18), [side * 160, 435, -1657 + along])
    bolt.solid(ring(7, 2.5, 6, 'y', 6), [side * 160, 445.8, -1657 + along])
    bolts.push(bolt.id)
    insert('gearLid', bolt.id, [0, 1, 0], 12, 4.38, 4)
  }
  lid.solid(plate(358, 428, 12, 18, holes).rotateX(-Math.PI / 2), [0, 436.5, -1657])
  const crown = (across, along) => [(across - .5) * 289, 442 + 23 * Math.sin(across * Math.PI) * Math.sin(along * Math.PI), -1857 + along * 400]
  lid.solid(shell(16, 16, crown, [0, -5, 0]), [0, 0, 0], [0, 0, 0], 'silver')
  for (let fin = 1; fin < 12; fin++) lid.solid(shell(1, 18, (span, along) => crown(fin / 12 + span * .014, along), [0, 8, 0]), [0, 0, 0], [0, 0, 0], 'steel')
  for (const end of [-1, 1]) {
    const platePart = make(`endPlate${end}`, '双轴端面轴承座', 'Double bearing plate', 'silver', amount =>
      [0, end > 0 ? 246 * smooth(amount, .68, .86) : 0, end * (end > 0 ? 24 : 928) * smooth(amount, end > 0 ? .61 : .12, end > 0 ? .68 : .56)], { shell: true })
    const outlinePoints = [[-168, -44], [-142, -93], [-88, -110], [83, -110], [131, -101], [168, -49], [168, 49], [119, 108], [-113, 108], [-168, 48]]
    const profile = drilled(outline(outlinePoints, 21), [[-60, 1.5, 14.4], [60, 1.5, 14.4]])
    if (end < 0) for (const side of [-1, 1]) for (const [slot, [width, rise]] of [[144, -35], [144, 35], [68, -89], [68, 89]].entries()) {
      drilled(profile, [[side * width, rise, 4.4]])
      const bolt = make(`tailBolt${slot}_${side}`, '尾盖法兰螺栓', 'Tail cover bolt', 'steel', [[[0, 0, -1028], .05, .54]], { fastener: true, mate: 'Screw' })
      bolt.solid(ring(4, 0, 14, 'z', 16), [side * width, 318.5 + rise, -1866.4])
      bolt.solid(ring(7, 2, 5, 'z', 6), [side * width, 318.5 + rise, -1876], [0, 0, 0], 'gold')
      platePart.blockedBy.push(bolt.id)
      insert(platePart.id, bolt.id, [0, 0, -1], 14, 4.4, 4)
    }
    platePart.solid(extrude(profile, 14, 0, 'z', 18), [0, 318.5, -1657 + end * 209])
    for (const side of [-1, 1]) {
      platePart.solid(ring(35, 15, 9, 'z', 36), [60 * side, 320, -1657 + end * 220])
      for (const direction of [-1, 1]) platePart.solid(beam([side * 76, 320 + direction * 24, -1657 + end * 216], [side * 124, 320 + direction * 76, -1657 + end * 216], 4, 8))
    }
  }
  for (const [axis, side] of [['inputShaft', -1], ['outputShaft', 1]]) {
    const input = side < 0
    const shaft = make(axis, input ? 'DCT 输入轴' : 'DCT 输出轴', input ? 'Primary gear shaft' : 'Countershaft', 'steel', [[[0, 0, -690], .25, .62]], {
      drives: input ? [...sources, 'clutch'] : driven, mate: 'Revolute', blockedBy: ['endPlate-1'],
      pose: rotation([side * 60, 320, -1657], state => input ? state.crank : state.gears[state.gear - 1].output) })
    shaft.solid(ring(14, 0, 448, 'z', 36))
    for (const [index, pair] of gearPairs.entries()) {
      const item = make(`gear${index}_${axis}`, `${index + 1} 挡${input ? '主动' : '从动'}轮`, `${index + 1} ${input ? 'drive' : 'driven'} gear`, input ? 'gold' : 'silver',
        [[[side * 72, 0, 0], .65, .83], [[0, 0, (3 - index) * 40], .84, 1]],
        { drives: input ? driven : [...driven, `gear${index}_inputShaft`], blockedBy: [axis], mate: 'Revolute', teeth: pair[input ? 0 : 1],
          pose: rotation([side * 60, 320, -1489 - index * 56], state => input ? state.gears[index].input : state.gears[index].output + state.gears[index].phase) })
      item.solid(gearProfile(item.teeth, side))
      item.solid(ring(21, 14.38, 39, 'z', 32), [0, 0, 0], [0, 0, 0], 'steel')
      insert(item.id, axis, [0, 0, -1], 429 - 56 * index, 14.38, 14)
    }
  }
}
