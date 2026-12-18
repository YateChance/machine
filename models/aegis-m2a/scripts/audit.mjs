import { auditSpatial, trackWithdrawal, validateCoaxialPairs, clearGeometryCache } from '../templates/spatial-audit.mjs'
import { loadProfile, exportAuditScene } from '../templates/audit-adapter.mjs'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'
import { createModel, systems } from '../src/model.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import { DEG, pitch, solveKinematics } from '../src/kin.js'
import { Box3, Vector3 } from 'three'
import { geometrySignature } from './fingerprint.mjs'
import { timeline } from '../src/layout.js'

const profile = loadProfile('ground-vehicle'), options = { profile }
const model = createModel(), scene = exportAuditScene(model), start = performance.now()
const { parts, pose } = scene, steps = profile.spatialAudit.sweepStepsDev
const report = { profile:profile.id, version:profile.version, modelSha256:geometrySignature(), steps, parts:parts.length,
  partNumbers:new Set(parts.map(item=>item.partNumber)).size, units:'mm', exemptPairs:0,
  meshes: auditSceneMetricUV0(model.root), coaxialPairs:model.coaxialInsertPairs.length,
  scope:{}, poses:[], errors:[] }
const dest = 'captures/final'
mkdirSync(dest,{recursive:true})
function save() {
  report.peakRssBytes = process.resourceUsage().maxRSS * 1024
  report.elapsedMs = Math.round(performance.now()-start)
  writeFileSync(`${dest}/spatial.json`, JSON.stringify(report,null,2))
}
const baseline = auditSpatial(parts,options)
report.baseline = { overlaps:baseline.overlapPairs, floating:baseline.disconnectedParts, roots:baseline.roots,
  islands:baseline.islands, contacts:baseline.contacts.length, candidates:baseline.candidates, totalPairs:baseline.totalPairs,
  triangles:baseline.triangles, coaxialErrors:validateCoaxialPairs(scene,options), bounds:new Box3().setFromObject(scene.root,true).getSize(new Vector3()).toArray() }
if (baseline.overlapPairs.length || baseline.disconnectedParts.length || report.baseline.coaxialErrors.length || !report.meshes.ok) report.errors.push('baseline')
console.log('baseline',baseline.overlapPairs,baseline.islands.map(group=>group[0]),report.baseline.coaxialErrors)
save()
for (const scope of ['ALL',...systems.map(system=>system.id)]) {
  const standalone = scope === 'ALL' ? null : scope, selected = parts.filter(part=>!standalone||part.subassemblyId===scope)
  const progress=new Map(), record={parts:selected.length, samples:0, hits:{}, withdrawal:[], gaps:[], candidates:0}
  const samples = [...new Set([.001,.005,.015,.025,.055,.095,...Array.from({length:steps+1},(_,index)=>index/steps),
    ...standalone?[]:[.03,.12,.2,.22,.23,.35,.4,.42,.66,.73,.76,.92,.94].map(value=>{
      let low=0,high=1
      for(let iteration=0;iteration<40;iteration++) {
        const mid=(low+high)/2
        if(mid*mid*(3-2*mid)<value)low=mid
        else high=mid
      }
      return .39*low
    })])].sort((left,right)=>left-right)
  for (const explode of samples) {
    pose({ standalone, explode })
    const result = auditSpatial(selected,{...options,assembled:false,final:explode===1,maxGapSearchMm:explode===1?240:80})
    record.samples++
    record.candidates += result.candidates
    for(const pair of result.overlapPairs) (record.hits[pair.join('/')] ??= []).push(explode)
    for(const error of trackWithdrawal(scene,progress,standalone,options)) record.withdrawal.push({explode,error})
    if (explode===1) {
      record.gaps=result.gapViolations
      record.minTerminalGapMm = result.minGapMm
      record.gapSearchCapped=result.gapSearchCapped
      for(const [mate,travel] of progress) if (travel<mate.insertionDepth) record.withdrawal.push({pin:mate.pin,travel})
    }
  }
  if (Object.keys(record.hits).length || record.gaps.length || record.withdrawal.length || !(record.minTerminalGapMm>=3)) report.errors.push(scope)
  record.hitCount=Object.keys(record.hits).length
  report.scope[scope]=record
  console.log(scope,record.samples,'samples',Object.keys(record.hits).slice(0,10),'gap',record.minTerminalGapMm,'withdrawals',record.withdrawal.length)
  save()
}
const phases = [0,.18,.5,.87,1]
const inputs=Array.from({length:25},(_,index)=>({turretYaw:(index*15-180)*DEG, gunElev:(index%2?-9:20)*DEG,fireRecoil:phases[index%5],
  blastDoor:index%2, suspensionWave:index%3===0?1:0, sL:index*pitch/12, sR:-index*pitch/12}))
for(const yaw of [-174.75,-88.4,-24.6,0,56.4,92.7,176.25]) for(const elevation of [-9,20]) {
  inputs.push({turretYaw:yaw*DEG,gunElev:elevation*DEG,fireRecoil:.18,suspensionWave:1,blastDoor:1,sL:pitch*.391,sR:-pitch*.618})
}
for(const yaw of [-180,-90,90,180])for(const elevation of [-9,20])for(const opening of [.12,1])for(const recoil of [.18,1]) {
  inputs.push({turretYaw:yaw*DEG,gunElev:elevation*DEG,fireRecoil:recoil,hatchOpen:opening,skirtOpen:1,grilleOpen:1,
    citvYaw:-yaw*DEG,citvPitch:(elevation<0?-20:35)*DEG,sightDoor:opening,blastDoor:1,suspensionWave:1})
}
for(const frame of [0,8,15,23,30,38,45,52,60,67,75,82,90,97,105,112,119])inputs.push(timeline(frame/119))
for (const [index,input] of inputs.entries()) {
  const kin=solveKinematics(input)
  model.update(kin)
  const result = auditSpatial(parts,{...options,assembled:false})
  report.poses.push({input,recoilMm:kin.recoil,peakPitchResidual:Math.max(...kin.tracks.map(track=>track.residual)),overlaps:result.overlapPairs})
  if(result.overlapPairs.length) { report.errors.push(`pose:${index}`); console.log('pose',index,result.overlapPairs) }
  if(index%8===0)save()
}
clearGeometryCache()
pose()
if(geometrySignature()!==report.modelSha256)report.errors.push('模型在审计过程中变化')
report.passed = !report.errors.length
report.overlaps=baseline.overlapPairs.length
report.floating=baseline.disconnectedParts.length
report.hits=Object.values(report.scope).reduce((total,entry)=>total+entry.hitCount,0)
report.minTerminalGapMm=Math.min(...Object.values(report.scope).map(entry=>entry.minTerminalGapMm))
save()
console.log(report.passed?'PASS':'FAIL', report.errors)
if (!report.passed) process.exitCode=1
