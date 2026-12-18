import { rect, slot } from '../geometry.js'

export function cabinet(api) {
  const { part, box, plate, cylinder, helix, fastener, bank } = api
  function panel(id, name, material, center, size, spread, zone, radius = 0, options = {}) {
    const body = part(`case.${id}`, name, material, spread, { zone, skin: true, ...options })
    box(body, center, size, material, radius)
    return body
  }
  const main = panel('pan', '镀锌冲压底盘', 'zinc', [0, 37, 0], [912, 6, 660], [0, -32, 0], 'base', 2, { skin: false })
  for (const depth of [-180, 180]) box(main, [0, 31, depth], [722, 6, 20], 'alu', 2)
  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'L' : 'R', zone = `wall${tag}`
    for (const depth of [-278, 282]) {
      const uid = `${tag}.${depth < 0 ? 'B' : 'F'}`
      const across = side * 404
      const pad = part(`case.shoe.${uid}`, '防滑调平脚垫', 'rubber', [0, -72, 0], { zone: 'base', pn: 'LV-52' })
      cylinder(pad, [across, 5, depth], 26, 10)
      cylinder(pad, [across, 11, depth], 23, 2, 'y', 'zinc')
      const stud = part(`case.stud.${uid}`, '梯形螺纹调平柱', 'screw', [0, -56, 0], { zone: 'base', pn: 'LV-M16' })
      cylinder(stud, [across, 23, depth], 7, 22)
      helix(stud, [across, 22, depth], 7, 17, 6, 1, 'y')
      cylinder(stud, [across, 30.5, depth], 14, 7, 'y', 'alu', 6)
    }
    const wheel = part(`case.wheel.${tag}`, '后移聚氨酯滚轮', 'rubber', [0, -55, 0], { zone: 'base', pn: 'WH-34' })
    cylinder(wheel, [side * 306, 17, -278], 17, 32, 'x')
    for (const face of [-1, 1]) cylinder(wheel, [side * 306 + face * 17, 17, -278], 8.5, 2, 'x', 'screw')
    const outer = panel(`${tag}.skin`, `${side < 0 ? '左' : '右'}拉丝折弯外板`, 'steel', [side * 454, 910.5, 0], [4, 1741, 660], [side * 142, 0, 0], zone, 1.35)
    for (const offset of [-304, 304]) box(outer, [side * 452.8, 910, offset], [1.6, 1714, 13], 'steel', .75)
    box(outer, [side * 448, 188, -322], [8, 282, 5], 'steel', 1)
    panel(`${tag}.insulation`, '侧壁聚氨酯发泡层', 'foam', [side * 434, 1058.5, 0], [36, 1445, 660], [side * 89, 0, 0], zone)
    panel(`${tag}.baseFoam`, '底舱隔热块', 'foam', [side * 434, 188, 146], [36, 296, 368], [side * 86, -16, 0], zone)
    panel(`${tag}.fresh`, '冷藏室内胆侧壁', 'liner', [side * 413, 1239, 25], [6, 1084, 610], [side * 48, 30, 0], zone, .8)
    panel(`${tag}.frozen`, '冷冻室内胆侧壁', 'liner', [side * 413, 516.5, 25], [6, 361, 610], [side * 48, -10, 0], zone)
    panel(`${tag}.step`, '后仓避空台阶衬板', 'liner', [side * 413, 188, 146], [6, 296, 368], [side * 48, -31, 0], zone)
    for (const [index, level] of [63, 675, 1761].entries()) {
      const mount = panel(`plate.${tag}.${index}`, '铰座加强板', 'zinc', [side * 439, level, 333], [32, 34, 6], [side * 100, 0, 30], zone, 1.5)
      for (const vertical of [-1, 1]) {
        const bolt = part(`${mount.instanceId}.${vertical}`, '加强板内六角螺钉', 'screw', [side * 100, 0, 46], { zone, pn: 'M5-CAP' })
        fastener(bolt, [side * 439, level + vertical * 9, 336], 4.5)
      }
    }
    const column = panel(`column.${tag}`, '检修舱折边立柱', 'titanium', [side * 439, 188, -178], [10, 296, 280], [side * 102, -22, -16], zone, 1.6)
    for (const depth of [-312, -50]) box(column, [side * 430, 188, depth], [8, 295, 6], 'zinc')
  }
  panel('roof', '拉丝顶盖', 'steel', [0, 1783, 0], [912, 4, 660], [0, 110, 0], 'roof', 1.6)
  panel('attic', '顶置隔热层', 'foam', [0, 1767, 22], [820, 28, 604], [0, 58, 0], 'roof')
  panel('fascia', '顶梁铝饰条', 'silver', [0, 1767, 327], [820, 28, 6], [0, 58, 42], 'roof', 1)
  panel('ceiling', '冷藏室顶内衬', 'liner', [0, 1750.5, 25], [820, 5, 610], [0, 23, 0], 'roof')
  panel('back', '压纹背板', 'zinc', [0, 1058.5, -327], [832, 1445, 6], [0, 0, -133], 'rear', 1.4)
  panel('rearFoam', '后壁发泡绝热板', 'foam', [0, 1058.5, -305], [832, 1445, 38], [0, 0, -88], 'rear')
  panel('backLiner', '金属匀冷内胆', 'alu', [0, 1058.5, -283], [832, 1445, 6], [0, 0, -36], 'rear')
  const cover = part('case.service', '可拆百叶检修后盖', 'titanium', [0, 0, -164], { zone: 'hatch', skin: true, blockedBy: ['case.lock.L.0', 'case.lock.R.0', 'case.lock.L.1', 'case.lock.R.1'] })
  const profile = rect(904, 296, 3)
  for (const across of [-318, -106, 106, 318]) for (let row = 0; row < 8; row++) slot(profile, across, -98 + row * 28, 188, 14, 3)
  plate(cover, [0, 188, -327.5], profile, 5, 'z', null, 3)
  for (const across of [-318, -106, 106, 318]) bank(cover, [across, 96, -323], [188, 3, 6], Array.from({ length: 8 }, (_, row) => [0, row * 28, 0]), 'alu')
  for (const side of [-1, 1]) for (const [index, level] of [62, 314].entries()) {
    const bolt = part(`case.lock.${side < 0 ? 'L' : 'R'}.${index}`, '后盖快拆锁扣', 'screw', [0, 0, -138], { zone: 'hatch', pn: 'LK-05' })
    fastener(bolt, [side * 438, level, -325], 5, 'z', 1)
  }
  panel('beam', '双温区隔断发泡芯', 'foam', [0, 669, 92], [820, 44, 476], [0, 0, 16], 'beam')
  panel('beamTop', '冷藏内胆底板', 'liner', [0, 694, 92], [820, 6, 476], [0, 22, 16], 'beam', 1)
  panel('beamLower', '冷冻内胆顶板', 'liner', [0, 643.5, 92], [820, 7, 476], [0, -22, 16], 'beam')
  panel('beamEdge', '防凝露中隔梁饰条', 'steel', [0, 670, 334], [820, 54, 8], [0, 0, 54], 'beam', 2)
  panel('floor', '冷冻内胆底板', 'liner', [0, 73, 146], [820, 6, 368], [0, -16, 0], 'sill', 1)
  panel('floorFoam', '底座发泡阻隔层', 'foam', [0, 55, 132], [820, 30, 340], [0, -28, 0], 'sill')
  panel('step', '机械仓绝热隔板', 'liner', [0, 206, -31], [820, 260, 14], [0, 0, -22], 'sill')
  panel('deck', '机舱顶部绝热隔板', 'zinc', [0, 338, -115], [820, 4, 172], [0, 0, -46], 'sill')
  const kick = part('case.intake', '踢脚进风格栅', 'titanium', [0, -16, 65], { zone: 'sill' })
  for (const level of [42, 51, 60, 68]) box(kick, [0, level, 316], [810, 4, 28], null, 1)
  for (const across of [-394, -197, 0, 197, 394]) box(kick, [across, 55, 315], [5, 30, 25])
}
