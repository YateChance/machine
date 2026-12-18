import { createModel, systems } from '../src/model.js'
import { solveKinematics } from '../src/kin.js'
import { worldParts, inspectPair } from '../src/spatial-audit.js'

const [pattern = '.', scope = 'all', start = '0', end = '100'] = process.argv.slice(2)
const model = createModel(), kin = solveKinematics(JSON.parse(process.env.INPUT || '{}'))
const standalone = scope === 'all' ? null : systems[Number(scope)].id
const parts = model.parts.filter(item => !standalone || item.subassemblyId === standalone)
const expression = new RegExp(pattern), focused = parts.filter(item => expression.test(item.id))
const hits = new Map(), gaps = [], neighbors = new Map(focused.map(part => [part.id, []]))
for (let step = Number(start); step <= Number(end); step++) {
  model.update(kin, { standalone, explode: step / 100 })
  const solids = worldParts(parts), limit = step === 0 ? 1.5 : step === 100 ? 3 : 0
  for (const first of solids) {
    if (!neighbors.has(first.id)) continue
    const box = first.box.clone().expandByScalar(limit)
    for (const second of solids) {
      if (first === second || neighbors.has(second.id) && first.id > second.id || !box.intersectsBox(second.box)) continue
      const { overlap, distance } = inspectPair(first, second, limit)
      const pair = `${first.id}/${second.id}`
      if (overlap) {
        if (!hits.has(pair)) hits.set(pair, [])
        hits.get(pair).push(step)
      } else if (step === 100 && distance < limit) gaps.push([pair, distance])
      else if (!step && distance <= limit) {
        neighbors.get(first.id).push(second.id)
        neighbors.get(second.id)?.push(first.id)
      }
    }
  }
}
console.log('Scope', scope, 'focused', focused.length, 'hits', hits.size)
for (const [pair, steps] of hits) console.log(pair, steps[0], steps.at(-1), steps.length)
if (gaps.length) console.log('gaps', gaps)
if (Number(start) === 0) console.log('no contacts', [...neighbors].filter(([, links]) => !links.length).map(([id]) => id))
