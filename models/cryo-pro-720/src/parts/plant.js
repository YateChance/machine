import * as THREE from 'three'
import { turn } from '../kin.js'
import { hole, rect, slot } from '../geometry.js'

export function impeller(api, prefix, center, radius, drive, zone, rear = false) {
  const { part, cylinder, plate, box, fastener, ring, add } = api
  const [across, up, depth] = center, sign = rear ? -1 : 1
  const place = offset => [across, up, depth + sign * offset]
  const create = (id, title, mat, amount, options) => part(`${prefix}.${id}`, title, mat, [0, 0, sign * amount], { zone, ...options })
  const width = 2 * radius + 12
  const radial = drive === 'fresh'
  const guard = create('shroud', radial ? '离心风机切向导风罩' : '轴流导风罩', 'abs', 0)
  const profile = radial ? new THREE.Shape() : hole(rect(width, width, 9), 0, 0, radius + 2)
  if (radial) {
    const edge = width / 2, throat = radius + 2
    profile.moveTo(-edge, edge).lineTo(-edge, -edge).lineTo(edge, -edge).lineTo(edge, edge)
    profile.lineTo(throat * .5, edge).absarc(0, 0, throat, Math.PI / 3, Math.PI * 2 / 3, true)
    profile.lineTo(-throat * .5, edge).closePath()
  }
  plate(guard, center, profile, 22, 'z', null, 36)
  ring(guard, place(12.5), radius + 4.8, radius + 2, 3, 'z', 'titanium', 36)
  const spider = create('spider', '电机十字承架', 'titanium', -22)
  for (const signArm of [-1, 1]) box(spider, place(-13.1), [width * 1.24, 7, 4], null, 1, [0, 0, Math.PI / 4 * signArm])
  const motor = create('motor', '直流无刷定子', 'alu', -12)
  cylinder(motor, place(-8), radius * .23, 6, 'z')
  const rotor = create('rotor', radial ? '后弯叶片离心风轮' : '斜流七叶风轮', 'abs', 34, { motion: drive, pivot: center, drives: ['airflow'] })
  cylinder(rotor, place(3), radius * .28, 16, 'z', 'abs', 40)
  cylinder(rotor, place(11.8), radius * .22, 1.6, 'z', 'titanium')
  cylinder(rotor, place(13.4), 3.5, 1.6, 'z', 'screw', 6)
  const blade = new THREE.Shape()
  if (radial) {
    ring(rotor, place(-4), radius * .97, radius * .28, 2, 'z', 'abs', 48)
    ring(rotor, place(13), radius * .97, radius * .66, 2, 'z', 'abs', 48)
    blade.moveTo(.41, 0).quadraticCurveTo(.74, .055, .928, .245).lineTo(.928, .219)
    blade.quadraticCurveTo(.74, .03, .41, -.025).closePath()
  } else {
    blade.moveTo(.21, -.08); blade.bezierCurveTo(.47, -.26, .75, -.34, .95, -.24)
    blade.bezierCurveTo(1, -.12, .99, .07, .97, .15); blade.bezierCurveTo(.65, .06, .59, .25, .22, .07); blade.closePath()
  }
  const count = radial ? 17 : 7
  for (let index = 0; index < count; index++) {
    const geometry = new THREE.ExtrudeGeometry(blade, { depth: radial ? 15 : 1.7, bevelEnabled: false, curveSegments: 7 })
    geometry.scale(radius, radius, 1); geometry.rotateX(radial ? 0 : .29); geometry.rotateZ(turn * index / count)
    add(rotor, geometry, place(radial ? -3 : 2.5), 'abs')
  }
  for (const horizontal of [-1, 1]) for (const vertical of [-1, 1]) {
    const screw = create(`bolt${horizontal}.${vertical}`, '风罩紧固螺钉', 'screw', 22, { pn: 'M4-08-FL' })
    fastener(screw, [across + horizontal * (radius - 5), up + vertical * (radius - 5), depth + sign * 11], 4, 'z', sign)
  }
  return guard
}

