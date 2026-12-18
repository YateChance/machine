import { FINGERS, GEAR, JOINTS, LINK_KEYS, PINS, SEGMENTS, TRACKS, COVER_HOLES, PCB_HOLES, FLANGE_HOLES, mechanism } from './dimensions.js'

export const SUBASSEMBLIES = [
  ['wrist_mount', '腕部法兰与快换接口', 'WR'], ['palm_chassis', '掌骨框架与护盖', 'PM'],
  ['palm_actuators', '掌内执行器组', 'ACT'], ...FINGERS.map(finger => [finger.sub, `${finger.name}子总成`, finger.key.toUpperCase()])
].map(([id, name, code]) => ({ id, name, code }))

const grades = {
  alloy: '6061-T6 喷砂铝', dark: '7075-T6 钛灰铝', steel: 'SUS 304', bearing: '440C 轴承钢',
  black: '4140 发黑钢', gold: 'CuSn8 锡青铜', rubber: 'LSR 50A 硅胶', pcb: 'FR-4 沉金板',
  copper: 'H62 镀金黄铜', idler: 'PEEK 450G', cord: 'Dyneema SK78', flex: 'PI / Cu 柔性板'
}
const parts = []
const up = [0, 1, 0], down = [0, -1, 0], front = [0, 0, 1], back = [0, 0, -1], right = [1, 0, 0], left = [-1, 0, 0]
const chassis = 'palm_main_chassis'
const rear = 'palm_dorsal_cover'
const palm = 'palm_chassis'
const wrist = 'wrist_mount'
const actuators = 'palm_actuators'

function register(subassemblyId, instanceId, partNumber, nameZh, nameEn, kind, category, grade, dimensions_mm, mass_g,
  parentInstanceId, blockedBy, socket, stage, axis, distance, mateType = 'Fastened', params = {}) {
  const position = Array.isArray(socket) ? socket : [0, 0, 0]
  const part = { instanceId, partNumber, nameZh, nameEn, subassemblyId, category, kind, material: grades[grade], grade,
    dimensions_mm, mass_g, mateType, parentInstanceId, blockedBy, position_mm: position,
    socket: Array.isArray(socket) ? 'fixed' : socket, stage, explodeAxisLocal: axis, distance_mm: distance,
    disassemblyAxisLocal: axis, stroke_mm: Math.max(12, ...dimensions_mm.map((size, index) => Math.abs(axis[index]) * size + 5)), ...params }
  parts.push(part)
  return instanceId
}

function screw(sub, id, name, parent, socket, axis, diameter, length, blockedBy = [], extra = {}) {
  return register(sub, id, `DIN-912-M${diameter}×${length}`, name, 'Hex socket screw', 'screw', 'fastener', 'steel',
    [diameter * 1.9, diameter * 1.9, length + diameter], +(diameter ** 2 * length * 0.009).toFixed(2), parent, blockedBy,
    socket, 1, axis, 95, 'Concentric+Coincident', { diameter, length, ...extra })
}

const rearScrews = COVER_HOLES.map(([horizontal, height], index) => screw(palm, `palm_dorsal_screw_${index + 1}`, `M2 背盖螺钉 ${index + 1}`, rear, [horizontal, height, -14.4], back, 2, 6))
const frontScrews = COVER_HOLES.map(([horizontal, height], index) => screw(palm, `palm_palmar_screw_${index + 1}`, `M2 掌心螺钉 ${index + 1}`, 'palm_plate', [horizontal, height, 12.9], front, 2, 6))
register(palm, rear, 'PM-04', '掌背检修护盖', 'Dorsal service cover', 'cover', 'housing', 'dark', [80, 66, 5.8], 21.4, chassis, rearScrews, [0, 0, -13], 1, back, 64)
register(palm, 'palm_pad', 'PM-05B', '掌心防滑缓冲垫', 'Palmar grip insert', 'grip', 'sensor', 'rubber', [54, 45, 4], 8.2, 'palm_plate', [], [0, 0, 13.2], 2, front, 85)
register(palm, 'palm_plate', 'PM-05A', '掌心内衬板', 'Palmar liner', 'plate', 'housing', 'alloy', [80, 66, 3], 16.3, chassis, [...frontScrews, 'palm_pad'], [0, 0, 11.5], 1, front, 53)
const boardBolts = PCB_HOLES.map(([horizontal, height], index) => screw(palm, `pcb_screw_${index}`, `M2 板载螺钉 ${index + 1}`, 'palm_pcb', [horizontal, height, -9.3], back, 2, 4, [rear], { stage: 4, distance_mm: 48 }))
register(palm, 'palm_pcb', 'PM-02', '六轴力控驱动母板', 'Drive and sensing PCB', 'pcb', 'electronics', 'pcb', [66, 49, 1.6], 10.6, chassis, boardBolts, [0, 0, -8.5], 4, back, 31)
PCB_HOLES.forEach(([horizontal, height], index) => register(palm, `pcb_post_${index}`, 'PM-03', `绝缘支撑铜柱 ${index + 1}`, 'Board standoff', 'post', 'fastener', 'copper', [4, 4, 5], 0.39, chassis, ['palm_pcb'], [horizontal, height, -5.2], 4, back, 15))

