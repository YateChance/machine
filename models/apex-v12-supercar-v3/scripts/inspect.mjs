import { createModel, systems } from '../src/model.js'
import { solveKinematics } from '../src/kin.js'
import { auditSpatial, worldParts, inspectPair } from '../src/spatial-audit.js'

const [selected = 'all', ...times] = process.argv.slice(2)
const model = createModel()
const indices = selected.split(',').map(Number)
const filter = process.env.FILTER ? new RegExp(process.env.FILTER) : null
const parts = model.parts.filter(item => (selected === 'all' || indices.includes(item.system)) && (!filter || filter.test(item.id)))
const standalone = indices.length === 1 && selected !== 'all' ? systems[indices[0]].id : null
const kin = solveKinematics(JSON.parse(process.env.INPUT || '{}'))
console.log('Parts', parts.length)
for (const value of times.length ? times.map(Number) : [0]) {
  model.update(kin, { standalone, explode: value })
  const start = performance.now()
  const result = auditSpatial(parts, { assembled: !value, final: value === 1 })
  const report = pairs => pairs.map(pair => pair.join('/')).join('  ')
  console.log(value, `${Math.round(performance.now() - start)}ms`, 'hit', result.overlapPairs.length, report(result.overlapPairs))
  if (result.gapViolations.length) console.log('gap', report(result.gapViolations))
  if (!value) {
    const pending = new Set(result.disconnectedParts), list = []
    for (const id of pending) {
      const group = new Set([id])
      for (const next of group) {
        pending.delete(next)
        for (const [first, second] of result.contacts) {
          if (first === next) group.add(second)
          if (second === next) group.add(first)
        }
      }
      list.push(`${group.size}:${[...group].slice(0, 4).join(',')}`)
    }
    console.log('roots', result.roots, 'islands', list.join('  '))
  }
  if (process.env.DETAIL) {
    const data = worldParts(parts)
    for (const pair of process.env.DETAIL.split(',')) {
      const [first, second] = pair.split('/').map(id => data.find(item => item.id === id))
      let closest = Infinity, indices
      first.meshes.forEach((left, leftIndex) => second.meshes.forEach((right, rightIndex) => {
        const { overlap, distance } = inspectPair({ meshes: [left] }, { meshes: [right] }, Math.min(closest, 80))
        if (overlap) console.log('overlap', first.id, leftIndex, second.id, rightIndex)
        if (distance < closest) { closest = distance; indices = [leftIndex, rightIndex] }
      }))
      console.log(pair, closest, indices)
    }
  }
}
