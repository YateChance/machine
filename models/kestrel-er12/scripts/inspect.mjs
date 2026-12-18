import { createModel } from '../src/model.js'
import { normOptions } from '../src/parts/tools.js'
import { checkGeometryIntegrity } from '../templates/kit/qa/verifier.js'
import { auditSpatial, loadProfile } from '../templates/spatial-audit.mjs'

const profile = loadProfile('mech-weapon-gear'), model = await createModel()
const checked = new Set()
for (const part of model.parts) {
  if (checked.has(part.geometry)) continue
  checked.add(part.geometry)
  const report = checkGeometryIntegrity(part.mesh.geometry,normOptions)
  if (report.status!=='PASS' || part.panel && report.metrics.flatPanelMaxPullDeg >= 1) console.log(part.instanceId,report.metrics)
}
console.log('Instances',model.parts.length,'geometries',checked.size)
for (const value of process.argv.slice(2).length ? process.argv.slice(2) : [0, .5, 1]) {
  const input = typeof value === 'string' && value.startsWith('{') ? JSON.parse(value) : {}
  const explode = Object.keys(input).length ? 0 : +value
  model.pose({ explode,input })
  const start = performance.now()
  const result = auditSpatial(model.parts,{profile,assembled:explode === 0,final:explode===1})
  console.log(JSON.stringify({value,time:Math.round(performance.now()-start),triangles:result.triangles,
    hits:result.overlapPairs,islands:result.islands,gaps:result.gapViolations.map(([first,second])=>[first,second])}))
}