const flangeScrews = FLANGE_HOLES.map(([horizontal, depth], index) => screw(wrist, `wrist_screw_${index}`, `M3 法兰螺钉 ${index + 1}`, 'wrist_flange', [horizontal, 1.6, depth], down, 3, 10, [], { stage: 5, distance_mm: 69 }))
register(wrist, 'wrist_flange', 'WR-01', '快换定位法兰', 'Quick change flange', 'flange', 'frame', 'alloy', [52, 7, 52], 22.4, 'wrist_ring', flangeScrews, [0, 3.5, 0], 5, down, 49)
register(wrist, 'wrist_ring', 'WR-02A', '交叉滚子轴承压环', 'Roller race', 'race', 'bearing', 'steel', [47, 5, 47], 12.1, 'wrist_yoke', ['wrist_flange'], [0, 9.5, 0], 5, down, 33, 'Revolute')
register(wrist, 'wrist_seal', 'WR-02B', '法兰密封圈', 'Flange seal', 'seal', 'seal', 'rubber', [45, 1, 45], 1.2, 'wrist_yoke', ['wrist_ring'], [0, 12.5, 0], 5, down, 24)
register(wrist, 'wrist_connector', 'WR-04A', 'GX12 十二芯航插', 'GX12 connector', 'connector', 'electronics', 'steel', [13, 15, 13], 6.2, 'wrist_yoke', ['wrist_collar'], [0, 7, 0], 5, down, 85)
register(wrist, 'wrist_collar', 'WR-04B', '航插滚花锁环', 'Knurled locking collar', 'collar', 'fastener', 'steel', [17, 4, 17], 2.2, 'wrist_connector', [], [0, 2, 0], 5, down, 99)
const locators = [-1, 1].map((side, index) => register(wrist, `wrist_pin_${index}`, 'WR-05', `腕座定位销 ${index + 1}`, 'Alignment dowel', 'dowel', 'pin', 'steel', [3, 10, 3], 0.55, 'wrist_yoke', ['wrist_ring'], [side * 13, 17, 0], 5, down, 22, 'Concentric+Coincident'))
register(wrist, 'wrist_yoke', 'WR-03', '腕掌连接耳座', 'Wrist yoke', 'yoke', 'frame', 'dark', [58, 13, 34], 19.7, chassis, ['wrist_seal', 'wrist_connector', ...locators], [0, 13, 0], 5, down, 12)

for (const [index, key] of ['cmc', ...FINGERS.map(finger => finger.key)].entries()) {
  const prefix = `${key}_act_`
  const label = `ACT-${index + 1} `
  const actuator = (suffix, code, name, english, kind, grade, dimensions, mass, blockers, axis, distance, mate) =>
    register(actuators, prefix + suffix, `ACT-${code}`, label + name, english, kind, 'drive', grade, dimensions, mass,
      key === 'th' ? 'th_sector' : chassis, blockers, `drive:${suffix}`, 5, axis, distance, mate, { key, channel: index + 1 })
  const bolt = screw(actuators, prefix + 'bolt', label + '抱箍螺钉', prefix + 'clamp', 'drive:bolt', back, 1.6, 5, [rear, 'palm_pcb'], { key, stage: 5, distance_mm: 65, channel: index + 1 })
  const clamp = actuator('clamp', 'B', '安装抱箍', 'Barrel clamp', 'clamp', 'alloy', [14, 6, 14], 1.9, [bolt], back, 52)
  const nut = actuator('nut', 'N', '双耳推力螺母', 'Clevis nut', 'nut', 'gold', [9, 6, 8], 2.3, [clamp, key === 'cmc' ? 'th_pinion' : `${key}_nut_pin`], up, 35, 'Prismatic')
  const spindle = actuator('screw', 'S', '滚柱丝杠', 'Roller screw', 'spindle', 'steel', [3.6, 26, 3.6], 1.62, [nut], up, 16, 'Screw')
  const reducer = actuator('gear', 'G', '行星减速颈座', 'Planetary reducer', 'reducer', 'steel', [10, 6, 10], 2.7, [spindle], front, 24)
  actuator('motor', 'M', '无刷伺服电机', 'Brushless motor', 'motor', 'dark', [10, 23, 10], 10.3, [reducer], down, 29)
}

