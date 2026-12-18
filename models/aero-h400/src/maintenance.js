import { add, mul, rotate, smooth, unit } from './kin.js'

export function serviceOffset(part, mate, factor) {
  const initial = part.path.find(segment=>segment.slice(2).some(Boolean))
  const direction = mate ? mul(rotate(part.frame.quaternion.toArray(),mate.axisLocal),mate.withdrawalSign) : initial ? unit(initial.slice(2)) : [0,1,0]
  const reach = mate ? mate.insertionDepth+18 : Math.max(60,Math.min(510,Math.hypot(...part.dimensionsMm)*.33))
  const pull = mul(direction,reach*smooth(factor/.57))
  return add(pull,mul([390,238,-105],smooth((factor-.57)/.43)))
}

export function removalOrder(parts) {
  const registry = new Map(parts.map(part=>[part.id,part]))
  if (registry.size!==parts.length) throw Error('Duplicate BOM id')
  const pending = new Set(), completed = new Set()
  function visit(id) {
    const part = registry.get(id)
    if (!part) throw Error(`Unknown dependency: ${id}`)
    if (pending.has(id)) throw Error(`Dependency cycle: ${id}`)
    if (completed.has(id)) return
    pending.add(id)
    for (const parent of part.blockedBy) visit(parent)
    pending.delete(id)
    completed.add(id)
  }
  for (const part of parts) visit(part.id)
  return [...completed]
}

export function maintenance(model) {
  const order = removalOrder(model.parts), removed = new Set(), history=[]
  function change(id,take,remember=true) {
    const part = model.registry.get(id)
    if (!part) return {ok:false,message:`未知零件 ${id}`}
    if (removed.has(id)===take) return {ok:false,message:take?'零件已在托盘':'零件已安装'}
    const blocked = take ? part.blockedBy.filter(parent=>!removed.has(parent)) : model.parts.filter(other=>other.blockedBy.includes(id)&&removed.has(other.id)).map(other=>other.id)
    if (blocked.length) return {ok:false,blocked,message:`请先${take?'拆下':'装回'} ${blocked.map(item=>model.registry.get(item).name+' '+item).join('、')}`}
    if (take) removed.add(id)
    else removed.delete(id)
    if (remember) history.push({id,take})
    return {ok:true,id,take}
  }
  function undo() {
    if (!history.length) return {ok:false,message:'暂无可撤销操作'}
    const {id,take} = history.at(-1)
    const result = change(id,!take,false)
    if (result.ok) history.pop()
    return result
  }
  function reset() {removed.clear();history.length=0}
  return {order,removed,change,undo,reset}
}
