import { rect, hole } from '../geometry.js'

export function iceWater(api) {
  const { part, box, cylinder, plate, tube, hoop, bin, fastener } = api
  const ice = (id, title, mat, spread, options) => part(`ice.${id}`, title, mat, spread, { zone: 'ice', ...options })
  const cradle = ice('housing', '制冰机悬挂罩壳', 'liner', [0, 82, 0], { skin: true })
  box(cradle, [-197, 635, 62], [360, 10, 184], null, 4)
  plate(cradle, [-197, 580, -24], hole(rect(360, 100, 4), 101, 40, 5), 12)
  const tray = ice('mold', '压铸铝八格冰模', 'silver', [0, -45, 0])
  bin(tray, [-188, 514, 55], [246, 46, 116], 4, 'alu')
  for (let index = 1; index <= 7; index++) box(tray, [-307 + index * 29.75, 538, 55], [2, 40, 106], null, .8)
  for (const side of [-1, 1]) box(tray, [-188 + side * 105, 542, -10.5], [14, 20, 15], 'alu')
  const pivot = [-188, 593, 55]
  const ejector = ice('rake', '脱冰旋转拨爪轴', 'white', [0, 28, 0], { motion: 'ice', pivot })
  cylinder(ejector, pivot, 6, 250, 'x')
  for (let index = 0; index < 8; index++) box(ejector, [-292 + index * 29.75, 581, 55], [9, 30, 6], null, 2)
  const gear = ice('drive', '脱冰电机减速箱', 'abs', [-51, 22, 0])
  box(gear, [-341, 586, 55], [56, 88, 96], null, 7)
  cylinder(gear, [-341, 590, 106], 18, 6, 'z', 'zinc')
  const bearing = ice('bearing', '拨爪端支座', 'pp', [47, 22, 0])
  box(bearing, [-52, 599, 55], [22, 62, 43], null, 4)
  const arm = ice('sensor', '满冰感应摆臂', 'screw', [0, 0, 55])
  tube(arm, [[-330, 564, 103], [-330, 564, 139], [-330, 499, 139], [-96, 499, 139], [-96, 543, 139], [-96, 543, 113]], 3, null, 8)
  const cup = ice('cup', '制冰进水杯', 'white', [0, 21, 12])
  bin(cup, [-96, 565, 2.5], [45, 48, 40], 3, 'pp')
  const bucket = ice('bucket', '独立储冰盒', 'clear', [0, -113, 0], { motion: 'upperTray', zone: 'bucket', followId: 'drawer' })
  bin(bucket, [-188, 370, 110], [290, 102, 241], 4, 'pp')
  const shield = ice('face', '制冰机前挡盖', 'pp', [0, 0, 85])
  box(shield, [-197, 580, 152], [355, 100, 7], null, 3)
  box(shield, [-197, 582, 156], [270, 8, 2], 'silver')
  for (const side of [-1, 1]) {
    const cap = ice(`bolt${side}`, '制冰机盖锁扣', 'screw', [0, 0, 109], { pn: 'M4-08-FL' })
    fastener(cap, [-197 + side * 161, 609, 155.5], 4.5)
  }
  const water = (id, title, mat, spread) => part(`water.${id}`, title, mat, spread, { zone: 'filter' })
  const cartridge = water('filter', '活性炭旋拧滤芯', 'white', [0, -110, 0])
  cylinder(cartridge, [326, 1025, -220], 32, 330, 'y', null, 48)
  cylinder(cartridge, [326, 854, -220], 24, 12, 'y', null, 48, 32)
  for (const level of [875, 1160]) hoop(cartridge, [326, level, -220], 32, 1.2, 'y', 'silver')
  const lid = water('lid', '旋锁滤座止推环', 'blue', [0, -42, 0])
  cylinder(lid, [326, 1200, -220], 35, 20)
  const head = water('head', '双止回滤座', 'pp', [0, 0, 0])
  box(head, [326, 1240, -230], [84, 60, 100], null, 7)
  for (const [index, across] of [307, 344].entries()) {
    const fitting = water(`collet${index}`, 'PE 管快插接头', 'white', [0, 25, 0])
    cylinder(fitting, [across, 1279, -230], 9, 18, 'y', null, 6)
    cylinder(fitting, [across, 1290, -230], 7, 4, 'y', 'blue')
  }
  const supply = water('supply', '净水器进水 PE 管', 'blue', [57, 55, -21])
  tube(supply, [[382, 283, -227], [382, 283, -266], [394, 283, -266], [394, 1350, -266], [307, 1350, -266], [307, 1350, -230], [307, 1292, -230]], 3.2)
  const returnLine = water('outlet', '净水制冰供水管', 'white', [93, 62, 37])
  tube(returnLine, [[344, 1292, -230], [344, 1318, -230], [344, 1318, -172], [388, 1318, -172], [388, 620, -172], [388, 620, -88], [-96, 620, -88], [-96, 620, 0]], 3.5)
  for (const level of [868, 1142]) {
    const clip = water(`clip${level}`, '水管卡夹', 'pp', [19, 0, -34])
    box(clip, [394, level, -275], [18, 12, 10], null, 1)
  }
}

