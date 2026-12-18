import {createModel} from '../src/model.js'
import {auditSpatial,validateCoaxialPairs} from '../templates/spatial-audit.mjs'
import {auditSceneMetricUV0} from '../templates/check-metric-uv.mjs'
const model=createModel()
console.log(model.parts.length,new Set(model.parts.map(part=>part.partNumber)).size, Object.fromEntries(Object.entries(Object.groupBy(model.parts,part=>part.subassemblyId)).map(([name,rows])=>[name,rows.length])))
const options={profile:'appliance-thermal',terminalGapMm:3}
console.log('coax',validateCoaxialPairs(model,options))
console.log('uv',auditSceneMetricUV0(model.root))
for (const factor of process.argv.slice(2).map(Number)) {
  model.pose({explode:factor<0?0:factor,input:factor<0?{doorOpen:-factor,rackSlide:1}:{}})
  const {overlapPairs,islands,gapViolations,minGapMm,triangles}=auditSpatial(model.parts,{...options,assembled:factor<=0,final:factor===1})
  console.log(factor,triangles,JSON.stringify({overlapPairs,islands,gapViolations,minGapMm}))
}