function halfShell(top, width, height, thickness, radius) {
  const side = top ? 1 : -1, extent = width / 2, inside = extent - thickness
  const profile = new THREE.Shape()
  profile.moveTo(-extent, 0); profile.lineTo(-extent, side * (height - radius))
  profile.quadraticCurveTo(-extent, side * height, -extent + radius, side * height)
  profile.lineTo(extent - radius, side * height); profile.quadraticCurveTo(extent, side * height, extent, side * (height - radius))
  profile.lineTo(extent, 0); profile.lineTo(inside, 0); profile.lineTo(inside, side * (height - radius))
  profile.quadraticCurveTo(inside, side * (height - thickness), extent - radius, side * (height - thickness))
  profile.lineTo(-extent + radius, side * (height - thickness))
  profile.quadraticCurveTo(-inside, side * (height - thickness), -inside, side * (height - radius))
  profile.lineTo(-inside, 0); profile.closePath()
  return profile
}

function compressor(api) {
  const { part, box, cylinder, plate, ring, hoop, helix, fastener } = api
  const create = (id, name, material, spread, options) => part(`comp.${id}`, name, material, spread, { zone: 'pump', ...options })
  for (const across of [45, 205]) for (const depth of [-236, -140]) {
    const tag = `${across}.${-depth}`, shift = [0, -70, 0]
    const pad = create(`isolator.${tag}`, '橡胶隔振座', 'rubber', shift, { pn: 'ISO-28' })
    cylinder(pad, [across, 51, depth], 15, 14)
    hoop(pad, [across, 50, depth], 15, 1.4, 'y')
    const washer = create(`washer.${tag}`, '隔振压片', 'zinc', [0, -59, 0], { pn: 'ZP-30' })
    cylinder(washer, [across, 59.5, depth], 16, 3)
  }
  const base = create('saddle', '压缩机鞍座', 'zinc', [0, -46, 0])
  plate(base, [125, 63, -188], rect(220, 130, 13), 4, 'y')
  for (const top of [false, true]) {
    const half = create(top ? 'upper' : 'lower', top ? '上冲压壳' : '下冲压壳', 'enamel', [0, top ? 75 : -72, 0], { skin: true })
    plate(half, [125, 158, -191], halfShell(top, 216, 93, 6, 40), 146)
    for (const side of [-1, 1]) box(half, [125 + side * 111, 158 + (top ? 2 : -2), -191], [7, 4, 142], 'titanium', 1)
  }
  const rear = create('cap', '焊接检修端盖', 'enamel', [0, 0, -169], { skin: true, blockedBy: ['comp.bezel'], unlock: [0, 0, -78] })
  plate(rear, [125, 158, -267], rect(214, 184, 39), 6)
  plate(rear, [125, 158, -271], rect(186, 158, 36), 2)
  const flange = create('bezel', '周向焊缝压环', 'zinc', [0, 0, -182], { unlock: [0, 0, -90] })
  plate(flange, [125, 158, -271.5], slot(rect(216, 186, 40), 0, 0, 200, 170, 34), 3)
  const front = create('back', '曲轴箱轴承端壁', 'enamel', [0, 0, 92], { skin: true })
  plate(front, [125, 158, -115], rect(214, 184, 39), 6)
  for (const [index, across] of [36, 214].entries()) for (const depth of [-142, -244]) {
    const bolt = create(`seam.${index}.${-depth}`, '法兰压紧螺栓', 'screw', [0, 114, 0], { pn: 'M5-FLG' })
    fastener(bolt, [index ? 236 : 14, 162, depth], 2.9, 'y')
  }
  const center = [103, 154, -155]
  const stator = create('stator', '硅钢定子叠片', 'alu', [0, 0, 44])
  ring(stator, center, 60, 34, 36, 'z', 'alu', 40)
  for (let index = 0; index < 10; index++) hoop(stator, [103, 154, -139 - index * 3.5], 60, .48, 'z', 'titanium', 48)
  const holder = create('holder', '电机承力架', 'zinc', [0, 0, 67])
  ring(holder, [103, 154, -127.5], 57, 28, 19)
  for (let index = 0; index < 8; index++) {
    const angle = turn * index / 8
    const winding = create(`winding.${index}`, '定子漆包绕组', 'coil', [0, 0, index % 2 ? 9 : -4], { pn: 'EM-8CU' })
    for (let layer = 0; layer < 5; layer++) {
      const radius = 40 + layer * 4.1
      const position = [103 + radius * Math.cos(angle), 154 + radius * Math.sin(angle), -177.6]
      const loop = new THREE.TorusGeometry(8.5, 1.95, 8, 22)
      loop.scale(.27, 1.38, 1.5); loop.rotateZ(angle)
      api.add(winding, loop, position, 'coil')
      box(winding, [position[0], position[1], -174.3], [3.6, 18, 2.6], 'coil', .8, [0, 0, angle])
    }
  }
  const drive = { motion: 'crank', pivot: center }
  const rotor = create('rotor', '永磁转子', 'zinc', [0, 0, -17], { ...drive, drives: ['comp.crank'] })
  ring(rotor, center, 33.55, 10.25, 36, 'z', 'zinc', 48)
  for (let index = 0; index < 8; index++) {
    const angle = index * turn / 8
    cylinder(rotor, [103 + 24 * Math.cos(angle), 154 + 24 * Math.sin(angle), -173.6], 3.8, 1.2, 'z', 'titanium', 12)
  }
  const shaft = create('crank', '偏心曲轴及平衡块', 'screw', [0, 0, -60], { ...drive, drives: ['comp.rod'], unlock: [0, 0, -39] })
  cylinder(shaft, [103, 154, -174], 10, 74, 'z', null, 48)
  cylinder(shaft, [103, 154, -217], 21, 12, 'z', 'alu', 48)
  const journal = create('pin', '连杆偏心轴颈', 'brass', [0, 0, -137], { ...drive, unlock: [0, 0, -68] })
  cylinder(journal, [113, 154, -229], 4.5, 12, 'z')
  const rod = create('rod', '锻钢连杆', 'zinc', [0, 0, -104], { motion: 'rod', blockedBy: ['comp.pin'] })
  const beam = hole(hole(rect(61, 14, 6.9), -23, 0, 4.75), 23, 0, 3.75)
  plate(rod, [136, 154, -229], beam, 10, 'z', 'zinc', 20)
  box(rod, [136, 154, -234.6], [25, 6, 1.2], 'alu', .5)
  const piston = create('piston', '铝合金活塞与叉座', 'silver', [-9, 0, 0], { motion: 'wrist' })
  cylinder(piston, [179, 154, -229], 12, 24, 'x', null, 48)
  box(piston, [160, 154, -221.5], [14, 10, 4], null, 1)
  for (const across of [180, 185]) hoop(piston, [across, 154, -229], 11.9, .35, 'x', 'titanium')
  const wrist = create('wrist', '活塞销', 'brass', [0, 0, -136], { motion: 'wrist', unlock: [0, 0, -68] })
  cylinder(wrist, [159, 154, -229.25], 3.5, 11.5, 'z')
  const block = create('cylinder', '精镗气缸座', 'alu', [89, 0, 0])
  plate(block, [192, 154, -229], hole(rect(48, 51, 6), 0, 0, 12.6), 46, 'x', null, 32)
  box(block, [192, 154, -161.5], [46, 38, 87], 'alu', 2)
  const valve = create('valve', '簧片排气阀板', 'brass', [110, 0, 0])
  plate(valve, [220.9, 154, -229], hole(hole(rect(40, 44, 4), 0, 8, 3), 0, -8, 3), 11.8, 'x')
  for (const [index, across] of [74, 132].entries()) {
    const spring = create(`spring.${index}`, '机芯悬置螺旋弹簧', 'screw', [0, -20, 15], { pn: 'SP-28' })
    helix(spring, [across, 84, -154], 5, 23.6, 6, 1.25, 'y')
    cylinder(spring, [across, 96.7, -154], 7, 1.4, 'y', 'zinc')
  }
  const ptc = create('ptc', '启动接线防护盒', 'abs', [148, 0, 0])
  box(ptc, [264, 136, -200], [46, 70, 68], 'abs', 6)
  box(ptc, [237, 135, -199], [8, 34, 42], 'titanium', 2)
  const overload = create('ptcRelay', '双金属过载保护器', 'titanium', [148, 0, -24])
  box(overload, [264, 136, -240], [39, 54, 12], null, 4)
  cylinder(overload, [264, 136, -247], 12, 2, 'z', 'zinc')
  api.mate('comp.rotor', 'comp.crank', 10.25, 10, 36, 'z', -1)
  api.mate('comp.rod', 'comp.pin', 4.75, 4.5, 11, 'z', -1)
  api.mate('comp.rod', 'comp.wrist', 3.75, 3.5, 14, 'z', -1)
}

