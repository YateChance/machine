import { brakePort, sideOf } from '../kin.js'
import { beam, ellipsoid, pipe, plate, ring } from '../geometry.js'

function pressureRoute(index, across) {
  const corner = ['RR', 'FR', null, null, 'FL', 'RL'][index]
  const start = [[across, 527.3, 995], [across, 551, 995]]
  if (!corner) {
    const width = index === 2 ? 107 : 181, forward = 1156 + (index - 2) * 29
    return [...start, [across, 576, 1031], [across, 561, forward - 35], [across + 35, 519, forward],
      [width - 33, 469, forward], [width, 469, forward - 20], [width, 469, 1107], [width, 469, 1095.8]]
  }
  const side = sideOf(corner), port = brakePort(corner)
  if (corner[0] === 'F') return [...start, [across, 592, 1025], [across + side * 56, 596, 1073],
    [side * 431, 564, 1110], [side * 513, 544, 1169], [side * 540, 539, 1231], port]
  return [...start, [across, 611, 995], [across + side * 55, 627, 996], [side * 497, 666, 986],
    [side * 531, 673, 969], [side * 549, 676, 923], [side * 565, 674, 914.5], [side * 601, 655, 914.5], [side * 664, 627, 914.5], [side * 693, 627, 898],
    [side * 693, 627, 707], [side * 676, 627, 279], [side * 664, 627, -451], [side * 662, 627, -740],
    [side * 583, 621, -869], [side * 540, 549, -1158], [side * 540, 539, -1231], port]
}

