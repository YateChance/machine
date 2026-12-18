import { createModel } from '../src/model.js'
import { auditSpatial, loadProfile, validateCoaxialPairs } from '../templates/spatial-audit.mjs'
import { checkGeometryIntegrity } from '../templates/kit/qa/verifier.js'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'

const [scope, ...samples] = process.argv.slice(2)
const model = await createModel({ only: scope })
const profile = loadProfile('hero-prop-kit'), prop = model.props.get(scope)
const seen = new Set()
const brief = value => JSON.stringify(value).replaceAll(`${scope}.`, '')
console.log(scope, prop.parts.length, prop.bounds.min.toArray(), prop.bounds.max.toArray())
model.root.traverse(mesh => {
  if (!mesh.isMesh || seen.has(mesh.geometry)) return
  seen.add(mesh.geometry)
  const gate = checkGeometryIntegrity(mesh.geometry, { unitToMm: 1 })
  if (gate.status !== 'PASS') console.log(mesh.name, brief(gate.metrics))
})
const uv = auditSceneMetricUV0(model.root)
if (!uv.ok) console.log(brief(uv))
for (const token of samples.length ? samples : ['0','.1','.3','.5','.7','.9','1']) {
  const motion = token.startsWith('@'), explode = motion ? 0 : Number(token)
  const input = motion ? { [prop.control]: Number(token.slice(1)) } : {}
  model.pose({ standalone: scope, input, explode })
  const result = auditSpatial(model.parts, { profile, activePropId: scope, assembled: !explode, final: explode === 1 })
  const errors = explode ? [] : validateCoaxialPairs(model, {profile})
  console.log(token, brief({ hits: result.overlapPairs, gaps: result.gapViolations, loose: result.disconnectedParts, errors }))
}
