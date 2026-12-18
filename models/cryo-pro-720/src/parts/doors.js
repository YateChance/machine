import { Shape } from 'three'
import { rect, slot, hole } from '../geometry.js'

export function seal(api, item, center, width, height, thickness) {
  const profile = slot(rect(width, height, 13), 0, 0, width - 26, height - 26, 7)
  api.plate(item, center, profile, thickness)
  const stripe = slot(rect(width - 5, height - 5, 11), 0, 0, width - 12, height - 12, 9)
  api.plate(item, [center[0], center[1], center[2] - thickness / 2 - .15], stripe, .3, 'z', 'titanium')
}

export function doors(api) {
  const { part, plate, box, cylinder, ring, fastener, bin, helix, tube } = api
  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'L' : 'R', word = side < 0 ? '左' : '右', zone = `door${tag}`
    const door = (id, label, mat, spread, options) => part(`${tag}.${id}`, word + label, mat, spread, { zone, side, followId: 'door', ...options })
    const across = side * 229.5, level = 1224, grip = side * 53
    const panel = door('face', '门拉丝外蒙皮', 'steel', [0, 0, 149], { skin: true, separated: true, blockedBy: [`${tag}.handle`, `${tag}.capTop`, `${tag}.capBottom`] })
    const sheet = slot(rect(449, 1032, 5), grip - across, 8, 37, 746, 8)
    plate(panel, [across, level, 406], sheet, 6)
    for (const edge of [-1, 1]) box(panel, [across + edge * 222.5, level, 376], [4, 1024, 54], 'steel', 1.6)
    const core = door('foam', '门发泡隔热芯', 'foam', [0, 0, 40], { skin: true, blockedBy: [`${tag}.face`] })
    plate(core, [across, level, 376], slot(rect(440.5, 1032, 3), grip - across, 8, 39, 748, 7), 53.7)
    const back = door('liner', '门热成型内衬', 'liner', [0, 0, -10], { skin: true })
    box(back, [across, level, 346], [449, 1032, 6], null, 2)
    const handle = door('handle', '门内嵌把手边框', 'titanium', [0, 0, 192])
    plate(handle, [grip, level + 8, 419.5], slot(rect(48, 760, 10), 0, 0, 36, 744, 6), 21)
    const recess = door('well', '门深拉把手槽', 'abs', [0, 0, 104], { separated: true })
    plate(recess, [grip, level + 8, 370], rect(38, 747, 7), 4)
    plate(recess, [grip, level + 8, 387.5], slot(rect(38, 747, 7), 0, 0, 32, 741, 5), 31)
    box(recess, [grip + side * 10, level + 8, 374], [6, 730, 4], 'titanium', 1)
    const gasket = door('seal', '门磁性密封条', 'rubber', [0, 0, -50])
    seal(api, gasket, [side * 223, level, 336.65], 428, 1020, 12.7)
    for (const top of [true, false]) {
      const name = top ? '上' : '下', suffix = top ? 'Top' : 'Bottom', sign = top ? 1 : -1
      const cap = door(`cap${suffix}`, `门${name}装饰端盖`, 'titanium', [0, sign * 34, 0])
      box(cap, [across, top ? 1742 : 706, 376], [449, 4, 66], null, 1.8)
      const hinge = (id, label, mat, spread, options) => part(`${tag}.${suffix}.${id}`, word + name + label, mat, spread, { zone, side, ...options })
      const base = top ? 1744 : 704, axis = side * 440, at = distance => [axis, base + distance * sign, 378]
      const arm = hinge('arm', '重载铰链钢臂', 'zinc', [0, 66 * sign, 0], { blockedBy: [`${tag}.${suffix}.pin`] })
      const outline = hole(rect(50, 66, 6), 10 * side, -5, 9.25)
      plate(arm, [430 * side, base + sign * 3.5, 373], outline, 7, 'y', null, 24)
      const bush = hinge('bush', '含油黄铜轴套', 'brass', [0, 93 * sign, 0])
      ring(bush, at(3.5), 8.96, 6.25, 7, 'y', null, 24)
      const pin = hinge('pin', '中空铰链轴销', 'screw', [0, 144 * sign, 0], { unlock: [0, 14 * sign, 0] })
      const journal = ring(pin, at(6), 6, 3, 12, 'y', null, 24)
      journal.userData.turning = { outer: 6, axis: 'z' }
      const cam = hinge('cam', '尼龙闭门凸轮垫圈', 'white', [0, 119 * sign, 0], { unlock: [0, 14 * sign, 0] })
      ring(cam, at(9.5), 11, 6.3, 5, 'y', 'white', 24)
      const collar = hinge('washer', '止推压圈', 'alu', [0, 158 * sign, 0], { unlock: [0, 14 * sign, 0] })
      ring(collar, at(13), 10, 3.2, 2, 'y')
      api.mate(arm.instanceId, bush.instanceId, 9.25, 8.96, 7, 'y', sign)
      bush.frame.children[0].userData.turning = { outer: 8.96, axis: 'z' }
      api.mate(bush.instanceId, pin.instanceId, 6.25, 6, 7, 'y', sign)
      for (const [index, depth] of [349, 396].entries()) {
        const bolt = hinge(`bolt${index}`, '安装螺钉', 'screw', [0, 89 * sign, 0], { pn: 'M6-HG' })
        fastener(bolt, [side * 414, base + sign * 7, depth], 4.8, 'y', sign)
      }
      if (top) {
        const cover = hinge('cover', '可拆铰链护盖', 'titanium', [0, 181, 0], { unlock: [0, 14, 0] })
        plate(cover, [side * 427, 1762, 373], hole(rect(57, 70, 5), side * 13, -5, 3.5), 8, 'y')
        plate(cover, [side * 427, 1767, 375], hole(rect(45, 48, 4), side * 13, -3, 3.5), 2, 'y', 'steel')
        const link = hinge('link', '铰链加强连接片', 'zinc', [0, 98, -20])
        box(link, [side * 436, 1754.5, 345], [28, 7, 10], null, 1)
      }
    }
    for (const [index, height] of [779, 1097, 1420].entries()) {
      const rack = door(`bin${index}`, `门${index + 1}号透明瓶框`, 'clear', [0, (index - 1) * 40, -123], { pn: 'DB-330' })
      bin(rack, [side * 222, height, 284.5], [330, 112, 115], 4)
      const rail = door(`trim${index}`, '门瓶框防跌落包边', 'silver', [0, (index - 1) * 40, -147], { pn: 'DB-CAP' })
      box(rail, [side * 222, height + 102, 225], [314, 12, 4], null, 1)
      for (const mountSide of [-1, 1]) {
        const hook = door(`hook${index}.${mountSide}`, '门搁架承托卡扣', 'pp', [0, (index - 1) * 40 - 14, -79], { pn: 'DB-J' })
        box(hook, [side * 222 + mountSide * 146, height - 6, 324], [22, 12, 38], null, 2)
      }
    }
  }
  const flap = (id, name, mat, spread, options) => part(`mullion.${id}`, name, mat, spread, { zone: 'doorL', followId: 'door', side: -1, motion: 'mullion', ...options })
  const body = flap('panel', '翻转中梁密封翼', 'pp', [0, 0, -81])
  box(body, [0, 1224, 322], [64, 982, 10], null, 2)
  const heater = flap('heater', '中梁防凝露加热带', 'copper', [0, 0, -111])
  tube(heater, [[-18, 750, 314.8], [-18, 1700, 314.8], [18, 1700, 314.8], [18, 750, 314.8]], 2, null, 16)
  const shoe = flap('follower', '导向凸轮从动销', 'white', [0, 22, -81])
  cylinder(shoe, [-14, 1728, 322], 4, 26)
  const track = part('mullion.track', '中梁弧形导向槽', 'liner', [0, 73, -138], { zone: 'doorL', unlock: [0, 10, 0] })
  const throat = new Shape()
  throat.moveTo(-32, -25).lineTo(-7.95, -25).lineTo(-6.35, -19).lineTo(-6.35, -17)
  throat.absarc(-2, -17, 4.35, Math.PI, 0, true)
  throat.lineTo(2.8, -21).lineTo(3.4, -25).lineTo(32, -25).quadraticCurveTo(37, -25, 37, -20)
  throat.lineTo(37, 20).quadraticCurveTo(37, 25, 32, 25).lineTo(-32, 25).quadraticCurveTo(-37, 25, -37, 20)
  throat.lineTo(-37, -20).quadraticCurveTo(-37, -25, -32, -25).closePath()
  plate(track, [-12, 1742.5, 305], throat, 11, 'y', null, 16)
  for (const [index, level] of [725, 1723].entries()) {
    const knuckle = flap(`hinge${index}`, '中梁弹簧铰耳', 'titanium', [-25, 0, -81], { motion: 'fixed', pn: 'ML-B' })
    box(knuckle, [-32, level + (index ? 10 : -10), 324], [10, 4, 12], null, .6)
    const spring = flap(`spring${index}`, '中梁复位扭簧', 'brass', [-8, 0, -81], { pn: 'ML-SP' })
    helix(spring, [-32, level, 322], 2.4, 14.4, 7, .7, 'y')
  }
}
