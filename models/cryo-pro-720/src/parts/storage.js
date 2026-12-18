import * as THREE from 'three'
import { rect, slot } from '../geometry.js'
import { turn } from '../kin.js'
import { seal } from './doors.js'

function gearShape(teeth, radius) {
  const shape = new THREE.Shape()
  for (let index = 0; index < teeth; index++) for (const [step, change] of [[0, -1.4], [.15, -1.4], [.31, 1.2], [.62, 1.2], [.79, -1.4]]) {
    const angle = turn * (index + step) / teeth
    shape[index || step ? 'lineTo' : 'moveTo']((radius + change) * Math.cos(angle), (radius + change) * Math.sin(angle))
  }
  shape.closePath()
  return shape
}
export function drawer(api) {
  const { part, box, plate, bin, bank, cylinder, fastener, add } = api
  const sliding = (id, title, material, spread, options) => part(`drawer.${id}`, title, material, spread, { motion: 'drawer', zone: 'drawer', ...options })
  const shell = sliding('face', '冷冻抽屉拉丝面板', 'steel', [0, 0, 151], { skin: true, blockedBy: ['drawer.handle'] })
  plate(shell, [0, 358, 405], slot(rect(908, 554, 6), 0, 220, 646, 40, 6), 8)
  for (const side of [-1, 1]) box(shell, [side * 452, 358, 375], [4, 544, 52], null, 1)
  const core = sliding('core', '冷冻门真空发泡芯', 'foam', [0, 0, 62], { skin: true, blockedBy: ['drawer.face'] })
  plate(core, [0, 358, 375], slot(rect(900, 554, 4), 0, 220, 648, 42, 5), 52)
  for (const sign of [-1, 1]) {
    const strip = sliding(`cap${sign}`, '冷冻门封边条', 'titanium', [0, sign * 18, 62], { skin: true })
    box(strip, [0, 358 + sign * 278, 375], [904, 2, 52], null, .8)
  }
  const inner = sliding('liner', '冷冻抽屉内胆', 'liner', [0, 0, 14], { skin: true })
  box(inner, [0, 358, 346], [908, 554, 6], null, 2)
  const handle = sliding('handle', '横向内嵌拉手', 'titanium', [0, 0, 170])
  plate(handle, [0, 578, 419.5], slot(rect(670, 58, 9), 0, 0, 645, 39, 5), 21)
  const grip = sliding('well', '防滑手槽', 'abs', [0, 0, 110])
  box(grip, [0, 578, 367], [646, 40, 4], null, 2)
  plate(grip, [0, 578, 385], slot(rect(646, 40, 6), 0, 0, 638, 33, 4), 32)
  const gasket = sliding('seal', '冷冻抽屉磁性门封', 'rubber', [0, 0, 4])
  seal(api, gasket, [0, 358, 336.65], 824, 544, 12.7)
  const lower = sliding('basket', '深冷冻储物篮', 'pp', [0, -80, -55])
  bin(lower, [0, 119, 159], [762, 148, 340], 5)
  bank(lower, [0, 185, 330], [4, 126, 2], Array.from({ length: 27 }, (_, index) => [(index - 13) * 27, 0, 0]), 'alu')
  const divider = sliding('partition', '可调冷冻隔板', 'liner', [0, 76, -55])
  box(divider, [-54, 194, 159], [7, 140, 329], null, 2)
  const upper = sliding('tray', '独立上层滑篮', 'clear', [0, 58, -55], { motion: 'upperTray' })
  bin(upper, [0, 366, 128], [756, 114, 388], 4)
  const pivot = [0, 312, 64]
  const shaft = sliding('shaft', '防偏斜同步横轴', 'zinc', [0, 0, -55], { pivot, motion: 'gear' })
  cylinder(shaft, pivot, 6, 776, 'x')
  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'L' : 'R', label = side < 0 ? '左' : '右'
    const rail = (id, title, material, across, motion, up = 0) => part(`${tag}.rail.${id}`, label + title, material, [side * across, up, -55], { zone: 'drawer', motion, pn: `SL-${id.toUpperCase()}` })
    const stationary = rail('fixed', '折弯定轨', 'zinc', 128, 'fixed')
    box(stationary, [side * 407.5, 202, 151], [5, 87, 342], null, .8)
    for (const level of [160, 244]) box(stationary, [side * 398, level, 151], [14, 3, 342], 'alu', .7)
    const middle = rail('mid', '伸缩中轨', 'alu', 80, 'middle')
    box(middle, [side * 396, 202, 151], [6, 72, 342], null, 1)
    const mobile = rail('inner', '抽屉随动轨', 'zinc', 36, 'drawer')
    box(mobile, [side * 384, 202, 151], [6, 58, 342], null, 1)
    for (const level of [178, 226]) box(mobile, [side * 384, level, 151], [6, 4, 336], 'titanium')
    for (const [index, across] of [402, 390].entries()) {
      const cage = rail(`cage${index}`, '滚珠保持架', 'titanium', index ? 58 : 102, index ? 'cageInner' : 'cageOuter')
      for (const level of [187, 217]) {
        box(cage, [side * across, level - 4, 151], [4, 2, 144], null, .6)
        for (let offset = -6; offset <= 6; offset++) add(cage, new THREE.SphereGeometry(2.97, 10, 7), [side * across, level, 151 + offset * 11], 'screw', undefined, 'ball')
      }
    }
    for (const [index, depth] of [12, 283].entries()) {
      const bolt = rail(`bolt${index}`, '滑轨梅花螺钉', 'screw', 15, 'drawer', -75)
      fastener(bolt, [side * 384, 173, depth], 2.8, 'y', -1)
    }
    const limit = rail('stop', '聚酰胺防脱止挡', 'abs', 129, 'fixed', -22)
    box(limit, [side * 400, 152.5, 309], [17, 12, 22], null, 2)
    const bracket = rail('holder', '抽屉前连接片', 'zinc', 36, 'drawer', 0)
    bracket.spread[2] = -31
    box(bracket, [side * 371, 196, 336], [27, 94, 14], null, 2)
    const rack = rail('rack', '防偏同步齿条', 'titanium', 97, 'fixed', -41)
    box(rack, [side * 399, 290, 151], [22, 9, 340], null, 1)
    bank(rack, [side * 396, 295.5, 151], [12, 2, 3.1], Array.from({ length: 53 }, (_, index) => [0, 0, (index - 26) * Math.PI * 2]), 'pp')
    const pinion = rail('pinion', '同步直齿轮', 'white', 52, 'gear')
    pinion.pivot = pivot
    plate(pinion, [side * 394, 312, 64], gearShape(14, 14), 12, 'x')
    cylinder(pinion, [side * 402, 312, 64], 8, 4, 'x', 'zinc')
    const post = rail('carrier', '同步轴中轨轴承座', 'alu', 82, 'middle', 10)
    box(post, [side * 385, 272, 64], [6, 68, 9], null, 1)
    box(post, [side * 390.5, 237, 64], [5, 4, 9], null, .5)
    const runner = rail('runner', '上滑篮导向槽', 'pp', 37, 'drawer', 34)
    box(runner, [side * 369, 360, 156], [23, 12, 362], null, 2)
    box(runner, [side * 369, 347, 338], [23, 30, 10], null, 2)
  }
}