export function serpentine(api, id, center, width, height, depth, rows, zone, reverse = false) {
  const { part, box, bank, tube } = api
  const [across, up, back] = center, sign = reverse ? -1 : 1
  const pack = part(`${id}.fins`, '钎焊铝翅片组', 'fin', [0, 0, 0], { zone })
  const count = Math.floor(width / 5.4)
  bank(pack, center, [1, height, depth], Array.from({ length: count }, (_, index) => [(index - (count - 1) / 2) * (width - 7) / (count - 1), 0, 0]))
  for (const vertical of [-1, 1]) box(pack, [across, up + vertical * (height / 2 - 1), back], [width, 2, depth], 'alu')
  const face = back + sign * (depth / 2 + 1)
  const sheet = part(`${id}.plate`, '导热集流底板', 'alu', [0, 0, 14 * sign], { zone })
  if (reverse) {
    const grille = rect(width, height, 2)
    for (let row = 0; row < rows - 1; row++) slot(grille, 0, -height / 2 + 10 + (row + .5) * (height - 20) / (rows - 1), width - 12, 11, 1.5)
    api.plate(sheet, [across, up, face], grille, 2, 'z', 'titanium', 3)
  } else box(sheet, [across, up, face], [width, height, 2])
  const coil = part(`${id}.coil`, reverse ? '冷凝蛇形铜管束' : '蒸发盘管', 'copper', [0, 0, 38 * sign], { zone, circuit: true })
  const step = (height - 20) / (rows - 1), radius = Math.min(4, step * .27), points = []
  for (let row = 0; row < rows; row++) {
    const side = row % 2 ? 1 : -1, level = up - height / 2 + 10 + row * step
    for (const end of [side, -side]) points.push([across + end * (width / 2 + 8), level, face + sign * (radius + 1)])
  }
  tube(coil, points, radius, null, step / 2, 7)
  return { pack, coil, points }
}

