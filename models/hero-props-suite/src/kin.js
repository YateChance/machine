export const rad = Math.PI / 180
export const limits = { lidAngle: 95, doorAngle: 110, valveTurn: 720, flapAngle: 64, handleAngle: 90, chestLidAngle: 85, spigotTurn: 90 }
export const pins = { lid: [0, 302, -215], door: [-207, 0, 162], flap: [-94, 386, 347], wheel: [40, 620, 0], chest: [0, 312, -232], hasp: [0, 346, 232], tap: [0, 226, 367] }
export const displays = { lineup: '全部陈列', industrial: '工业组', fantasy: '奇幻组' }
export const systems = [
  { id: 'vending_machine', label: '霓虹售货机', station: -2500, yaw: 33, control: 'flapAngle', action: '取货口', view: [-26, 7], focus: [-229, 1792, 379], macro: [0.16, 0.15, 1] },
  { id: 'streetlamp', label: '铸铁路灯', station: -1240, yaw: 8, view: [17, 5], focus: [0, 2091, 92], macro: [0.14, 0.06, 1] },
  { id: 'ammo_crate', label: '军用钢箱', station: -165, yaw: 25, control: 'lidAngle', action: '箱盖', view: [-29, 16], focus: [-202, 274, 237], macro: [-0.33, 0.27, 1] },
  { id: 'oil_drum', label: '工业油桶', station: 930, yaw: -22, view: [24, 16], focus: [-182, 875, 0], macro: [-0.35, 1, 0.68] },
  { id: 'junction_box', label: '立柱配电箱', station: 1860, yaw: 19, control: 'doorAngle', action: '箱门', view: [25, 10], focus: [159, 1208, 178], macro: [0.48, 0.23, 1] },
  { id: 'pipe_manifold', label: '法兰闸阀', station: 2925, yaw: -29, control: 'valveTurn', action: '手轮', view: [-24, 15], focus: [-114, 433, 90], macro: [-0.46, 0.38, 1] },
  { id: 'oak_barrel', label: '橡木酒桶', station: -2570, depth: 2840, yaw: 43, control: 'spigotTurn', action: '龙头', view: [-40, 13], focus: [0, 241, 360], macro: [.66, .29, 1] },
  { id: 'treasure_chest', label: '铁箍宝箱', station: -1310, depth: 3010, yaw: 26, control: 'chestLidAngle', action: '开盖', view: [-29, 14], focus: [0, 263, 256], macro: [-.33, .18, 1] },
  { id: 'camp_tent', label: '营地帐篷', station: 590, depth: 2850, yaw: -26, view: [29, 11], focus: [0, 1064, 811], macro: [-.62, .09, 1] },
  { id: 'tavern_table_set', label: '酒馆桌椅', station: 2620, depth: 2830, yaw: -12, view: [16, 13], focus: [-80, 879, 70], macro: [.46, .28, 1] }
]
for (const system of systems) {
  system.group = system.depth ? 'fantasy' : 'industrial'
  if (system.group === 'industrial') system.depth = -350
}

export function ease(value, start = 0, end = 1) {
  const ratio = Math.min(1, Math.max(0, (value - start) / (end - start)))
  return ratio * ratio * (3 - 2 * ratio)
}

export function solveKinematics(input = {}) {
  const angles = {}
  for (const [key, max] of Object.entries(limits)) {
    const value = input[key] ?? 0
    if (!Number.isFinite(value) || value < 0 || value > max) throw RangeError(`${key}: 0–${max}°`)
    angles[key] = value * rad
  }
  const { lidAngle, doorAngle, flapAngle, valveTurn, handleAngle, chestLidAngle, spigotTurn } = angles
  const release = ease(chestLidAngle, 0, 7 * rad)
  const lidTravel = 85 * rad * Math.max(0, (chestLidAngle / rad - 7) / 78)
  return {
    angles, release, lidTravel, lift: 4 * valveTurn / (2 * Math.PI),
    hinges: {
      lid: [pins.lid, [1, 0, 0], -lidAngle],
      door: [pins.door, [0, 1, 0], -doorAngle],
      flap: [pins.flap, [1, 0, 0], flapAngle],
      wheel: [pins.wheel, [0, 1, 0], valveTurn],
      tap: [pins.tap, [0, 1, 0], spigotTurn],
      chest: [pins.chest, [1, 0, 0], -lidTravel],
      hasp: [pins.hasp, [1, 0, 0], -release * 39 * rad],
      handleLeft: [[-368.1, 204, 0], [0, 0, 1], -handleAngle],
      handleRight: [[368.1, 204, 0], [0, 0, 1], handleAngle],
      lever: [[0, 265, 238], [1, 0, 0], -1.05 * ease(lidAngle, 0, 0.17)],
      bail: [[0, 265, 238], [1, 0, 0], 2.64 * ease(lidAngle, 0, 0.25)],
      cam: [[159, 1208, 0], [0, 0, 1], -Math.PI / 2 * ease(doorAngle, 0, 0.14)]
    }
  }
}

export const travel = (vector, start = 0, end = 1) => ({ vector, start, end })
export function displacement(path, progress, isolated) {
  const sum = [0, 0, 0]
  for (const { vector, start, end } of path) {
    const amount = ease(progress, start, end) * (isolated ? 1 : 0.78)
    for (let index = 0; index < 3; index++) sum[index] += vector[index] * amount
  }
  return sum
}