export function electronics(api) {
  const { part, box, bank, cylinder, helix, tube, fastener, plate } = api
  const board = (id, name, material, spread, options) => part(`ecu.${id}`, name, material, spread, { zone: 'drive', ...options })
  const shell = board('tray', '阻燃电气保护盒底座', 'abs', [0, 0, 46])
  box(shell, [358, 145, -143], [102, 202, 8], null, 3)
  box(shell, [358, 48, -190], [102, 8, 86], null, 2)
  const cover = board('cover', '变频器防护罩', 'titanium', [0, 0, -124], { skin: true })
  box(cover, [358, 145, -238], [102, 202, 10], null, 3)
  bank(cover, [358, 212, -243.8], [70, 3, 1.6], Array.from({ length: 6 }, (_, index) => [0, -7 * index, 0]), 'rubber')
  for (const [prefix, level, height] of [['inverter', 108, 98], ['control', 202, 74]]) {
    const pcb = board(prefix, prefix === 'inverter' ? '变频压缩机驱动 PCB' : '主控制器 PCB', 'pcb', [0, 0, 0], { drives: ['comp.rotor', 'cond.air.rotor', 'fresh.air.rotor', 'frozen.air.rotor'], blockedBy: ['ecu.cover'] })
    box(pcb, [358, level, -158], [96, height, 4], null, .8)
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      const index = `${prefix}.${side}.${end}`, center = [358 + side * 41, level + end * (height / 2 - 7), -151.5]
      const mount = board(`${index}.standoff`, '电路板铜隔离柱', 'brass', [0, 0, 22], { pn: 'PCB-09' })
      cylinder(mount, center, 4, 9, 'z', null, 6)
      const screw = board(`${index}.screw`, '电路板盘头螺钉', 'screw', [0, 0, -32], { pn: 'M3-06' })
      fastener(screw, [center[0], center[1], -160], 3.2, 'z', -1)
    }
  }
  const sink = board('sink', '功率模块铝散热器', 'silver', [0, 0, -53])
  box(sink, [365, 99, -163], [60, 55, 6])
  bank(sink, [365, 99, -183], [1.8, 55, 34], Array.from({ length: 10 }, (_, index) => [(index - 4.5) * 6, 0, 0]))
  for (const level of [89, 116, 185]) {
    const capacitor = board(`capacitor${level}`, '滤波电解电容', 'enamel', [0, 0, -47], { pn: 'EC-470' })
    cylinder(capacitor, [323, level, -178], 8.5, 36, 'z')
    cylinder(capacitor, [323, level, -196.5], 8, 1, 'z', 'alu')
    box(capacitor, [323, level, -197.3], [10, 1, .6], 'titanium')
  }
  const inductor = board('choke', '共模滤波电感', 'coil', [0, 0, -66])
  helix(inductor, [351, 189, -173], 11, 23, 7, 1.5, 'z')
  cylinder(inductor, [351, 189, -172], 8.6, 24, 'z', 'abs')
  const relay = board('relay', '压缩机保护继电器', 'abs', [0, 0, -61])
  box(relay, [383, 190, -174], [22, 35, 28], null, 2)
  const socket = board('socket', '低压信号端子', 'white', [0, 0, -40])
  box(socket, [364, 220, -168], [45, 15, 16], null, 1)
  bank(socket, [364, 220, -177], [2, 9, 2], Array.from({ length: 7 }, (_, index) => [(index - 3) * 6, 0, 0]), 'brass')
  const cable = board('harness', '变频电机屏蔽线束', 'rubber', [-36, 0, -85])
  tube(cable, [[310, 137, -158], [297, 137, -158], [297, 73, -158], [264, 73, -158], [264, 73, -197], [264, 101, -197]], 4)
  tube(cable, [[310, 143, -158], [291, 143, -158], [291, 81, -158], [273, 81, -158], [273, 81, -197], [273, 101, -197]], 2, 'wire')
  const display = (id, label, mat, spread) => part(`hmi.${id}`, label, mat, spread, { zone: 'doorR', followId: 'door', side: 1 })
  const displayPCB = display('board', '右门触控显示板', 'pcb', [0, 0, 196])
  box(displayPCB, [343, 1659, 410], [114, 31, 2], null, .8)
  const touch = display('screen', '温控面板烟熏玻璃', 'enamel', [0, 0, 225])
  box(touch, [343, 1659, 413], [120, 36, 4], null, 1.9)
  for (const [across, segments] of [[310, 'bcfg'], [340, 'g'], [354, 'bc'], [370, 'abcdefg']]) {
    for (const [index, [acrossOffset, up, horizontal]] of [[0, 9, 1], [5, 4.5], [5, -4.5], [0, -9, 1], [-5, -4.5], [-5, 4.5], [0, 0, 1]].entries()) {
      if (segments.includes('abcdefg'[index])) box(touch, [across + acrossOffset, 1659 + up, 415.35], horizontal ? [9, 1.5, .7] : [1.5, 8, .7], 'led')
    }
  }
  const reed = display('reed', '磁感应门开关', 'abs', [0, 0, -98])
  box(reed, [385, 1684, 338], [38, 15, 10], null, 2)
  const loom = part('hmi.loom', '顶铰中空轴线束', 'rubber', [0, 215, 0], { zone: 'doorR', unlock: [0, 42, 0] })
  tube(loom, [[383, 1775, 330], [383, 1775, 378], [440, 1775, 378], [440, 1744.2, 378]], 2.2, null, 7)
  const cableClip = part('hmi.clip', '铰链线束卡扣', 'titanium', [24, 215, 0], { zone: 'doorR', unlock: [0, 42, 0] })
  box(cableClip, [388, 1775, 350], [5.5, 8, 8], null, 1)
}
