import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { Box3 } from 'three'
import { auditSpatial, selfTest, trackWithdrawal, validateCoaxialPairs } from '../templates/spatial-audit.mjs'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'
import { exportAuditScene as adapt } from '../templates/audit-adapter.mjs'
import { createModel, resolvedProfile, systems } from '../src/model.js'
import { demoInput, solveKinematics, tau } from '../src/kin.js'

export function runAudit() {
  const start = performance.now(), model = createModel(), scene = adapt(model,solveKinematics)
  const options = {profile:resolvedProfile}
  const uv = auditSceneMetricUV0(scene.root)
  assert.ok(uv.ok,JSON.stringify(uv))
  const snapshot = ()=>scene.parts.flatMap(part=>part.frame.matrixWorld.toArray())
  const initial = snapshot()
  const assembled = auditSpatial(scene.parts,options)
  const {triangles,candidates,totalPairs,roots,supports,contacts,overlapPairs,islands} = assembled
  assert.deepEqual(overlapPairs,[])
  assert.deepEqual(islands,[])
  assert.equal(Object.keys(supports).length,scene.parts.length)
  assert.ok(roots.length && roots.every(id=>id.startsWith('wear-shoe-')))
  const shoes = scene.parts.filter(part=>part.id.startsWith('wear-shoe-')).map(part=>new Box3().setFromObject(part.object,true).min.y)
  assert.ok(shoes.length>=2 && shoes.every(height=>Math.abs(height)<=2))
  assert.ok(scene.coaxialInsertPairs.length>0)
  assert.deepEqual(validateCoaxialPairs(scene,options),[])
  const sweeps = []
  for (const standalone of [null,...systems.map(system=>system.id)]) {
    const parts = scene.parts.filter(part=>!standalone||part.subassemblyId===standalone)
    const progress = new Map(), scopeStart = performance.now(), steps = resolvedProfile.spatialAudit.sweepStepsDev
    const samples = new Set(Array.from({length:steps+1},(_,index)=>index/steps))
    for (const value of [.001,.003,.005,.015,.025,.035,.055,.075,.095]) samples.add(value)
    if (!standalone) for (let index=1;index<=100;index++) samples.add(index/1000)
    const paths = parts.flatMap(part=>standalone?part.path:part.globalPath)
    for (const segment of paths) for (const node of segment.slice(0,2)) for (const shift of [-.001,0,.001]) if (node+shift>0&&node+shift<1) samples.add(+(node+shift).toFixed(4))
    let samplePairs=0, final
    for (const explode of [...samples].sort((first,second)=>first-second)) {
      scene.pose({standalone,explode})
      const result=auditSpatial(parts,{...options,assembled:false,final:explode===1})
      assert.deepEqual(result.overlapPairs,[],`${standalone??'ALL'} @ ${explode}: ${JSON.stringify(result.overlapPairs)}`)
      assert.deepEqual(trackWithdrawal(scene,progress,standalone,options),[])
      samplePairs+=result.candidates
      if (explode===1) final=result.gapSearchCapped?auditSpatial(parts,{...options,assembled:false,final:true,maxGapSearchMm:160}):result
    }
    for (const [mate,travel] of progress) assert.ok(travel>=mate.insertionDepth,`Insufficient travel ${mate.pin}`)
    assert.deepEqual(final.gapViolations,[])
    assert.ok(final.minGapMm>=4)
    sweeps.push({scope:standalone??'ALL',parts:parts.length,steps,samples:samples.size,candidates:samplePairs,hits:0,withdrawals:progress.size,
      minTerminalGapMm:final.gapSearchCapped?null:final.minGapMm,gapSearchCapped:final.gapSearchCapped,elapsedMs:Math.round(performance.now()-scopeStart)})
    scene.pose({})
    assert.deepEqual(snapshot(),initial)
  }
  const poses = []
  const extremes={rotorRpm:420,n1Pct:98,n2Pct:100,collective:1,cyclicPitch:1,cyclicRoll:1,pedal:1}
  const inputs=Array.from({length:24},(_,index)=>({...extremes,rotorAngle:tau*index/24+.003,collective:index&1?1:-.2,cyclicPitch:index&2?1:-1,cyclicRoll:index&4?1:-1,pedal:index&8?1:-1}))
  inputs.push({leftDoor:.1},...Array.from({length:21},(_,index)=>({...extremes,rotorAngle:tau*index/20,leftDoor:index/20,rightDoor:index/20,slidingDoor:index/20})))
  for (const [index,input] of inputs.entries()) {
    scene.pose({input})
    const collisions = auditSpatial(scene.parts,{...options,assembled:false})
    assert.deepEqual(collisions.overlapPairs,[],`Pose ${index} ${JSON.stringify(collisions.overlapPairs)}`)
    assert.deepEqual(validateCoaxialPairs(scene,options),[])
    poses.push({input,candidates:collisions.candidates,overlaps:collisions.overlapPairs.length})
  }
  const film=[]
  for (let frame=0;frame<120;frame++) {
    const input=demoInput(frame/119)
    scene.pose({input})
    const result=auditSpatial(scene.parts,{...options,assembled:false})
    assert.deepEqual(result.overlapPairs,[],`Film frame ${frame}: ${JSON.stringify(result.overlapPairs)}`)
    film.push({frame,candidates:result.candidates,overlaps:result.overlapPairs.length})
  }
  scene.pose({})
  assert.deepEqual(snapshot(),initial)
  const aircraftBounds = new Box3().setFromObject(scene.root,true)
  const report = {sha256:createHash('sha256').update(readFileSync('dist/index.html')).digest('hex'),profile:resolvedProfile.id,traits:resolvedProfile.defaultTraits,
    parts:scene.parts.length,partNumbers:new Set(scene.parts.map(part=>part.partNumber)).size,meshes:uv.meshCount,physicalTriangles:triangles,uv,
    aircraftBounds,shoes,roots,totalPairs,candidates,overlaps:overlapPairs.length,exemptPairs:0,floating:assembled.disconnectedParts.length,contacts:contacts.length,supports,
    coaxialPairs:scene.coaxialInsertPairs.length,coaxialErrors:validateCoaxialPairs(scene,options),sweeps,poses,film,minTerminalGapMm:Math.min(...sweeps.map(sweep=>sweep.minTerminalGapMm??Infinity)),
    elapsedMs:Math.round(performance.now()-start),peakRssBytes:process.resourceUsage().maxRSS*1024}
  writeFileSync('dist/spatial-audit.json',JSON.stringify(report,null,2)+'\n')
  return report
}

if (import.meta.url===pathToFileURL(process.argv[1]).href) {
  await selfTest(resolvedProfile)
  console.table(runAudit().sweeps)
}
