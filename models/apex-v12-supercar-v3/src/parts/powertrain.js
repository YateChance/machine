import { auxiliaries, bankRotation, bankVector, crankHeight, crankRadius, crankPhases, cylinderCenters, rodLength, smooth } from '../kin.js'
import { add, beam, drilled, extrude, halfPi, outline, pipe, plate, revolved, ring, scale, tau } from '../geometry.js'

const springWire = pipe(Array.from({ length: 81 }, (_, step) => [8 * Math.cos(step * tau / 16), 21 * step / 80, 8 * Math.sin(step * tau / 16)]), 1.35, 96, 6)
const stations = Array.from({ length: 6 }, (_, row) => 275 - row * 110)

function beltProfile(wheels, thickness) {
  const contour = extra => {
    const points = []
    for (let index = 0; index < 128; index++) {
      const angle = index * tau / 128, dx = Math.cos(angle), dy = Math.sin(angle)
      const support = ([across, rise, radius]) => across * dx + rise * dy + radius
      const [across, rise, radius] = wheels.reduce((best, wheel) => support(wheel) > support(best) ? wheel : best)
      points.push([across + (radius + extra) * dx, rise + (radius + extra) * dy])
    }
    return outline(points)
  }
  const shell = contour(thickness + .7)
  shell.holes.push(contour(.7))
  return shell
}

function accessoryDrive(make) {
  const clearance = distance => [[[0, 0, distance], 0, .14]]
  const belt = make('accessoryBelt', '多楔附件皮带', 'Poly-V accessory belt', 'rubber', clearance(360))
  belt.solid(extrude(beltProfile(auxiliaries.map(row => row.slice(3)), 4), 8), [0, 0, -445])
  const timingBand = make('timingBelt', '闭合正时齿带', 'Camshaft timing belt', 'rubber', clearance(250))
  const timingCenters = [[0, 305, 32]]
  for (const side of [-1, 1]) for (const across of [-25, 25]) {
    const point = bankVector(side, across, 296)
    timingCenters.push([point[0], point[1] + crankHeight, 24])
  }
  timingBand.solid(extrude(beltProfile(timingCenters, 4), 5), [0, 0, -472])
  for (const [id, name, english, across, rise, radius] of auxiliaries) {
    const drive = id === 'balancer', center = [across, rise, -445]
    const pulley = make(id, name, english, drive ? 'steel' : 'dark', clearance(329), { mate: 'Revolute', axis: [0, 0, 1],
      blockedBy: ['accessoryBelt'], drives: drive ? ['crank'] : ['crank', 'balancer', 'accessoryBelt'],
      pose(frame, state) { frame.position.set(...center); frame.rotation.z = state.pulleyAngles[id] } })
    pulley.solid(ring(radius, 0, 10, 'z', 36))
    pulley.solid(ring(radius - 2, radius - 5, 2, 'z', 32), [0, 0, 5], [0, 0, 0], 'silver')
    pulley.solid(ring(8, 3, 5, 'z', 6), [0, 0, 7], [0, 0, 0], 'gold')
    for (let stud = 0; stud < 6; stud++) pulley.solid(ring(2, .7, 2, 'z', 8), [radius * .59 * Math.cos(stud * tau / 6), radius * .59 * Math.sin(stud * tau / 6), 5], [0, 0, 0], 'steel')
    if (drive) {
      pulley.solid(ring(20, 0, 17, 'z', 24), [0, 0, -13.4])
      continue
    }
    const housing = make(`${id}Case`, `${name}壳座`, `${english} housing`, 'silver', clearance(268), { blockedBy: [id] })
    housing.solid(ring(radius + 4, 0, 16, 'z', 32), [across, rise, -459])
    housing.solid(ring(7, 0, 20, 'z', 20), [across + (id === 'waterPump' ? -23 : 0), rise, -477], [0, 0, 0], 'steel')
    for (let fin = 0; fin < 4; fin++) housing.solid(ring(radius + 7, radius + 3, 1.7, 'z', 32), [across, rise, -453 - 4 * fin])
  }
  const chest = make('timingChest', '前正时室铸件', 'Timing chest casting', 'silver', clearance(164))
  chest.solid(extrude(drilled(outline([[-124, 245], [-74, 222], [94, 222], [132, 274], [136, 382], [90, 395], [0, 346], [-83, 403], [-124, 377]], 18), [[0, 305, 33.2]]), 3, 0, 'z', 32), [0, 0, -489])
  chest.solid(beam([0, 266, -490], [0, 266, -503.4], 5))
  for (const side of [-1, 1]) {
    const guide = make(`timingGuide${side}`, '正时链导轨', 'Timing chain guide', 'gold', clearance(226))
    guide.solid(beam([side * 48, 356, -482], [side * 138, 490, -482], 5, 12))
  }
}

