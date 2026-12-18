import { Group, Vector3 } from 'three'

export const digits = ['thumb', 'index', 'middle', 'ring', 'pinky']
export const fingerNames = ['拇指', '食指', '中指', '无名指', '小指']
export const assemblies = [
  ['lab_mount', '实验台架基座', 'Lab mount', 'LM'],
  ['forearm_drum', '前臂肌腱鼓轮', 'Tendon drum', 'TD'],
  ['wrist_gimbal', '双轴万向腕', 'Cardan wrist', 'WG'],
  ['palm_chassis', '掌骨与掌壳', 'Palm chassis', 'PC'],
  ...digits.map((key, index) => ['finger_' + key, fingerNames[index] + '总成', key.toUpperCase(), ['TH','IF','MF','RF','LF'][index]]),
  ['rubiks_cube', '三阶魔方', 'Rubik’s cube', 'RC']
].map(([id, zh, en, code]) => ({id, zh, en, code}))

export const materials = {
  alloy: '6061-T6 · 阳极氧化铝', orange: '7075-T6 · 橙色阳极氧化', heat: '6061-T6 · 渐变阳极氧化',
  dark: '7075-T6 · 黑色阳极氧化', carbon: 'PA12-CF · 碳纤维尼龙', black: 'SCM435 · 黑色氧化',
  rubber: 'EPDM · 模压橡胶', steel: 'SUS304 · 镜面抛光', titanium: 'Ti-6Al-4V · 拉丝钛',
  brass: 'H62 · 黄铜', copper: 'Cu / UHMWPE · 编织索', wire: 'FEP · 镀锡铜线',
  pcb: 'FR-4 · 沉金', blue: 'PBT · 玻纤增强', white: 'ADC12 · 象牙白烤漆',
  pad: 'VMQ · 触觉硅胶', plastic: 'ABS · 注塑', lens: 'PC · 光学级', spring: 'SUS301 · 弹簧钢'
}

export const vec = (xyz) => new Vector3(...xyz)
export function node(parent, pos = [0,0,0], name = '') {
  const group = new Group()
  group.position.set(...pos)
  group.name = name
  parent.add(group)
  return group
}

export class Registry {
  parts = new Map()
  root = new Group()
  prototypes = new Map()
  part(sub, parent, id, spec, pos, options = {}) {
    if (this.parts.has(id)) throw Error(`Duplicate ID: ${id}`)
    const [partNumber, nameZh, nameEn, category, finish, dimensions_mm, mass_g] = spec
    const {axis = [1,0,0], stage = 1, travel = 20, mate = 'Fastened', host = null, locks = [], chain = null} = options
    const socket = node(parent, pos, `socket:${id}`)
    const object = node(socket, [0,0,0], id)
    const meta = {instanceId:id, partNumber, nameZh, nameEn, subassemblyId:sub, category,
      material:materials[finish], dimensions_mm, mass_g, mateType:mate, parentInstanceId:host,
      blockedBy:locks, explodeAxisLocal:vec(axis).normalize().toArray(), stage, distance_mm:travel}
    const part = {id, sub, meta, socket, object, finish, chain, options, installed:true, hidden:false, xray:false, hosts:[]}
    object.userData.partId = id
    this.parts.set(id, part)
    this.prototypes.set(partNumber, spec)
    return part
  }
  finalize() {
    const visited = new Set(), active = new Set()
    for (const part of this.parts.values()) {
      const parent = this.parts.get(part.meta.parentInstanceId)
      if (parent && !parent.meta.blockedBy.includes(part.id)) parent.meta.blockedBy.push(part.id)
      part.hosts = []
    }
    this.order = []
    const visit = part => {
      if (visited.has(part)) return
      if (active.has(part)) throw Error(`DAG cycle at ${part.id}`)
      active.add(part)
      for (const lock of part.meta.blockedBy) {
        const blocker = this.parts.get(lock)
        if (!blocker) throw Error(`${part.id}: missing lock ${lock}`)
        blocker.hosts.push(part.id)
        visit(blocker)
      }
      if (part.meta.parentInstanceId && !this.parts.has(part.meta.parentInstanceId)) throw Error(`Missing host: ${part.id}`)
      visited.add(part)
      active.delete(part)
      this.order.push(part.id)
    }
    for (const part of this.parts.values()) visit(part)
    this.groups = assemblies.map(sub => ({...sub, items:[...this.parts.values()].filter(part => part.sub === sub.id)}))
    return this
  }
  summary() {
    const categories = {}, totalInstances = this.parts.size
    let installedCount = 0
    for (const part of this.parts.values()) {
      const key = part.meta.category
      categories[key] = (categories[key] || 0) + 1
      if (part.installed) installedCount++
    }
    return {totalInstances, uniquePartNumbers:this.prototypes.size, installedCount, removedCount:totalInstances-installedCount,
      subassemblies:this.groups.map(({id,zh,items}) => ({id,nameZh:zh,count:items.length})), categories}
  }
}