const thumb = 'finger_thumb'
register(thumb, 'th_cmc_base', 'TH-CMC-01', '对掌斜置基座', 'CMC support', 'cmcBase', 'frame', 'dark', [28, 16, 27], 12.1, chassis, ['th_cmc_shaft', 'th_pinion'], GEAR.center, 5, right, 26)
register(thumb, 'th_pinion', 'TH-Z12', '主动小斜齿轮', 'Opposition pinion', 'pinion', 'gear', 'gold', [10, 4, 10], 1.9, 'cmc_act_screw', [], 'pinion', 4, up, 29, 'Revolute')
register(thumb, 'th_sector', 'TH-Z36', '从动扇形齿圈', 'Opposition sector', 'sector', 'gear', 'steel', [27, 4, 27], 5.1, 'th_cmc_shaft', ['th_base', 'th_pinion', 'th_act_motor'], 'sector', 4, up, 21, 'Revolute')
register(thumb, 'th_cmc_shaft', 'TH-AX', '对掌主轴', 'CMC pivot', 'cmcShaft', 'pin', 'steel', [5, 19, 5], 2.8, 'th_cmc_base', ['th_sector', 'th_cmc_upper', 'th_cmc_lower'], GEAR.center, 3, down, 36, 'Revolute')
for (const side of [-1, 1]) {
  register(thumb, side < 0 ? 'th_cmc_lower' : 'th_cmc_upper', 'TH-MR95', `转台${side < 0 ? '下' : '上'}轴承`, 'CMC bearing', 'cmcBearing', 'bearing', 'bearing', [10, 3, 10], 1.08, 'th_cmc_base', ['th_base'], [38, 40 + side * 5, 11], 3, side < 0 ? down : up, 17, 'Revolute')
}