export function interior(api) {
  const { part, plate, box, bin, fastener } = api
  const shelfPart = (id, title, material, shift, options) => part(`cold.${id}`, title, material, shift, { zone: 'shelves', ...options })
  for (const side of [-1, 1]) {
    const column = shelfPart(`rack${side}`, '金属悬臂卡槽条', 'alu', [side * 64, 0, -85], { pn: 'SR-940' })
    const profile = rect(28, 940, 3)
    for (let index = 0; index < 34; index++) slot(profile, 0, (index - 16.5) * 27, 7, 15, 1)
    plate(column, [side * 369, 1210, -139], profile, 10, 'z', null, 2)
    for (const [index, level] of [755, 1665].entries()) {
      const lug = shelfPart(`anchor${side}.${index}`, '挂条安装耳', 'zinc', [side * 98, 0, -85], { pn: 'SR-B' })
      box(lug, [side * 396.5, level, -139], [27, 21, 10], null, 1)
      const bolt = shelfPart(`bolt${side}.${index}`, '挂条锁紧螺钉', 'screw', [side * 98, 0, -55], { pn: 'M4-08-FL' })
      fastener(bolt, [side * 395, level, -134], 4)
    }
  }
  for (const [index, level] of [955, 1198, 1436, 1620].entries()) {
    const change = (level - 1210) * .26
    const create = (id, title, mat, offset, settings) => shelfPart(`${index}.${id}`, title, mat, [offset[0], offset[1] + change, offset[2]], settings)
    const split = index === 2
    const shelf = create('glass', split ? '半层钢化玻璃后板' : '钢化玻璃层板', 'glass', [0, 18, 0])
    box(shelf, [0, level, split ? -50 : 31], [773, 7, split ? 166 : 328], null, 2)
    if (split) {
      const front = create('front', '可滑移半层玻璃', 'glass', [0, 40, 19], { motion: 'shelf' })
      box(front, [0, level + 9, 114], [773, 7, 162], null, 2)
    }
    const trim = create('trim', '层板铝制前包边', 'silver', [0, split ? 40 : 18, 54], { motion: split ? 'shelf' : 'fixed' })
    box(trim, [0, level + (split ? 10 : 0), 198.5], [774, split ? 8 : 14, 7], null, 1)
    box(trim, [0, level + (split ? 9 : 0), 202.6], [752, 4, 1.2], 'edge')
    for (const side of [-1, 1]) {
      const bracket = create(`cantilever${side}`, '斜撑悬臂挂钩', 'alu', [side * 38, -16, 0], { pn: 'CA-330' })
      box(bracket, [side * 369, level - 9, 30], [15, 11, 328], null, 1.6)
      const brace = new THREE.Shape()
      brace.moveTo(0, 0); brace.lineTo(-225, 0); brace.lineTo(0, -41); brace.closePath()
      plate(bracket, [side * 369, level - 14.5, -134], brace, 6, 'x')
      if (split) box(bracket, [side * 369, level + 1, 117], [14, 9, 150], 'pp')
    }
  }
  for (const side of [-1, 1]) {
    const across = side * 193
    const crisper = (id, name, mat, spread) => shelfPart(`crisper${side}.${id}`, name, mat, spread, { motion: 'crisper' })
    const body = crisper('tub', '透明控湿果蔬抽屉', 'clear', [side * 30, -86, 0])
    bin(body, [across, 716, 35], [378, 175, 319], 5)
    const grip = crisper('handle', '果蔬抽屉拉手', 'silver', [side * 30, -86, 39])
    box(grip, [across, 874, 201.5], [366, 21, 14], null, 3)
    box(grip, [across, 880, 209.5], [325, 4, 2], 'titanium')
    const vent = crisper('vent', '湿度调节滑阀', 'titanium', [side * 30, -86, 28])
    const frame = rect(90, 15, 3)
    for (let step = -3; step <= 3; step++) slot(frame, step * 11, 0, 6, 10, 2)
    plate(vent, [across, 830, 196.5], frame, 4)
    box(vent, [across - side * 21, 830, 201], [16, 14, 5], 'pp', 2)
    for (const end of [-1, 1]) {
      const glide = shelfPart(`guide${side}.${end}`, '果蔬盒底滑道', 'pp', [side * 30, -103, 0], { pn: 'CS-335' })
      box(glide, [across + end * 153, 706.5, 36], [22, 19, 320], null, 3)
    }
  }
  const socket = shelfPart('lamp', '顶置照明基板', 'alu', [0, 132, 0])
  box(socket, [0, 1744, 120], [622, 8, 54], null, 3)
  const lamp = shelfPart('diffuser', 'LED 匀光灯罩', 'led', [0, 113, 0])
  box(lamp, [0, 1735, 120], [604, 10, 47], null, 4)
}