export function plant(api) {
  const { part, box, cylinder, fastener, tube, hoop } = api
  const pan = part('plant.deck', '机组抽拉承载底板', 'zinc', [0, -115, 0], { zone: 'deck' })
  box(pan, [0, 42, -180], [850, 4, 270], null, 1.8)
  for (const across of [-417, 417]) box(pan, [across, 48, -180], [5, 8, 258], 'alu', 1)
  compressor(api)
  const radiator = serpentine(api, 'cond', [-310, 163, -192], 172, 208, 66, 12, 'radiator', true)
  for (const [end, level] of [['base', 51.5], ['crown', 274.5]]) {
    const mount = part(`cond.${end}`, '换热器折弯安装梁', 'zinc', [0, end === 'base' ? -22 : 22, 0], { zone: 'radiator' })
    box(mount, [-310, level, -192], [182, 15, 82], null, 2)
    for (const across of [-385, -235]) {
      const bolt = part(`cond.${end}.${-across}`, '冷凝器支架螺钉', 'screw', [0, end === 'base' ? -22 : 22, -22], { zone: 'radiator', pn: 'M4-08-FL' })
      fastener(bolt, [across, level, -233], 4, 'z', -1)
    }
  }
  impeller(api, 'cond.air', [-105, 152, -189], 78, 'condenser', 'blower', true)
  const stand = part('cond.plinth', '风机减振支架', 'zinc', [0, -16, 0], { zone: 'blower' })
  box(stand, [-105, 56, -189], [140, 24, 32], null, 2)
  const collector = part('plant.tray', '蒸发接水盘', 'pp', [0, 0, 70], { zone: 'tray' })
  api.bin(collector, [0, 44, -70], [705, 34, 46], 3)
  const controls = (id, title, mat, offset) => part(`plant.${id}`, title, mat, offset, { zone: 'manifold', circuit: true })
  const drier = controls('filter', '分子筛干燥过滤器', 'brass', [0, 35, 0])
  cylinder(drier, [106, 290, -202], 13, 103, 'x')
  for (const side of [-1, 1]) {
    cylinder(drier, [106 + side * 57, 290, -202], side < 0 ? 5 : 13, 11, 'x', 'copper', 32, side < 0 ? 13 : 5)
    hoop(drier, [106 + side * 49, 290, -202], 13, 1.3, 'x', 'copper')
  }
  const valve = controls('diverter', '三通步进分流阀体', 'brass', [-25, 0, 0])
  cylinder(valve, [-46, 292, -202], 14, 38)
  cylinder(valve, [-46, 289, -202], 9, 58, 'x')
  for (const across of [-45, -68]) cylinder(valve, [across, 292, -221], 7, 16, 'z', 'brass', 6)
  const winding = controls('solenoid', '电子阀步进线圈', 'enamel', [-25, 30, 0])
  box(winding, [-46, 321, -202], [39, 20, 31], null, 3)
  const line = controls('liquid', '干燥器液管接头', 'copper', [0, 4, 0])
  tube(line, [[43.5, 290, -202], [-17, 290, -202]], 4)
  const bottle = controls('accumulator', '回气储液器', 'copper', [55, 0, 0])
  cylinder(bottle, [278, 248, -200], 17, 100)
  cylinder(bottle, [278, 304, -200], 17, 12, 'y', null, 32, 6)
  cylinder(bottle, [278, 192, -200], 6, 12, 'y', null, 32, 17)
  hoop(bottle, [278, 247, -200], 17, 2, 'y', 'brass')
  const suction = controls('low', '压缩机低压吸气接管', 'copper', [0, 0, -38])
  tube(suction, [[278, 186, -200], [278, 178, -200], [233, 178, -200]], 4, null, 4)
  const inlet = controls('discharge', '高压排气防振弯管', 'copper', [0, 0, -80])
  tube(inlet, [[17, 184, -218], [-3, 184, -218], [-3, 184, -256], [-188, 184, -256], [-188, 69, -256], [-419, 69, -256], [-419, 69, -231], radiator.points[0]], 4, null, 13)
  const outlet = controls('return', '冷凝器出口弯管', 'copper', [0, 0, -54])
  tube(outlet, [radiator.points.at(-1), [-418, 257, -231], [-418, 316, -231], [196, 316, -231], [196, 290, -231], [196, 290, -202], [168.5, 290, -202]], 4)
  const water = part('plant.water', '双路进水电磁阀', 'brass', [65, 0, 24], { zone: 'water' })
  box(water, [365, 283, -188], [70, 26, 38], null, 4)
  for (const across of [348, 382]) {
    cylinder(water, [across, 303, -188], 13, 14, 'y', 'blue')
    cylinder(water, [across, 283, -214], 9, 14, 'z', 'white')
    cylinder(water, [across, 283, -224], 6, 6, 'z', 'blue')
  }
  const bracket = part('plant.feedBracket', '阀组折边安装架', 'zinc', [65, 35, 24], { zone: 'water' })
  box(bracket, [365, 303, -165], [70, 65, 8], null, 1)
}