export function hydraulics({ part }) {
  const make = (...args) => part(10, ...args)
  const forward = (distance, start = 0, end = .5) => [[[0, 0, distance], start, end]]
  const lift = (height, start = 0, end = .5) => [[[0, height, 0], start, end]]
  const balance = make('balanceBar', '制动平衡杆托架', 'Pedal balance bracket', 'steel', forward(-87, .43, .8))
  balance.solid(plate(155, 74, 17, 18, [], 2), [144, 463, 943])
  balance.solid(ring(11, 4, 145, 'x', 18), [144, 435, 947], [0, 0, 0], 'gold')
  for (const side of [-1, 1]) {
    const across = 144 + side * 37
    const cylinder = make(`masterCylinder${side}`, '串联制动主缸', 'Tandem brake master cylinder', 'silver', forward(152, .48, .91))
    cylinder.solid(ring(22, 0, 131, 'z', 32), [across, 469, 1017.7])
    for (const along of [962, 1008, 1076]) cylinder.solid(ring(25, 20, 7, 'z', 24), [across, 469, along], [0, 0, 0], 'steel')
    cylinder.solid(ring(13, 4, 12, 'z', 8), [across, 469, 1089], [0, 0, 0], 'gold')
    const cup = make(`fluidCup${side}`, '透明制动液油壶', 'Brake fluid reservoir', 'glass', lift(117, .2, .65))
    cup.solid(ring(28, 0, 57, 'y', 28, 5), [across, 532, 1037])
    cup.solid(ring(13, 0, 13, 'y', 16), [across, 497.9, 1037], [0, 0, 0], 'steel')
    cup.solid(ring(25, 0, 24, 'y', 24), [across, 519, 1037], [0, 0, 0], 'amber')
    const cap = make(`fluidLid${side}`, '制动液密封盖', 'Reservoir cap', 'rubber', lift(216, .06, .49))
    cap.solid(ring(29, 0, 12, 'y', 16), [across, 567, 1037])
    cap.solid(ring(16, 12, 3, 'y', 12), [across, 574, 1037], [0, 0, 0], 'gold')
    cup.blockedBy.push(cap.id)
    cylinder.blockedBy.push(cup.id)
    balance.blockedBy.push(cylinder.id)
  }
  const abs = make('absPump', 'ABS 液压控制泵', 'ABS hydraulic modulator', 'silver', forward(128, .47, .9))
  abs.solid(plate(163, 98, 108, 13, [], 3), [-95, 459, 988.7])
  abs.solid(ring(38, 0, 57, 'z', 28), [-94, 459, 1070], [0, 0, 0], 'dark')
  abs.solid(ring(31, 26, 4, 'z', 28), [-94, 459, 1099], [0, 0, 0], 'gold')
  for (let index = 0; index < 6; index++) {
    const across = -155 + index * 24
    const port = make(`absPort${index}`, 'ABS 硬管接头', 'ABS flare union', 'gold', lift(89, .32, .6))
    port.solid(ring(9, 4, 18, 'y', 6), [across, 517.6, 995])
    const line = make(`absLine${index}`, '成形制动硬管', 'Formed brake pressure line', 'steel', lift(202 + index * 12, 0, .38), { brakeCircuit: index })
    const route = pressureRoute(index, across)
    line.solid(pipe(route, 3.2, route.length * 12, 8))
    const [width, height, depth] = route.at(-1)
    line.solid(ring(5.6, 2.6, 8, 'z', 6), [width, height, depth - Math.sign(depth) * (index === 2 || index === 3 ? -4 : 4)], [0, 0, 0], 'gold')
    abs.blockedBy.push(port.id)
    port.blockedBy.push(line.id)
  }
  const tray = make('batteryTray', '铝合金电池底托', 'Battery carrier', 'silver', lift(-112, .14, .58), { blockedBy: ['battery'] })
  tray.solid(plate(216, 12, 152, 5, [], 2), [-263, 146.5, 1023])
  const battery = make('battery', '碳壳锂电池', 'Carbon lithium battery', 'carbon', lift(66, .38, .74))
  battery.solid(plate(201, 133, 143, 15, [], 4), [-263, 219.6, 1023])
  for (let rib = -4; rib <= 4; rib++) battery.solid(plate(7, 107, 6, 3), [-263 + 20 * rib, 220, 1095], [0, 0, 0], 'dark')
  for (const side of [-1, 1]) {
    const post = make(`batteryPost${side}`, '电池接线柱', 'Battery terminal', 'gold', lift(86, .1, .49))
    post.solid(ring(12, 3, 16, 'y', 16), [-263 + side * 76, 294.8, 1064])
    post.solid(ring(15, 10, 10, 'y', 16), [-263 + side * 76, 294.8, 1064], [0, 0, 0], side > 0 ? 'red' : 'dark')
    const strap = make(`batteryStay${side}`, '电池压紧杆', 'Battery hold-down', 'steel', lift(146, .13, .52))
    strap.solid(plate(16, 7, 145, 3), [-263 + side * 48, 290.3, 1023])
    battery.blockedBy.push(post.id, strap.id)
    const ecu = make(`ecu${side}`, '散热翅片控制器', 'Finned ECU', 'dark', forward(195, .34, .76))
    ecu.solid(plate(151, 106, 40, 12, [], 3), [side * 427, 432, 954.7])
    for (let slot = -6; slot <= 6; slot++) ecu.solid(plate(4, 89, 13, 2), [side * 427 + slot * 10, 432, 979], [0, 0, 0], 'silver')
    for (const port of [-1, 1]) {
      const plug = make(`ecuPlug${side}_${port}`, '控制器插接器', 'ECU connector', 'steel', lift(118, .04, .36))
      plug.solid(plate(48, 21, 24, 5, [], 1), [side * 427 + port * 37, 496.2, 954])
      for (let pin = -2; pin <= 2; pin++) plug.solid(ring(2.5, 1, 6, 'y', 10), [side * 427 + port * 37 + pin * 7, 509, 954], [0, 0, 0], 'gold')
      ecu.blockedBy.push(plug.id)
    }
    const lamp = (id, name, english, finish, movement) => make(`${id}${side}`, name, english, finish, movement, { headlamp: side })
    const sink = lamp('lightSink', '前灯铝散热背座', 'Projector heat sink', 'silver', forward(-123, .44, .87))
    sink.solid(plate(195, 69, 32, 18, [], 3), [side * 693, 419, 1872])
    for (let fin = -9; fin <= 9; fin++) sink.solid(plate(4, 62, 21, 2), [side * 693 + fin * 9, 419, 1849], [0, 0, 0], 'steel')
    const stay = lamp('lightStay', '前灯安装托架', 'Projector mounting stay', 'dark', lift(-164, .08, .63))
    stay.solid(beam([side * 664, 263.2, 1980], [side * 664, 331, 1958], 11, 12))
    stay.solid(beam([side * 664, 331, 1958], [side * 664, 374.1, 1872], 11, 12))
    for (let lens = -1; lens <= 1; lens++) {
      const width = side * (693 + 60 * lens)
      const projector = lamp(`projector${lens}_`, 'LED 投影灯筒', 'LED projection barrel', 'steel', forward(81, .31, .68))
      projector.solid(ring(27, 21, 46, 'z', 24), [width, 419, 1911.7])
      projector.solid(ring(28, 21, 5, 'z', 28), [width, 419, 1932], [0, 0, 0], 'silver')
      const glass = lamp(`lens${lens}_`, '非球面聚光透镜', 'Aspheric optical lens', 'lamp', forward(181, 0, .47))
      glass.solid(ellipsoid(47, 47, 20, 24), [width, 419, 1940.2])
      projector.blockedBy.push(glass.id)
      sink.blockedBy.push(projector.id)
    }
  }
  const harness = make('mainHarness', '中央高压主线束', 'High voltage harness spine', 'rubber', [[[118, 0, 0], .4, .83]], { harness: true })
  harness.solid(ring(11, 0, 1118, 'z', 18), [106, 151.7, 170])
  for (const end of [-1, 1]) {
    const plug = make(`loomSocket${end}`, '主线束防水插头', 'Sealed harness plug', 'amber', [[[0, 0, end * 194], .02, .38]], { harness: true })
    plug.solid(plate(28, 22, 18, 5, [], 1), [106, 151.7, 170 + end * 568.7])
    harness.blockedBy.push(plug.id)
  }
  const branch = make('rearHarness', '后机舱分线束', 'Engine bay harness branch', 'rubber', [[[0, -94, 0], 0, .12], [[0, 0, -300], .15, .6]], { harness: true })
  branch.solid(pipe([[106, 151.7, -408.45], [106, 151.7, -435], [110, 151.7, -452], [136, 151.7, -476],
    [147, 151.7, -510], [147, 151.7, -572], [147, 151.7, -697]], 7, 64, 10))
  branch.solid(ring(10, 5, 18, 'z', 20), [106, 151.7, -419], [0, 0, 0], 'amber')
  branch.solid(plate(22, 21, 45, 4, [], 1), [146.7, 151.7, -689], [0, 0, 0], 'dark')
  for (const lead of [-1, 1]) branch.solid(ring(4, 1, 6, 'z', 12), [147 + lead * 5, 152, -714], [0, 0, 0], 'gold')
  harness.blockedBy.push(branch.id)
}
