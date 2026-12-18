export const clamp = value => Math.max(0, Math.min(1, value))
export function smooth(value, start = 0, end = 1) {
  const phase = clamp((value - start) / (end - start))
  return phase * phase * (3 - 2 * phase)
}
export const stages = [[0,.18],[.18,.42],[.42,.65],[.65,.85],[.85,1]]

export class AssemblyState {
  tray = []
  constructor(bom) { this.bom = bom }
  get(id) {
    const part = this.bom.parts.get(id)
    if (!part) throw Error(`Unknown instance: ${id}`)
    return part
  }
  locks(id) { return this.get(id).meta.blockedBy.filter(key => this.get(key).installed) }
  plan(id) {
    const steps = new Set()
    const append = key => {
      if (steps.has(key) || !this.get(key).installed) return
      for (const lock of this.locks(key)) append(lock)
      steps.add(key)
    }
    append(id)
    return [...steps]
  }
  remove(id, auto = false) {
    const part = this.get(id)
    if (!part.installed || (!auto && this.locks(id).length)) return false
    for (const key of this.plan(id)) {
      this.get(key).installed = false
      this.tray.push(key)
    }
    return true
  }
  ready(id) { return !this.get(id).installed && this.get(id).hosts.every(key => this.get(key).installed) }
  install(id = this.tray.at(-1)) {
    if (!id || !this.ready(id)) return false
    this.get(id).installed = true
    this.tray.splice(this.tray.indexOf(id), 1)
    return true
  }
  next() { return this.bom.order.find(id => this.get(id).installed) }
  broken() {
    return [...new Set(this.tray.map(id => this.get(id).chain).filter(Boolean))]
  }
}
