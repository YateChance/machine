import { Vector3, Quaternion } from 'three'
import { BOM, BY_ID, SUBASSEMBLIES } from '../spec/hand-bom.js'
import { clamp01 } from '../kinematics/hand-solver.js'

export function removalOrder(parts = BOM) {
  const lookup = new Map(parts.map(part => [part.instanceId, part]))
  const active = new Set(), done = new Set()
  const order = []
  function visit(id) {
    if (done.has(id)) return
    if (active.has(id) || !lookup.has(id)) throw new Error(`Invalid mate graph: ${id}`)
    active.add(id)
    lookup.get(id).blockedBy.forEach(visit)
    active.delete(id)
    done.add(id)
    order.push(id)
  }
  for (const part of [...parts].sort((first, second) => first.stage - second.stage)) visit(part.instanceId)
  return order
}

const windows = [[0, 0.22], [0.2, 0.45], [0.42, 0.66], [0.64, 0.84], [0.82, 1]]
export function smooth(value, start = 0, end = 1) {
  const ratio = clamp01((value - start) / (end - start))
  return ratio * ratio * (3 - 2 * ratio)
}

export function explodeOffset(part, socket, amount, scope = 'ALL') {
  const offset = new Vector3()
  if (!amount || (scope !== 'ALL' && scope !== `SUB:${part.subassemblyId}`)) return offset
  const { stage, kind, key, station } = part
  let window = windows[stage - 1]
  if (stage === 1) window = kind === 'screw' ? [0, 0.12] : [0.08, 0.22]
  if (stage === 3) window = kind === 'clip' ? [0.42, 0.5] : [0.48, 0.66]
  const factor = smooth(amount, ...window)
  const axis = new Vector3(...part.explodeAxisLocal).transformDirection(socket.axisFrame)
  if (part.socket.startsWith('finger:')) {
    const spread = { th: 57, idx: 1.5, mid: 0.5, rng: -0.5, pky: -1.5 }
    const extension = smooth(amount, 0.2, 0.45)
    const lateral = key === 'th' ? 72 : scope === 'ALL' ? spread[key] * 46 : Math.sign(spread[key]) * 58
    offset.set(lateral, key === 'th' ? 0 : 24, 0).multiplyScalar(extension)
    const lift = kind === 'saddle' ? 0 : 16 + station * 23
    offset.addScaledVector(new Vector3(0, 1, 0).transformDirection(socket.baseFrame), lift * extension)
    if (stage === 2 && !['pad', 'sensor'].includes(kind)) return offset
  }
  if (part.socket.startsWith('drive:')) {
    const column = { cmc: 0, th: 5, idx: 4, mid: 3, rng: 2, pky: 1 }[key]
    const localShift = new Vector3(...part.explodeAxisLocal).transformDirection(socket.axisFrame)
    const groupShift = scope === 'ALL' ? new Vector3(71 + column * 22, 59, 26) : new Vector3(76 + column * 22, 88, -5)
    groupShift.sub(new Vector3().setFromMatrixPosition(socket.baseFrame))
    offset.addScaledVector(groupShift, smooth(amount, 0.82, 0.95))
    return offset.addScaledVector(localShift, part.distance_mm * smooth(amount, 0.91, 1))
  }
  if (kind === 'grip') offset.z += 53 * smooth(amount, 0.08, 0.22)
  return offset.addScaledVector(axis, part.distance_mm * factor)
}

