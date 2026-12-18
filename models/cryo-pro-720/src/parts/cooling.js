import * as THREE from 'three'
import { impeller, serpentine } from './plant.js'
import { rect, slot } from '../geometry.js'

export function cooling(api) {
  const { part, box, bank, plate, tube, cylinder, ring, fastener } = api
  const line = (id, title, material, shift, options) => part(`loop.${id}`, title, material, shift, { zone: 'pipes', circuit: !id.startsWith('drain') && !options?.sleeve, ...options })
  for (const fresh of [true, false]) {
    const tag = fresh ? 'fresh' : 'frozen', label = fresh ? '冷藏' : '冷冻'
    const module = (id, title, material, spread, options) => part(`${tag}.${id}`, label + title, material, spread, { zone: tag, ...options })
    const level = fresh ? 1060 : 484, height = fresh ? 496 : 204, thickness = fresh ? 58 : 62
    const { points } = serpentine(api, tag, [0, level, -280 + thickness / 2], 422, height, thickness, fresh ? 24 : 12, tag)
    const [start, end] = [points[0], points.at(-1)]
    const low = level - height / 2, high = level + height / 2
    const inletX = fresh ? -354 : -317, outletX = fresh ? -396 : -378, port = fresh ? -68 : -45
    const behind = fresh ? -268 : -251
    const eev = line(`${tag}.eev`, label + '电子膨胀阀', 'brass', [fresh ? -70 : -40, 0, -64])
    cylinder(eev, [inletX, low - 4, behind], 9, 42, 'y')
    cylinder(eev, [inletX, low - 9, behind], 11, 14, 'y', 'enamel')
    cylinder(eev, [inletX, low + 15, behind], 9.5, 4, 'y', 'brass', 6)
    const supply = line(`${tag}.supply`, label + '节流供液管', 'copper', [0, 0, fresh ? -16 : -19])
    const supplyY = fresh ? 292 : 280
    tube(supply, [[port, 292, -229], [port, 292, -239], [port, supplyY, behind], [inletX, supplyY, behind], [inletX, low - 25, behind]], 3.5, null, 6)
    const feed = line(`${tag}.capillary`, label + '蒸发入口管', 'copper', [-41, 0, 22])
    tube(feed, [[inletX, low + 17, behind], [inletX, low + 34, behind], [inletX, low + 34, start[2]], [inletX + 31, start[1], start[2]], start], 3.3)
    const suction = line(`${tag}.return`, label + '低压回气立管', 'copper', [fresh ? -138 : -108, 0, -22])
    const lane = fresh ? -238 : -222
    tube(suction, [end, [outletX, end[1], end[2]], [outletX, end[1], lane], [outletX, 329, lane], [outletX, 329, fresh ? -297 : -280], [278, 329, fresh ? -297 : -280]], 4.5, null, 11)
    const length = end[1] - 394
    for (const side of [-1, 1]) {
      const insulation = line(`${tag}.sleeve${side}`, label + '回气保温半壳', 'rubber', [fresh ? -138 : -108, 0, -22 + side * 24], { sleeve: true })
      const profile = new THREE.Shape(), angle = side > 0 ? Math.PI : 0
      profile.absarc(0, 0, 9, angle, angle + Math.PI, false)
      profile.absarc(0, 0, 4.85, angle + Math.PI, angle, true)
      profile.closePath()
      plate(insulation, [outletX, 359 + length / 2, lane], profile, length, 'y', null, 16)
    }
    for (const [index, up] of [low + 55, high - 55].entries()) {
      const tab = module(`lug${index}`, '折边安装卡扣', 'zinc', [48, 0, 0], { pn: 'HX-CL' })
      box(tab, [226, up, -247], [30, 24, 20], null, 2)
      box(tab, [233, up, -268.5], [16, 24, 23], null, 1)
      const screw = module(`bolt${index}`, '盘管固定螺钉', 'screw', [48, 0, 30], { pn: 'M4-08-FL' })
      fastener(screw, [230, up, -237], 4.8)
    }
    const heat = module('heater', '化霜加热管', 'silver', [0, -35, 88])
    tube(heat, [[-198, low + 59, -200], [-198, low + 4, -200], [198, low + 4, -200], [198, low + 59, -200]], 4.5)
    const trough = module('gutter', '化霜接水槽', 'pp', [0, -30, 0])
    box(trough, [0, low - 12, -240], [428, 4, 80], null, 1)
    box(trough, [0, low - 5, -202], [428, 10, 4], null, 1)
    for (const side of [-1, 1]) box(trough, [side * 198, low + 22, -206], [14, 8, 3], 'zinc')
    const sensor = module('sensor', '化霜温控保险丝', 'white', [0, 21, 0])
    cylinder(sensor, [154, high + 6, -247], 6, 44, 'x')
    for (const side of [-1, 1]) cylinder(sensor, [154 + 24 * side, high + 6, -247], 5, 4, 'x', 'brass')
    const fan = fresh ? [0, 1462, -228] : [308, 495, -226]
    const radius = fresh ? 81 : 59
    impeller(api, `${tag}.air`, fan, radius, tag, `${tag}Fan`)
    const stand = module('duct', '循环风道背座', 'pp', [0, 0, -26])
    for (const offset of [-1, 1]) box(stand, [fan[0] + offset * (radius + 3), fan[1], (-280 + fan[2] - 11) / 2], [5, radius * 1.3, fan[2] + 269], null, 1)
    const tower = module('tower', '多层导风塔', 'liner', [0, 0, 142], { skin: true })
    const panelY = fresh ? 1210 : 489, panelHeight = fresh ? 950 : 280, width = fresh ? 520 : 758
    const front = rect(width, panelHeight, 16)
    const levels = fresh ? [-390, -180, 36, 232, 386] : [-74, 64]
    for (const offset of levels) for (const side of [-1, 1]) {
      for (const row of [-1, 0, 1]) slot(front, side * width * .273, offset + row * 17, width * .34, 9, 3)
      bank(tower, [side * width * .273, panelY + offset - 5, -154], [width * .35, 2, 10], [[0, -17, 0], [0, 0, 0], [0, 17, 0]], 'alu')
    }
    plate(tower, [0, panelY, -160], front, 5, 'z', null, 3)
    for (const side of [-1, 1]) {
      const clip = module(`support${side}`, '风道弹性卡座', 'pp', [side * 18, 0, 62], { pn: 'AT-L' })
      const rear = -280 + thickness + 2
      box(clip, [side * 168, low + 10 + (height - 20) * 1.5 / (fresh ? 23 : 11), (rear - 162.5) / 2], [16, 6, -162.5 - rear], null, 1)
    }
    if (fresh) {
      const pivot = [0, 1360, -191]
      const vane = module('damper', '电动混风门挡板', 'alu', [0, 41, 54], { motion: 'shutter', pivot })
      box(vane, pivot, [280, 41, 4], null, 1)
      cylinder(vane, pivot, 4, 298, 'x', 'zinc')
      const servo = module('servo', '风门执行器', 'abs', [63, 41, 54])
      box(servo, [170, 1360, -191], [42, 44, 57], null, 3)
    }
  }
  const collector = line('collector', '双路回气总管', 'copper', [52, 0, -60])
  tube(collector, [[278, 329, -297], [294, 329, -297], [294, 329, -200], [278, 329, -200], [278, 310, -200]], 4.5, null, 8)
  tube(collector, [[278, 329, -280], [294, 329, -280]], 4.5)
  const drain = line('drain', '冷凝水排水软管', 'pp', [60, 0, 18])
  tube(drain, [[214, 800, -224], [232, 800, -224], [232, 355, -224], [232, 320, -224], [232, 320, -92], [304, 320, -92], [304, 259, -92]], 2.8)
  const tail = line('drainTail', '接水盘排水延长管', 'pp', [0, 0, -36], { zone: 'tray' })
  tube(tail, [[304, 259, -92], [304, 84, -92]], 2.8)
  tube(drain, [[214, 370, -224], [232, 370, -224]], 5)
}
