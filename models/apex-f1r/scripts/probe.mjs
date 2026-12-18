import { exportAuditScene } from '../src/model.js'
import { auditSpatial, validateCoaxialPairs } from '../templates/spatial-audit.mjs'
import { checkGeometryIntegrity } from '../templates/kit/qa/verifier.js'
import { units } from '../src/geometry.js'
const model=exportAuditScene()
const profile='ground-vehicle'
const filter=new RegExp(process.argv[2]??'.')
const parts=model.parts.filter(part=>filter.test(part.instanceId))
const checked=new Set()
if (process.argv.includes('--geometry')) for (const part of parts) part.object.traverse(mesh=>{
  if (!mesh.isMesh||checked.has(mesh.geometry)) return
  checked.add(mesh.geometry)
  const result=checkGeometryIntegrity(mesh.geometry,units)
  if (result.status!=='PASS') console.log('G03',part.instanceId,mesh.name,result.metrics)
})
console.log('coaxial',validateCoaxialPairs(model,{profile}))
for (const explode of (process.argv[3]??'0').split(',').map(Number)) {
  const start=performance.now()
  model.pose({explode,input:JSON.parse(process.argv[4]??'{}')})
  const result=auditSpatial(parts,{profile,assembled:explode===0,final:explode===1})
  const {triangles,overlapPairs,contacts,disconnectedParts,gapViolations}=result
  const connected=new Set(contacts.flat())
  console.log('pose',explode,parts.length,triangles,Math.round(performance.now()-start)+'ms','overlaps',overlapPairs.length,JSON.stringify(overlapPairs),'gaps',gapViolations.length,JSON.stringify(gapViolations))
  if (!explode) console.log('isolated',JSON.stringify(disconnectedParts.filter(id=>!connected.has(id))),'floating',disconnectedParts.length,JSON.stringify(disconnectedParts.slice(0,18)))
}