export class AssemblyEngine {
  constructor() {
    this.order = removalOrder()
    this.removed = new Set()
    this.hosts = new Map(BOM.map(part => [part.instanceId, []]))
    for (const part of BOM) for (const blocker of part.blockedBy) this.hosts.get(blocker).push(part.instanceId)
    this.flights = new Map()
    this.queue = []
    this.guide = false
    this.blocked = []
    this.focus = null
    this.onChange = () => {}
  }
  installed = id => !this.removed.has(id)
  blockers(id) {
    return BY_ID.get(id).blockedBy.filter(this.installed)
  }
  ready(id) {
    return this.removed.has(id) && this.hosts.get(id).every(this.installed)
  }
  get nextInstall() {
    return [...this.removed].reverse().find(id => this.ready(id))
  }
  get busy() {
    return Boolean(this.queue.length || this.flights.size)
  }
  run(ids, install, instant) {
    if (this.busy) return { ok: false, busy: true }
    this.guide = install
    this.blocked = []
    this.focus = null
    if (instant || !ids.length) {
      for (const id of ids) this.change(id, install)
      this.onChange()
      return { ok: true, ids }
    }
    this.queue = ids.slice()
    this.interval = ids.length > 30 ? 26 : ids.length > 1 ? 145 : 380
    this.lastLaunch = -Infinity
    return new Promise(resolve => {
      this.finish = () => resolve({ ok: true, ids })
      this.tick(performance.now())
    })
  }
  change(id, install) {
    if (install) {
      if (!this.ready(id)) throw new Error(`No host for ${id}`)
      this.removed.delete(id)
    } else {
      if (this.blockers(id).length) throw new Error(`Locked: ${id}`)
      this.removed.add(id)
    }
  }
  tick(now) {
    if (!this.busy) return
    let changed = false
    while (this.queue.length && now - this.lastLaunch >= this.interval) {
      const id = this.queue.shift()
      if (!isFinite(this.lastLaunch)) this.lastLaunch = now
      else this.lastLaunch += this.interval
      this.flights.set(id, { start: this.lastLaunch, install: this.guide, progress: 0 })
      if (!this.guide) this.change(id, false)
      changed = true
    }
    for (const [id, flight] of this.flights) {
      flight.progress = clamp01((now - flight.start) / 380)
      if (flight.progress < 1) continue
      if (flight.install) this.change(id, true)
      this.flights.delete(id)
      changed = true
    }
    if (changed) this.onChange()
    if (!this.busy) this.finish()
  }
  remove(id, { autoPrerequisites = false, instant = false } = {}) {
    if (!BY_ID.has(id) || !this.installed(id) || this.busy) return { ok: false }
    const blockers = this.blockers(id)
    if (blockers.length && !autoPrerequisites) {
      this.focus = id
      this.blocked = blockers
      this.guide = false
      this.onChange()
      return { ok: false, blockedBy: blockers, blockers }
    }
    const ids = new Set()
    const unlock = target => {
      if (ids.has(target)) return
      this.blockers(target).forEach(unlock)
      ids.add(target)
    }
    unlock(id)
    return this.run([...ids], false, instant)
  }
  install(id, { instant = false } = {}) {
    if (!id || !this.ready(id)) return { ok: false }
    return this.run([id], true, instant)
  }
  step(install, options = {}) {
    return install ? this.install(this.nextInstall, options) : this.remove(this.order.find(this.installed), options)
  }
  all(install, { instant = false } = {}) {
    return this.run(install ? [...this.removed].reverse() : this.order.filter(this.installed), install, instant)
  }
  summary() {
    const categories = {}
    for (const { category } of BOM) categories[category] = (categories[category] || 0) + 1
    return { totalInstances: BOM.length, uniquePartNumbers: new Set(BOM.map(part => part.partNumber)).size,
      subassemblies: SUBASSEMBLIES.map(sub => ({ ...sub, count: BOM.filter(part => part.subassemblyId === sub.id).length })),
      installedCount: BOM.length - this.removed.size, removedCount: this.removed.size, categories }
  }
}

export function transferPose(part, socket, slot, flight) {
  const progress = flight.install ? 1 - flight.progress : flight.progress
  const extracted = socket.position.clone().addScaledVector(new Vector3(...part.disassemblyAxisLocal).transformDirection(socket.axisFrame), part.stroke_mm * smooth(progress, 0, 0.47))
  const blend = smooth(progress, 0.47, 1)
  const position = extracted.lerp(slot.position, blend)
  position.z -= 64 * Math.sin(Math.PI * blend)
  return { position, quaternion: new Quaternion().slerpQuaternions(socket.quaternion, slot.quaternion, blend) }
}
