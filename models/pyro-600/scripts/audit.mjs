import {mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {auditSpatial,trackWithdrawal,validateCoaxialPairs,loadProfile} from '../templates/spatial-audit.mjs'
import {auditSceneMetricUV0} from '../templates/check-metric-uv.mjs'
import {createModel,systems,bom} from '../src/model.js'
import {solveKinematics} from '../src/kin.js'
import assert from 'node:assert/strict'

const model=createModel(), profile=loadProfile('appliance-thermal')
profile.spatialAudit.terminalGapMm=3
profile.visualPolicy.defaultTheme='dark_lab'
profile.visualPolicy.foregroundMaskMode='id_mask_or_none'
const output='captures/audit'
mkdirSync(output,{recursive:true})
const save=(name,record)=>writeFileSync(`${output}/${name}.json`,JSON.stringify(record,null,2)+'\n')
const matrixDigest=()=>createHash('sha256').update(JSON.stringify(model.parts.flatMap(part=>part.frame.matrixWorld.elements))).digest('hex')
const clean=matrixDigest()
const metrics=auditSceneMetricUV0(model.root)
assert.ok(metrics.ok)
const opts={profile}
const baseline=auditSpatial(model.parts,opts)
const coaxial=validateCoaxialPairs(model,opts)
const report={profile:profile.id,unitToMm:1,parts:model.parts.length,partNumbers:new Set(model.parts.map(part=>part.partNumber)).size,exemptPairs:0,coaxial,coaxialPairs:model.coaxialInsertPairs.length,uv:metrics,
  assembled:{overlaps:baseline.overlapPairs,floating:baseline.disconnectedParts,roots:baseline.roots,triangles:baseline.triangles,contacts:baseline.contacts.length,candidates:baseline.candidates,totalPairs:baseline.totalPairs},operating:[],sweeps:[]}
save('profile',profile);save('bom',bom(model));save('support',{supports:baseline.supports,islands:baseline.islands,contacts:baseline.contacts})
const start=performance.now()
for (const input of [{doorOpen:.12},{doorOpen:.5},{doorOpen:70/88,rackSlide:1},{doorOpen:1,rackSlide:1},{targetTempC:480,mode:'pyrolytic',timeSec:1600}]) {
  model.pose({input})
  const kin=solveKinematics(input)
  const check=auditSpatial(model.parts,opts)
  report.operating.push({input,angle:kin.doorDeg,rails:kin.rails,springLength:kin.hinge.springLength,locked:kin.locked,hits:check.overlapPairs,floating:check.disconnectedParts})
}
console.log('assembly',report.assembled,'operating',report.operating.map(item=>[item.angle,item.hits,item.floating]))
for (const scope of [null,...systems.map(system=>system.id)]) {
  const selected=model.parts.filter(part=>!scope||part.subassemblyId===scope)
  const times=new Set(Array.from({length:101},(_,index)=>index/100))
  for (const value of [.001,.005,.015,.025,.045,.065,.085,.095]) times.add(value)
  for (const part of selected) for (const step of scope?part.localPath:part.path) for (const corner of step.slice(3)) {
    const time=scope?1-(1-corner)**.8:corner
    for (const delta of [-.001,0,.001]) if (time+delta>0 && time+delta<1) times.add(+(time+delta).toFixed(6))
  }
  const sweep={scope:scope??'ALL',parts:selected.length,steps:100,samples:times.size,candidates:0,hits:{},withdrawal:[]}
  const progress=new Map()
  for (const factor of [...times].sort((first,second)=>first-second)) {
    model.pose({standalone:scope,explode:factor})
    const check=auditSpatial(selected,{profile,assembled:false,final:factor===1,maxGapSearchMm:factor===1?120:15})
    sweep.candidates+=check.candidates
    for (const pair of check.overlapPairs) (sweep.hits[pair.join('/')]??=[]).push(factor)
    for (const error of trackWithdrawal(model,progress,scope,opts)) sweep.withdrawal.push([factor,error])
    if (factor===1) Object.assign(sweep,{minTerminalGapMm:check.minGapMm,gapSearchCapped:check.gapSearchCapped,gapViolations:check.gapViolations})
  }
  for (const [mate,travel] of progress) if (travel<mate.insertionDepth) sweep.withdrawal.push([1,`${mate.pin} 插深不足`])
  model.pose();assert.equal(matrixDigest(),clean)
  report.sweeps.push(sweep)
  console.log(sweep.scope,sweep.samples,JSON.stringify(sweep.hits),sweep.gapViolations,sweep.minTerminalGapMm,sweep.withdrawal.length)
  save('spatial',report)
}
report.elapsedMs=performance.now()-start
report.peakRssBytes=process.resourceUsage().maxRSS*1024
report.ok=!coaxial.length&&!baseline.overlapPairs.length&&!baseline.islands.length&&report.operating.every(item=>!item.hits.length&&!item.floating.length)&&report.sweeps.every(item=>!Object.keys(item.hits).length&&!item.withdrawal.length&&!item.gapViolations.length&&item.minTerminalGapMm>=3)
save('spatial',report)
assert.ok(report.ok)
