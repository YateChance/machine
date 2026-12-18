export const rad = Math.PI / 180
export const turn = 2 * Math.PI
export const design = Object.freeze({ width: 912, height: 1785, depth: 760, hingeX: 440, hingeZ: 378, stroke: 380, radius: 10, rod: 46, gearRadius: 14, doorStop: 105, camStop: 25 })
export const defaults = Object.freeze({ crankAngle: 0, rpm: 2850, leftDoor: 0, rightDoor: 0, freezerDrawer: 0, crisperDrawer: 0, damper: .7, iceHarvest: 0, ambientTempC: 25, defrost: false, branch: 'both', power: true, feed: true, airflow: true, loadKg: 24, shelf: 0, tray: 0 })
export const clamp = (value, lower = 0, upper = 1) => Math.max(lower, Math.min(upper, value))
export function smooth(value, start = 0, end = 1) {
  const progress = clamp((value - start) / (end - start))
  return progress * progress * (3 - 2 * progress)
}
export function camAngle(degrees) {
  return 90 * (1 - (1 - clamp(degrees / design.camStop)) ** 5)
}
export function sliderCrank(angle) {
  const { radius, rod } = design
  const pinX = radius * Math.cos(angle), pinY = radius * Math.sin(angle)
  const projection = Math.sqrt(rod * rod - pinY * pinY)
  const wrist = pinX + projection
  return { pinX, pinY, wrist, rodAngle: Math.atan2(-pinY, projection), travel: wrist - rod + radius,
    derivative: -pinY - pinX * pinY / projection, residual: Math.abs(Math.hypot(wrist - pinX, pinY) - rod) }
}
export function saturation(tempC) {
  const kelvin = tempC + 273.15
  const [coeffA, coeffB, coeffC] = kelvin < 261.31 ? [3.94417, 912.141, -29.808] : [4.3281, 1132.108, .918]
  return 10 ** (coeffA - coeffB / (kelvin + coeffC))
}
function cycle(input, rpm, active) {
  const { ambientTempC, damper, branch, airflow } = input
  const fraction = (input.rpm - 1200) / 3300
  const evaporatingC = (branch === 'fresh' ? -5 : -22) - 5 * fraction - 2 * (1 - damper)
  const condensingC = ambientTempC + 9 + 7 * fraction + (airflow ? 0 : 14)
  const lowBar = saturation(evaporatingC), highBar = saturation(condensingC)
  const suction = evaporatingC + 273.15 + 6, ratio = highBar / lowBar
  const work = 1.68 * suction * (ratio ** (.143 / 1.68) - 1) / (.72 - .06 * fraction)
  const massFlow = rpm / 60 * 11.2e-6 * lowBar * 100 / (.143 * suction) * clamp(.91 - .024 * ratio, .43, .89)
  const vapor = 556 + 1.5 * evaporatingC, liquid = 200 + 2.32 * (condensingC - 4)
  const capacityW = active ? massFlow * (vapor - liquid) * 1000 * (.8 + .2 * damper) : 0
  const powerW = active ? massFlow * work * 1000 / .91 + 6 : 0
  const points = [[vapor, lowBar], [vapor + work, highBar], [liquid, highBar], [liquid, lowBar], [vapor, lowBar]]
  return { evaporatingC, condensingC, lowBar, highBar, powerW, capacityW, heatRejectedW: powerW + capacityW,
    cop: powerW ? capacityW / powerW : 0, massFlow, points, fresh: active && branch !== 'frozen' && damper > 0,
    frozen: active && branch !== 'fresh', state: !input.power ? '断电' : !input.feed ? '回路断开' : input.defrost ? '化霜' : !airflow ? '风路保护' : !active ? '风门关闭' : '制冷' }
}
function fanAngle(input, name, ratio, enabled) {
  const origin = input.fanDatum?.[name] ?? 0, crank = input.fanDatum?.crankAngle ?? 0
  if (!Number.isFinite(origin) || !Number.isFinite(crank)) throw RangeError('非有限风机相位')
  return origin + (enabled ? (input.crankAngle - crank) * ratio : 0)
}
export function solveKinematics(values = {}) {
  const input = { ...defaults, ...values }
  for (const [key, value] of Object.entries(defaults)) {
    if (typeof value === 'number' && !Number.isFinite(input[key])) throw RangeError(`非有限输入 ${key}`)
    if (typeof value === 'boolean' && typeof input[key] !== 'boolean') throw TypeError(key)
  }
  if (!['both', 'fresh', 'frozen'].includes(input.branch)) throw RangeError('阀位无效')
  for (const key of ['leftDoor', 'rightDoor', 'freezerDrawer', 'crisperDrawer', 'damper', 'iceHarvest', 'shelf', 'tray']) input[key] = clamp(input[key])
  input.rpm = clamp(input.rpm, 1200, 4500)
  input.ambientTempC = clamp(input.ambientTempC, 16, 43)
  input.loadKg = clamp(input.loadKg, 0, 120)
  const left = input.leftDoor * design.doorStop, right = input.rightDoor * design.doorStop
  const drawer = input.freezerDrawer * design.stroke
  const active = input.power && input.feed && input.airflow && !input.defrost && (input.branch !== 'fresh' || input.damper > 0)
  const rpm = active ? input.rpm : 0
  const thermal = cycle(input, rpm, active)
  const crankAngle = input.crankAngle
  const armsClear = Math.min(left, right) >= 98
  const moment = (drawer + 165) * (input.loadKg + 16) + 12 * (Math.sin(left * rad) + Math.sin(right * rad)) * 220
  const tippingMargin = 282 - moment / (118 + input.loadKg + 16)
  return { input, rpm, active, thermal, crankAngle, piston: sliderCrank(crankAngle), left, right, mullion: camAngle(left),
    fan: { condenser: fanAngle(input, 'condenser', .54, active), fresh: fanAngle(input, 'fresh', -.38, thermal.fresh), frozen: fanAngle(input, 'frozen', .44, thermal.frozen) },
    drawer, middle: drawer / 2, fixed: 0, gear: drawer / (2 * design.gearRadius),
    crisper: armsClear ? 170 * input.crisperDrawer : 0, armsClear, shelf: input.shelf * 145, tray: drawer * input.tray * .52,
    ice: input.iceHarvest * turn, damper: input.damper * Math.PI / 2, tippingMargin }
}
export function validateDAG(parts) {
  const registry = new Map(parts.map(part => [part.instanceId, part]))
  if (registry.size !== parts.length) throw Error('重复实例')
  const order = [], done = new Set(), visiting = new Set()
  function visit(id) {
    if (done.has(id)) return
    if (visiting.has(id) || !registry.has(id)) throw Error(`依赖错误 ${id}`)
    visiting.add(id)
    const before = registry.get(id).blockedBy
    if (new Set(before).size !== before.length) throw Error(`重复依赖 ${id}`)
    before.forEach(visit)
    done.add(id); visiting.delete(id); order.push(id)
  }
  registry.forEach((part, id) => visit(id))
  return order
}