function rodProfile(cap) {
  const points = []
  if (cap) {
    for (let index = 0; index <= 20; index++) points.push([20 * Math.cos(index * Math.PI / 20), -.24 - 20 * Math.sin(index * Math.PI / 20)])
  } else {
    points.push([20, .24], [20, 9], [10, 25], [7, 123], [15, 136])
    for (let index = 0; index <= 20; index++) points.push([15 * Math.cos(index * Math.PI / 20), rodLength + 15 * Math.sin(index * Math.PI / 20)])
    points.push([-15, 136], [-7, 123], [-10, 25], [-20, 9], [-20, .24])
  }
  for (let index = 0; index <= 24; index++) {
    const angle = index * Math.PI / 24
    points.push([-11.38 * Math.cos(angle), (cap ? -1 : 1) * (.24 + 11.38 * Math.sin(angle))])
  }
  return extrude(drilled(outline(points), cap ? [] : [[0, rodLength, 9.38]]), cap ? 17 : 12, 0, 'z', 20)
}

export function powertrain({ part, insert }) {
  const make = (...args) => part(0, ...args)
  const crank = make('crank', '六拐曲轴', 'Six throw crankshaft', 'steel', [[ [0, -135, 0], .92, 1 ]],
    { mate: 'Revolute', axis: [0, 0, 1], pose(frame, state) { frame.position.y = crankHeight; frame.rotation.z = state.crank } })
  const bed = make('bedplate', '主轴承桥架', 'Main bearing ladder', 'silver', [[[0, -365, 0], .49, .6]], { blockedBy: ['sump'] })
  const sump = make('sump', '干式油底壳', 'Dry sump', 'dark', [[[0, -505, 0], .32, .49]])
  sump.solid(plate(270, 72, 701, 23, [], 3), [0, 176.6, -840])
  for (let index = 0; index < 9; index++) sump.solid(plate(7, 59, 680, 3), [-104 + 26 * index, 175, -840], [0, 0, 0], 'carbon')
  bed.solid(plate(270, 9, 700, 4), [0, 217.6, -840])
  for (let index = 0; index <= 6; index++) {
    const along = -510 - 110 * index
    crank.solid(ring(14, 0, index === 0 || index === 6 ? 42 : 40), [0, 0, along])
    const seat = Array.from({ length: 25 }, (_, arc) => [14.4 * Math.cos(arc * Math.PI / 24), -14.4 * Math.sin(arc * Math.PI / 24)])
    bed.solid(extrude(outline([[-89, -82.5], [89, -82.5], [38, -20], [25, 25], [14.4, 25], ...seat, [-14.4, 25], [-25, 25], [-38, -20]]), 12), [0, crankHeight, along])
    if (index === 6) break
    const phase = crankPhases[index], center = cylinderCenters[index]
    const offset = [-crankRadius * Math.sin(phase), crankRadius * Math.cos(phase), center]
    crank.solid(ring(11, 0, 40, 'z', 28), offset, [0, 0, 0], 'gold')
    for (const side of [-1, 1]) {
      const web = outline([[-31, -34], [-20, -45], [20, -45], [31, -34], [16, 51], [0, 57], [-16, 51]], 9)
      crank.solid(extrude(web, 15, 1), [0, 0, center + side * 27.5], [0, 0, phase])
    }
  }
  const flywheel = make('flywheel', '双质量飞轮', 'Dual mass flywheel', 'steel', [[[0, 0, -190], .16, .28]],
    { drives: ['crank'], mate: 'Revolute', pose(frame, state) { frame.position.set(0, crankHeight, -1204); frame.rotation.z = state.crank } })
  flywheel.solid(ring(78, 0, 25, 'z', 52, 2))
  const teeth = Array.from({ length: 96 }, (_, tooth) => [0, .21, .62, .83].map((fraction, index) => {
    const angle = (tooth + fraction) * tau / 96, radius = index === 1 || index === 2 ? 83 : 79
    return [radius * Math.cos(angle), radius * Math.sin(angle)]
  })).flat()
  flywheel.solid(extrude(drilled(outline(teeth), [[0, 0, 74]]), 10, 0, 'z', 32), [0, 0, 0], [0, 0, 0], 'gold')
  const timing = make('timing', '正时主动带轮', 'Crank timing pulley', 'gold', [[[0, 0, 205], .08, .25]],
    { drives: ['crank'], mate: 'Revolute', pose(frame, state) { frame.position.set(0, crankHeight, -479); frame.rotation.z = state.crank } })
  timing.solid(ring(32, 0, 19, 'z', 48))
  timing.solid(ring(27, 16, 4), [0, 0, 10], [0, 0, 0], 'steel')
  accessoryDrive(make)
  const tail = (...args) => make(...args, { tailSection: true })
  const muffler = tail('muffler', '横向钛合金消音尾鼓', 'Transverse titanium silencer', 'steel', [[[0, 0, -920], 0, .25]])
  muffler.solid(revolved([[0, -343], [46, -343], [64, -321], [69, -292], [69, 292], [64, 321], [46, 343], [0, 343]], 'x', 40), [0, 424, -2014])
  for (const side of [-1, 1]) {
    for (const width of [185, 300]) muffler.solid(ring(73, 68, 13, 'x', 40), [side * width, 424, -2014], [0, 0, 0], 'silver')
    const outlet = tail(`outlet${side}`, '钛合金薄壁尾管', 'Titanium tail pipe', 'heat', [[[0, 0, -1100], 0, .2]])
    outlet.solid(ring(40, 37.5, 60, 'z', 40), [side * 97, 424, -2113.6])
    const catalyst = tail(`catalyst${side}`, '金属载体催化器', 'Metallic catalyst', 'heat', [[[0, 0, -520], .14, .36]])
    catalyst.solid(revolved([[0, -119], [19, -119], [44, -82], [44, 82], [19, 119], [0, 119]], 'z', 32), [side * 320, 332, -1740])
    for (const depth of [-81, 81]) catalyst.solid(ring(46, 40, 8, 'z', 32), [side * 320, 332, -1740 + depth], [0, 0, 0], 'silver')
    const elbow = tail(`aftElbow${side}`, '尾鼓进气弯管', 'Muffler inlet elbow', 'heat', [[[0, 0, -780], .09, .31]])
    elbow.solid(pipe([[side * 320, 332, -1859.8], [side * 320, 332, -1880], [side * 277, 410, -1904], [side * 264, 424, -1922], [side * 264, 424, -1944.3]], 18, 32, 12))
    const downpipe = tail(`downpipe${side}`, '排气前段', 'Collector downpipe', 'heat', [[[side * 526, 0, 0], 0, .23]])
    downpipe.exhaustSide = side
    const start = -1136 + side * 11
    downpipe.solid(pipe([[side * 287, 303, start - .7], [side * 287, 303, start - 13], [side * 356, 303, -1166], [side * 367, 303, -1270], [side * 367, 303, -1555], [side * 320, 332, -1600], [side * 320, 332, -1620.3]], 15, 64, 14))
  }
  for (const side of [1, -1]) {
    const key = side === 1 ? 'L' : 'R', angle = bankRotation(side), centerZ = -840 + side * 11
    const local = (across, height, along = 0) => [side * across, height, along]
    const axis = bankVector(side, 0, 1)
    const bankPose = frame => { frame.position.set(0, crankHeight, centerZ); frame.rotation.z = angle }
    function bank(id, name, english, material, moves, options = {}) {
      return make(`${id}_${key}`, name, english, material, moves.map(([across, height, along, from, to]) =>
        [bankVector(side, across, height, along), from, to]), { pose: bankPose, ...options })
    }
    const head = bank('head', '六缸气缸盖', 'Cylinder head', 'silver', [[0, 715, 0, .37, .62]], { shell: true, blockedBy: [`cover_${key}`, `plenum_${key}`] })
    const guides = stations.flatMap(along => [-25, 25].map(across => [across, -along, 3.4]))
    head.solid(plate(120, 646, 25, 5, guides).rotateX(-halfPi), [0, 238, 0])
    for (const rise of [229, 235, 241, 247]) for (const gap of [-220, -110, 0, 110, 220]) {
      head.solid(plate(133, 2, 62, 1), [0, rise, gap])
    }
    const rail = bank('rail', '缸体纵向水套', 'Water jacket rail', 'dark', [[128, 0, 0, .42, .57], [95, 172, 0, .57, .75]], { shell: true })
    const block = bank('block', '六孔闭式水套缸体', 'Closed deck cylinder casting', 'silver', [[0, 682, 0, .5, .74]], { shell: true, blockedBy: [head.id, rail.id] })
    const castDeck = () => drilled(outline([[-51, -326], [51, -326], [51, 326], [-51, 326]], 15), stations.map(depth => [0, -depth, 49.1]))
    block.solid(extrude(castDeck(), 123, 0, 'y', 32), [0, 162.5, 0])
    for (const depth of [-220, -110, 0, 110, 220]) {
      block.solid(plate(13, 119, 9, 3), local(-54, 162, depth))
      for (const rise of [116, 204]) block.solid(ring(8, 3.5, 12, 'x', 16), local(-57, rise, depth), [0, 0, 0], 'steel')
    }
    for (const depth of [-328.5, 328.5]) {
      for (const rise of [109, 137, 165, 193, 217]) block.solid(plate(103, 4, 7, 1.5), [0, rise, depth])
      for (const width of [-41, 41]) block.solid(plate(5, 119, 7, 2), [width, 162, depth])
    }
    rail.solid(plate(8, 126, 646, 3), local(55.6, 162))
    for (const along of [-317, -220, -110, 0, 110, 220, 317]) {
      rail.solid(plate(19, 122, 9, 4, [], 1), local(62, 162, along))
      for (const rise of [117, 204]) rail.solid(ring(9, 3.5, 19, 'x', 12), local(66, rise, along), [0, 0, 0], 'silver')
    }
    for (const rise of [108, 129, 170, 190, 217]) rail.solid(plate(11, 4, 644, 1), local(63, rise))
    for (const along of [-300, 300]) {
      const shoe = bankVector(side, 55.6, 99, centerZ + along)
      const bottom = [shoe[0], 222.7, shoe[2]]
      const bridge = make(`mount_${key}_${along}`, '缸体支撑耳', 'Block mount', 'silver', [[[0, -76, 0], .53, .61], [[side * 190, 0, 0], .61, .73]])
      bridge.solid(beam(bottom, [shoe[0], shoe[1] + crankHeight - 5, shoe[2]], 7))
    }
    const boltIds = []
    const cover = bank('cover', '凸轮室罩盖', 'Cam carrier cover', 'carbon', [[0, 988, 0, .22, .5]], { shell: true, blockedBy: boltIds })
    const holes = []
    for (const across of [-49, 49]) for (const along of [-300, -100, 100, 300]) {
      const bolt = bank(`coverBolt${across}_${along}`, 'M8 气门室螺栓', 'M8 cam cover bolt', 'silver', [[0, 1080, 0, .12, .37]], { fastener: true, mate: 'Screw' })
      bolt.solid(ring(4, 0, 13, 'y', 18, .4), [across, 328, along])
      bolt.solid(ring(7.6, 2.8, 6, 'y', 6, .6), [across, 337.5, along])
      holes.push([across, -along, 4.4])
      boltIds.push(bolt.id)
      insert(cover.id, bolt.id, axis, 10, 4.4, 4)
    }
    cover.solid(plate(123, 646, 10, 14, holes).rotateX(-halfPi), [0, 329, 0])
    for (const transverse of [-1, 1]) {
      for (const along of [-312, -220, -110, 0, 110, 220, 312]) cover.solid(plate(6, 73, 15, 3), [transverse * 58, 287.5, along])
      cover.solid(plate(5, 3, 590, 1), [transverse * 28, 335, 0], [0, 0, 0], 'silver')
      cover.solid(plate(8, 13, 644, 3), [transverse * 57, 319, 0])
    }
    cover.solid(plate(42, 4, 580, 1), [0, 336, 0], [0, 0, 0], 'gold')
    const fuelRail = bank('fuelRail', '高压直喷油轨', 'High pressure rail', 'gold', [[0, 1220, 0, 0, .18]], { blockedBy: [`regulator_${key}`] })
    fuelRail.solid(ring(9, 5, 622, 'z', 28), local(46, 383))
    const regulator = bank('regulator', '燃压调节阀', 'Rail pressure regulator', 'steel', [[0, 1320, 0, 0, .16]])
    regulator.solid(ring(14, 0, 21, 'y', 12), local(46, 403, -221))
    regulator.solid(ring(10, 3, 10, 'y', 18), local(46, 418, -221), [0, 0, 0], 'gold')
    const caps = [-315, 315].map(depth => {
      const cap = bank(`camCap${depth}`, '凸轮轴承上盖', 'Twin cam bearing cap', 'silver', [[0, 918, 0, .3, .54]], { blockedBy: [cover.id] })
      const arch = [[-13, 13], [-13, 0], [-9.7, 0]]
      for (let step = 1; step <= 20; step++) arch.push([-9.7 * Math.cos(step * Math.PI / 20), 9.7 * Math.sin(step * Math.PI / 20)])
      arch.push([13, 0], [13, 13])
      for (const across of [-25, 25]) {
        cap.solid(extrude(outline(arch), 10), [across, 296, depth])
        cap.solid(ring(4, 1.5, 4, 'y', 6), [across, 311, depth], [0, 0, 0], 'steel')
      }
      cap.solid(plate(26, 8, 10, 2), [0, 305, depth])
      return cap.id
    })
    for (let index = 0; index < 2; index++) {
      const across = index ? 25 : -25, camNumber = (side > 0 ? 0 : 2) + index
      const drive = [`camDrive${index}_${key}`, 'timing', 'crank']
      const cam = bank(`cam${index}`, index ? '排气凸轮轴' : '进气凸轮轴', index ? 'Exhaust camshaft' : 'Intake camshaft', 'steel',
        [[0, 867, 0, .31, .56]], { mate: 'Revolute', drives: drive, blockedBy: [...caps, drive[0]], pose(frame, state) {
          frame.position.set(...add([0, crankHeight, centerZ], bankVector(side, across, 296)))
          frame.rotation.z = angle + state.cams[camNumber]
        } })
      cam.solid(ring(9, 0, 670, 'z', 24))
      for (let lobe = 0; lobe < 6; lobe++) {
        const phase = (crankPhases[lobe] - angle) / 2 + (lobe % 2 ? Math.PI : 0) - (index ? .75 : 1.25) * Math.PI
        cam.solid(extrude(outline([[-12, 1], [-9, -10], [0, -18], [9, -10], [12, 1], [9, 9], [0, 12], [-9, 9]], 8), 17, .6), [0, 0, stations[lobe]], [0, 0, phase], 'gold')
      }
      for (const along of [-315, 315]) {
        const saddle = outline([[-13, -24], [13, -24], [13, -3], [9.5, -3], [6.6, -7.1], [0, -9.45], [-6.6, -7.1], [-9.5, -3], [-13, -3]])
        head.solid(extrude(saddle, 10), local(across, 296, along))
        head.solid(plate(26, 22, 10, 2), local(across, 261, along))
      }
      const pulley = bank(`camDrive${index}`, '凸轮正时齿轮', 'Cam timing wheel', 'gold', [[0, 0, 150 + index * 54, .05, .26], [0, 336, 0, .62, .78]], {
        mate: 'Revolute', drives: ['timing', 'crank'], pose(frame, state) {
          frame.position.set(...add([0, crankHeight, centerZ + 344], bankVector(side, across, 296)))
          frame.rotation.z = angle + state.cams[camNumber]
        } })
      pulley.solid(ring(24, 0, 17))
      pulley.solid(ring(17, 10, 3), [0, 0, 9.5], [0, 0, 0], 'steel')
    }
    const plenum = bank('plenum', '碳纤增压集气箱', 'Carbon inlet plenum', 'carbon', [[0, 110, 0, 0, .14], [-130, 980, 0, .14, .38]], { shell: true })
    const throttle = bank('throttle', '电子节气门体', 'Electronic throttle body', 'silver', [[0, 0, 213, 0, .11]])
    throttle.solid(ring(29, 22, 28, 'z', 36), local(-98, 396, 336))
    throttle.solid(ring(30, 26, 6), local(-98, 396, 345), [0, 0, 0], 'gold')
    const airbox = bank('airbox', '碳纤维空滤风箱', 'Carbon air filter housing', 'carbon', [[0, 0, 348, 0, .11]])
    airbox.solid(plate(88, 65, 33, 22, [], 4), local(-98, 396, 367))
    for (let fin = -3; fin <= 3; fin++) airbox.solid(plate(4, 39, 5, 2), local(-98 + fin * 9, 396, 385), [0, 0, 0], 'steel')
    plenum.solid(plate(62, 75, 643, 25, [], 7), local(-98, 396))
    for (let stripe = -1; stripe <= 1; stripe++) plenum.solid(plate(3, 3, 590, 1), local(-98 + 9 * stripe, 434), [0, 0, 0], 'silver')
    const collector = bank('collector', '六合一排气集管', 'Six into one collector', 'heat', [[135, -38, 0, 0, .22], [380, 0, 0, .22, .47]])
    collector.solid(ring(19, 14, 619, 'z', 32), local(243, 152, 13.5))
    for (const along of [-238, 305]) collector.solid(ring(23, 18.8, 15), local(243, 152, along), [0, 0, 0], 'gold')
    for (let row = 0; row < 6; row++) {
      const index = row * 2 + (side > 0 ? 0 : 1), along = 275 - row * 110
      const coil = bank(`ignition${row}`, '独立点火线圈', 'Direct ignition coil pack', 'dark', [[0, 1185, 0, .01, .28]])
      coil.solid(ring(16, 0, 9, 'y', 24), [0, 343, along])
      coil.solid(ring(12, 0, 23, 'y', 20), [0, 358, along], [0, 0, 0], 'gold')
      coil.solid(plate(31, 16, 30, 5, [], 1.3), [0, 375, along])
      coil.solid(plate(24, 4, 23, 2), [0, 384, along], [0, 0, 0], 'red')
      coil.solid(plate(18, 10, 17, 2), [0, 375, along + 21], [0, 0, 0], 'steel')
      boltIds.push(coil.id)
      const jet = bank(`injector${row}`, '缸内直喷喷油嘴', 'Direct fuel injector', 'steel', [[0, 1140, 0, .06, .31]], { blockedBy: [fuelRail.id] })
      jet.solid(ring(6, 1.8, 39, 'y', 20), local(46, 354, along))
      jet.solid(ring(9, 4, 13, 'y', 12), local(46, 363, along), [0, 0, 0], 'gold')
      jet.solid(plate(12, 11, 17, 2), local(46, 349, along + 8), [0, 0, 0], 'dark')
      boltIds.push(jet.id)
      for (const camIndex of [0, 1]) {
        const across = camIndex ? 25 : -25, kind = camIndex ? 'exhaust' : 'intake'
        const drives = ['crank', 'timing', `camDrive${camIndex}_${key}`, `cam${camIndex}_${key}`]
        const valve = bank(`valve${index}_${kind}`, camIndex ? '排气门' : '进气门', `${kind} poppet valve`, 'steel',
          [[0, 715, 0, .37, .62], [0, -74, 0, .78, .94]], { mate: 'Prismatic', axis, drives, cylinder: index,
            pose(frame, state) { bankPose(frame); frame.translateY(-state.cylinders[index][kind]) } })
        valve.solid(ring(3, 0, 51, 'y', 18, .3), local(across, 249.9, along))
        valve.solid(ring(12, 0, 2.5, 'y', 24, .6), local(across, 223.8, along))
        const spring = bank(`spring${index}_${kind}`, '气门弹簧与上座', 'Valve return spring and retainer', 'silver',
          [[0, 715, 0, .37, .62], [0, 68, 0, .72, .93]], { drives: [...drives, valve.id], cylinder: index,
            pose(frame, state) { bankPose(frame); frame.translateY(251); frame.scale.y = 1 - state.cylinders[index][kind] / 24 } })
        spring.solid(springWire, local(across, 1.6, along))
        spring.solid(ring(10, 3.5, 2, 'y', 20, .3), local(across, 24, along), [0, 0, 0], 'gold')
        valve.blockedBy.push(spring.id)
        spring.blockedBy.push(`cam${camIndex}_${key}`)
        insert(head.id, valve.id, axis, 51, 3.4, 3)
      }
      const exhaust = bank(`exhaust${row}`, '等长排气歧管', 'Equal length header', 'heat', [[245, 0, 0, .16, .36], [45, 145, along * .3, .36, .55]], { centerline: true })
      const bends = [[61, 237], [92, 237], [134, 257], [205, 257], [239, 232], [243, 196], [243, 171.6]]
      exhaust.solid(pipe(bends.map(([across, height]) => local(across, height, along)), 14, 28, 14))
      exhaust.solid(ring(18, 12, 6, 'x', 24), local(63.6, 237, along), [0, 0, 0], 'silver')
      const intake = bank(`intake${row}`, '独立节气喉管', 'Intake trumpet', 'silver', [[-5, 248, 0, .08, .25], [-52, 533, along * .5, .25, .51]])
      intake.solid(pipe([[-60.6, 237], [-88, 237], [-98, 261], [-98, 310], [-98, 358]].map(([across, height]) => local(across, height, along)), 13.5, 22, 14))
      intake.solid(ring(17, 12, 12, 'y'), local(-98, 341, along), [0, 0, 0], 'gold')
      const liner = bank(`liner${row}`, '镀层湿式缸套', 'Wet cylinder liner', 'silver', [[0, 540, 0, .5, .74]], { shell: true, cylinder: index, blockedBy: [head.id] })
      liner.solid(ring(48.7, 45.36, 126.5, 'y', 48, .6), [0, 161.5, along])
      liner.blockedBy.push(block.id)
      insert(block.id, liner.id, axis, 125, 49.1, 48.7)
      const pistonTravel = amount => add(scale(axis, 311 * smooth(amount, .65, .81)), [0, 0, (2.5 - row) * 135 * smooth(amount, .81, .91)])
      const pistonPose = (frame, state) => {
        const cylinder = state.cylinders[index]
        frame.position.set(...add([0, crankHeight, cylinder.z], scale(axis, cylinder.wrist)))
        frame.rotation.z = angle
      }
      const piston = make(`piston${index}`, `第 ${index + 1} 缸活塞`, 'Forged piston', 'silver', amount => add(pistonTravel(amount), scale(axis, 64 * smooth(amount, .96, 1))),
        { cylinder: index, mate: 'Prismatic', axis, pose: pistonPose, drives: ['crank', `rod${index}`, `pin${index}`], blockedBy: [liner.id, `pin${index}`] })
      piston.solid(ring(43.6, 0, 11.4, 'y', 48), [0, 24.7, 0])
      const crown = outline(Array.from({ length: 48 }, (_, step) => [45 * Math.cos(step * tau / 48), 45 * Math.sin(step * tau / 48)]))
      piston.solid(extrude(drilled(crown, [[-25, 0, 13], [25, 0, 13]]), 2.7, 0, 'y', 12), [0, 31.65, 0])
      for (const height of [20.8, 24.2, 27.6]) {
        piston.solid(ring(45, 43, 2.2, 'y', 48, .15), [0, height, 0])
        piston.solid(ring(44.1, 43, 1.2, 'y', 48, .1), [0, height + 1.7, 0], [0, 0, 0], 'steel')
      }
      for (const support of [-1, 1]) piston.solid(plate(42, 35, 17, 8, [[0, -2.5, 9.37]]), [0, 2.5, support * 20])
      const pin = make(`pin${index}`, '浮动活塞销', 'Floating wrist pin', 'gold', amount => add(pistonTravel(amount), [0, 0, 107 * side * smooth(amount, .91, .96)]),
        { cylinder: index, mate: 'Revolute', axis: [0, 0, 1], fastener: true, drives: ['crank', `rod${index}`], pose: pistonPose, blockedBy: [liner.id] })
      pin.solid(ring(9, 4, 64, 'z', 32, .5))
      insert(piston.id, pin.id, [0, 0, 1], 60.5, 9.37, 9)
      insert(liner.id, piston.id, axis, 150, 45.36, 45)
      const rodPose = (frame, state) => {
        const cylinder = state.cylinders[index], phase = state.crank + crankPhases[row]
        frame.position.set(-crankRadius * Math.sin(phase), crankHeight + crankRadius * Math.cos(phase), cylinder.z)
        frame.rotation.z = angle + cylinder.beta
      }
      const rod = make(`rod${index}`, '钛合金连杆', 'Titanium I-beam rod', 'steel', pistonTravel, { cylinder: index, pose: rodPose,
        mate: 'FourBarPin', drives: ['crank'], blockedBy: [pin.id, `cap${index}`] })
      rod.solid(rodProfile(false))
      for (const edge of [-1, 1]) rod.solid(beam([edge * 8, 22, 0], [edge * 5, 127, 0], 2.1, 8).scale(1, 1, 4), [0, 0, 0], [0, 0, 0], 'silver')
      insert(rod.id, pin.id, [0, 0, 1], 40.5, 9.38, 9)
      const cap = make(`cap${index}`, '连杆大头轴承盖', 'Big end cap', 'gold', amount =>
        add(scale(axis, -65 * smooth(amount, .6, .65)), [0, -194 * smooth(amount, .65, .78), 0]),
      { cylinder: index, pose: rodPose, drives: ['crank'], blockedBy: ['sump'] })
      cap.solid(rodProfile(true))
      for (const edge of [-1, 1]) cap.solid(ring(3.8, 1.3, 5, 'y', 6), [edge * 14.5, -13, 0], [0, 0, 0], 'steel')
    }
  }
  crank.blockedBy = ['flywheel', 'timing', ...Array.from({ length: 12 }, (_, index) => `rod${index}`)]
}