for (const finger of FINGERS) {
  const { key, sub, lengths, name } = finger
  const design = mechanism(finger)
  const id = suffix => `${key}_${suffix}`
  const member = (suffix, number, zh, en, kind, category, grade, dims, mass, parent, blockers, station, stage, axis, travel, mate = 'Fastened', extra = {}) =>
    register(sub, id(suffix), number, name + zh, en, kind, category, grade, dims, mass, parent, blockers.map(id), `finger:${kind}`, stage,
      axis, travel, mate, { key, station, ...extra })
  member('base', 'FG-BASE', '关节鞍座', 'Knuckle saddle', 'saddle', 'frame', 'dark', [16, 18, 15], 4.34, key === 'th' ? 'th_sector' : chassis,
    ['pp_body', 'mcp_pin', 'coupler1_base_pin'], 0, 2, up, 12)
  for (const [index, joint] of JOINTS.entries()) {
    const label = ` ${joint.toUpperCase()} `
    const segment = `${SEGMENTS[index]}_body`
    const parent = index === 0 ? 'base' : `${SEGMENTS[index - 1]}_body`
    const length = lengths[index]
    const radius = index === 0 ? 6.85 : index === 1 ? 6.25 : 5.6
    const blockers = [`${joint}_pin`, `${joint}_bearing_L`, `${joint}_bearing_R`, `${joint}_idler`, LINK_KEYS[index]]
    if (index < 2) blockers.push(`${JOINTS[index + 1]}_pin`, `${SEGMENTS[index + 1]}_body`, LINK_KEYS[index + 1])
    else blockers.push('sensor')
    if (index === 0) blockers.push('coupler2_base_pin')
    member(segment, `FG-${SEGMENTS[index].toUpperCase()}-${length}`, ['近节指骨', '中节指骨', '远节指骨'][index],
      ['Proximal phalanx', 'Middle phalanx', 'Distal phalanx'][index], index === 2 ? 'tip' : 'bone', 'housing', 'alloy',
      [14.2, length + radius + (index === 2 ? 6 : radius), radius * 2], +(length * 0.156).toFixed(2), id(parent), blockers, index, 2, up, 14 + index * 20, 'Revolute', { length, radius })
    member(`${joint}_eclip`, 'DIN-6799-3', `${label}E 型卡簧`, 'E-clip retainer', 'clip', 'fastener', 'black', [0.6, 6, 6], 0.048,
      id(`${joint}_pin`), [], index, 3, left, 26, 'Concentric+Coincident', { lateral: -7.94 })
    member(`${joint}_pin`, 'FG-PIN-3', `${label}关节销轴`, 'Joint axle', 'axle', 'pin', 'steel', [16.6, 3, 3], 0.98,
      id(parent), [`${joint}_eclip`], index, 3, right, 26, 'Revolute')
    for (const side of [-1, 1]) {
      member(`${joint}_bearing_${side < 0 ? 'L' : 'R'}`, 'FG-MF83', `${label}${side < 0 ? '左' : '右'}法兰轴承`, 'Flanged ball bearing', 'bearing', 'bearing', 'bearing', [2.8, 9.2, 9.2], 0.74,
        id(segment), [`${joint}_pin`], index, 3, side < 0 ? left : right, side < 0 ? 14 : 12, 'Revolute', { lateral: side * 6.1, side })
    }
    member(`${joint}_idler`, 'FG-PL-7', `${label}导向惰轮`, 'Tendon sheave', 'pulley', 'transmission', 'idler', [2.2, 7.5, 7.5], 0.23,
      id(segment), [`${joint}_pin`, 'tendon'], index, 4, left, 10, 'Revolute')
    const span = [design.span, design.primary.span, design.secondary.span][index]
    const lateral = TRACKS[index]
    const direction = lateral < 0 ? left : right
    for (const [endpoint, suffix] of PINS[index].entries()) {
      member(suffix, 'FG-PIN-2', `${['输入', '一级', '二级'][index]}杆${endpoint ? '从动' : '主动'}短销`, 'Connecting pin', 'linkPin', 'pin', 'steel', [5, 2, 2], 0.13,
        id(LINK_KEYS[index]), index === 0 && !endpoint ? ['act_bolt'] : [], index, 3, direction, 15, 'FourBarPin', { lateral, endpoint })
    }
    member(LINK_KEYS[index], `FG-L${index}-${span.toFixed(2)}`, ['主推杆', '一级耦合杆', '二级耦合杆'][index], 'Clevis connecting rod',
      'link', 'transmission', index === 2 ? 'steel' : 'black', [2.0, +(span + 4.4).toFixed(2), 4.4], +(span * 0.043).toFixed(2), id(segment), PINS[index], index, 4,
      direction, 19, 'FourBarPin', { span, lateral })
  }
  const tipLength = lengths[2]
  member('tendon', `FG-TD-${lengths[0] + lengths[1]}`, '编织肌腱索', 'Tendon cable', 'tendon', 'transmission', 'cord', [0.65, lengths.reduce((sum, length) => sum + length) + 10, 0.65], 0.16,
    id('base'), [], 0, 4, back, 24, 'PulleyWrap')
  member('sensor', `FG-FPC-${tipLength}`, '柔性触觉阵列', 'Capacitive array', 'sensor', 'sensor', 'flex', [10.8, tipLength - 2, 0.7], 0.36,
    id('dp_body'), ['pad'], 2, 2, front, 15, 'Fastened', { length: tipLength })
  member('pad', `FG-PAD-${tipLength}`, '硅胶触觉垫', 'Tactile pad', 'pad', 'sensor', 'rubber', [12, tipLength + 1, 4.6], 1.27,
    id('sensor'), [], 2, 2, front, 29, 'Fastened', { length: tipLength })
}

register(palm, chassis, 'PM-01', '主掌骨框架', 'Metacarpal chassis', 'chassis', 'frame', 'alloy', [84, 73, 21], 43.2, null,
  parts.filter(part => part.parentInstanceId === chassis).map(part => part.instanceId), [0, 0, 0], 5, down, 0)

export const BOM = parts
export const BY_ID = new Map(parts.map(part => [part.instanceId, part]))
export const MASS = parts.reduce((sum, part) => sum + part.mass_g, 0)
