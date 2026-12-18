import { openAudit } from '../templates/audit-adapter.mjs'
import { auditSpatial, validateCoaxialPairs, trackWithdrawal } from '../templates/spatial-audit.mjs'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'

const [scope='all',...samples] = process.argv.slice(2)
const {scene,options,parts,pose,standalone} = await openAudit({profile:'aircraft-rotorcraft',model:'src/model.js'},scope)
pose(0)
const uv = auditSceneMetricUV0(scene.root), progress = new Map()
console.log(parts.length, new Set(parts.map(part=>part.partNumber)).size,uv.meshCount,uv.triangleCount,'UV',uv.degenerateUvTriCount,uv.badSamples.slice(0,2),validateCoaxialPairs(scene,options))
for (const time of samples.length?samples.map(Number):[0,.1,.3,.5,.8,1]) {
  pose(time)
  const start = performance.now()
  const result = auditSpatial(parts,{...options,assembled:time===0,final:time===1})
  console.log(time,Math.round(performance.now()-start)+'ms',JSON.stringify(result.overlapPairs), result.minGapMm, JSON.stringify(result.gapViolations),trackWithdrawal(scene,progress,standalone,options))
  if (!time) console.log('groups',JSON.stringify(result.islands.map(group=>[group.length,...group.slice(0,5)])),result.roots)
}
