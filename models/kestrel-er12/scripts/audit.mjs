import assert from 'node:assert/strict'
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { mkdir, writeFile } from 'node:fs/promises'
import * as THREE from 'three'
import { createModel, systems } from '../src/model.js'
import { hinge, scope, solveKinematics, timeline } from '../src/kin.js'
import { signedVolume } from '../templates/kit/hs/normals.js'
import { auditSpatial, loadProfile, trackWithdrawal, validateCoaxialPairs } from '../templates/spatial-audit.mjs'
import { geometryGates, sourceHash } from './gates.mjs'

const profile = loadProfile('mech-weapon-gear')
const started = performance.now()
const model = await createModel()

function sweep(standalone) {
  const parts = model.parts.filter(part=>!standalone || part.subassemblyId===standalone)
  const steps = profile.spatialAudit.sweepStepsDev
  const samples = new Set(Array.from({length:steps+1},(_,index)=>index/steps))
  for(let index=1;index<=12;index++) samples.add(index/1200)
  for(const part of parts) for(const segment of (standalone && part.isolatedPath || part.path)) for(const time of segment.slice(0,2)) {
    for(const offset of [-.0001,0,.0001]) if(time+offset<=1) samples.add(time+offset)
  }
  const progress = new Map(), failures = [], withdrawalErrors = []
  let terminal, candidates = 0
  for(const explode of [...samples].sort((first,second)=>first-second)) {
    model.pose({standalone,explode})
    const report = auditSpatial(parts,{profile,assembled:false,final:explode===1})
    candidates += report.candidates
    if(report.overlapPairs.length) failures.push({explode,pairs:report.overlapPairs})
    withdrawalErrors.push(...trackWithdrawal(model,progress,standalone,{profile}))
    if(explode === 1) terminal = report
  }
  for(const [mate,distance] of progress) if(distance < mate.insertionDepth) withdrawalErrors.push(`${mate.pin}: incomplete extraction`)
  for(const explode of [...samples].sort((first,second)=>second-first)) {
    model.pose({standalone,explode})
    for(const mate of progress.keys()) {
      const pin=model.registry.get(mate.pin).object,host=model.registry.get(mate.host).object
      const delta=pin.position.clone().sub(host.position).sub(new THREE.Vector3(...mate.restDeltaWorld))
      const axis=new THREE.Vector3(...mate.axisLocal).applyQuaternion(pin.quaternion)
      const distance=delta.dot(axis)*mate.withdrawalSign
      if(distance>progress.get(mate)+1e-5 || (distance<mate.insertionDepth && delta.cross(axis).length()>1e-5)) {
        withdrawalErrors.push(`${mate.pin}: invalid reverse at ${explode}`)
      }
      progress.set(mate,distance)
    }
  }
  return {scope:standalone??'all',parts:parts.length,samples:samples.size,candidates,failures,withdrawalErrors,reverseMates:progress.size,
    terminalGaps:terminal.gapViolations,minGapMm:terminal.minGapMm,measurementCapped:terminal.gapSearchCapped}
}

function exercise() {
  const samples = [], failures = []
  for(let index=0;index<=30;index++) {
    const ratio = index/30
    samples.push({boltCycle:55*ratio,triggerPull:ratio,magDrop:90*ratio,bipodDeploy:90*ratio,scopeCapsOpen:115*ratio,cheekRiser:18*ratio,zoomRing:95*ratio})
  }
  for(const angle of [.01,.1,.5,1,2,89.9,90]) samples.push({bipodDeploy:angle,magDrop:90,boltCycle:55,triggerPull:1})
  for(const input of samples) {
    const kin = model.pose({input})
    const report = auditSpatial(model.parts,{profile,assembled:false})
    if(report.overlapPairs.length) failures.push({input,pairs:report.overlapPairs})
    const tip = model.registry.get('leg-post-1').object.position
    assert.ok(Math.hypot(tip.x-kin.spring.front[0],tip.y-kin.spring.front[1]) < 1e-7)
    assert.ok(Math.abs(model.registry.get('carriage').object.position.x + input.boltCycle)<1e-7)
    assert.ok(Math.abs(model.registry.get('battery-cap').object.position.y - 115 + input.magDrop)<1e-7)
    assert.ok(Math.abs(model.registry.get('cheek-rest').object.position.y-kin.cheekRiser)<1e-7)
    for(const end of scope.ends) {
      const carrier=model.registry.get(`${end.id}-cap`).object
      const pin=model.registry.get(`${end.id}-pin`).object.position
      const local=new THREE.Vector3(...hinge(end)).sub(new THREE.Vector3(end.station,scope.height,0))
      assert.ok(local.applyMatrix4(carrier.matrixWorld).distanceTo(pin)<1e-7)
      assert.ok(Math.abs(carrier.rotation.z-kin.capAngle*end.sign)<1e-7)
    }
  }
  return {samples:samples.length,failures}
}

function film(begin) {
  const failures=[]
  for(let frame=begin;frame<begin+30;frame++) {
    const {input,explode}=timeline(frame/119)
    model.pose({input,explode})
    const result=auditSpatial(model.parts,{profile,assembled:false})
    if(result.overlapPairs.length) failures.push({frame,pairs:result.overlapPairs})
  }
  return {begin,samples:30,failures}
}

function depthAt(station,object) {
  const ray = new THREE.Raycaster(new THREE.Vector3(station,275,0),new THREE.Vector3(0,-1,0))
  return ray.intersectObject(object,true)[0]?.point.y
}

function negativeTests() {
  const rail = model.registry.get('dorsal-rail'), test = () => Math.abs(depthAt(441.5,rail.object)-262)<.005
  for(let tooth=0;tooth<45;tooth++) {
    const station = 441.5+(tooth-22)*10.01
    assert.ok(Math.abs(depthAt(station,rail.object)-262)<.005)
    assert.ok(Math.abs(depthAt(station+4.5,rail.object)-265)<.005)
  }
  const plug = new THREE.Mesh(new THREE.BoxGeometry(4,3,16))
  plug.position.set(0,7.5,0)
  try {
    rail.object.add(plug); model.root.updateMatrixWorld(true)
    assert.equal(test(),false)
  } finally { rail.object.remove(plug); plug.geometry.dispose(); plug.material.dispose() }
  assert.equal(test(),true)
  const stock = model.registry.get('upper').mesh.geometry
  assert.ok(signedVolume(stock)>0 && signedVolume(stock.clone().scale(-1,1,1))<0)
  const pivot = model.registry.get('pivot-224')
  try {
    pivot.object.position.x += .9
    assert.ok(validateCoaxialPairs(model,{profile}).length)
    assert.ok(trackWithdrawal(model,new Map(),null,{profile}).length)
    assert.ok(auditSpatial([pivot,model.registry.get('lower')],{profile,assembled:false}).overlapPairs.length)
  } finally { model.pose() }
  try {
    rail.object.position.y+=8
    model.root.updateMatrixWorld(true)
    assert.ok(auditSpatial(model.parts,{profile}).disconnectedParts.includes('dorsal-rail'))
  } finally { model.pose() }
  assert.throws(()=>solveKinematics({boltCycle:55.01}),RangeError)
  assert.throws(()=>solveKinematics({bipodDeploy:-.01}),RangeError)
  assert.throws(()=>solveKinematics({scopeCapsOpen:115.01}),RangeError)
  assert.throws(()=>solveKinematics({cheekRiser:18.1}),RangeError)
  assert.deepEqual(timeline(0),timeline(1))
  try {
    for(const part of model.parts) if(['scope_mount','optical_scope'].includes(part.subassemblyId)||part.instanceId.startsWith('cup-')) part.object.position.y+=12
    model.root.updateMatrixWorld(true)
    const unsupported=auditSpatial(model.parts,{profile}).disconnectedParts
    assert.ok(unsupported.includes('scope-saddle') && unsupported.includes('qd-sole'))
  } finally { model.pose() }
  const snapshot = ()=>model.parts.map(part=>part.mesh.matrixWorld.toArray())
  const rest = snapshot()
  model.pose({explode:.82}); const exploded = snapshot()
  model.pose({explode:.16}); model.pose({explode:.82}); assert.deepEqual(snapshot(),exploded)
  model.pose(); assert.deepEqual(snapshot(),rest)
  return ['inverted-shell','blocked-slot','floating-optic','floating-rail','eccentric-pin','early-drift','overlap','stroke-overrun','repeatable-seek']
}

function runBatch(scopes) {
  return new Promise((resolve,reject)=>{
    const worker = new Worker(new URL(import.meta.url),{workerData:scopes})
    worker.once('message',resolve); worker.once('error',reject)
    worker.once('exit',code=>{ if(code) reject(Error(`Audit worker failed (${code})`)) })
  })
}

if(!isMainThread) {
  parentPort.postMessage(workerData==='motion'?exercise():typeof workerData==='number'?film(workerData):workerData.map(sweep))
} else {
  const geometry = geometryGates(model)
  const baseline = auditSpatial(model.parts,{profile})
  const coaxialErrors = validateCoaxialPairs(model,{profile})
  assert.deepEqual(coaxialErrors,[])
  assert.deepEqual(baseline.overlapPairs,[])
  assert.deepEqual(baseline.disconnectedParts,[])
  const faults = negativeTests()
  const grouped = systems.map(system=>system.id)
  const heavy=['accelerator_core','bipod','optical_scope','scope_mount']
  const batches = [[null],...heavy.map(id=>[id]),grouped.filter(id=>!heavy.includes(id))]
  const [motion,...reports] = await Promise.all(['motion',0,30,60,90,...batches].map(runBatch))
  const movie=reports.slice(0,4),domains=reports.slice(4)
  const sweeps = domains.flat()
  const totals = {overlaps:baseline.overlapPairs.length,exemptPairs:0,floating:baseline.disconnectedParts.length,
    explodeHits:sweeps.reduce((total,scope)=>total+scope.failures.length,0),motionHits:motion.failures.length,
    filmHits:movie.reduce((total,batch)=>total+batch.failures.length,0),gapViolations:sweeps.reduce((total,scope)=>total+scope.terminalGaps.length,0),
    withdrawalErrors:sweeps.reduce((total,scope)=>total+scope.withdrawalErrors.length,0)}
  const ok = Object.values(totals).every(total=>total===0)
  const results = {ok,sourceHash:await sourceHash(),profile:profile.id,...geometry,...totals,
    pairs:baseline.totalPairs,candidates:baseline.candidates,triangles:baseline.triangles,contacts:baseline.contacts,
    supports:baseline.supports,roots:baseline.roots,coaxialPairs:model.coaxialInsertPairs,sweeps,motion,movie,faults,
    elapsedMs:Math.round(performance.now()-started),peakRssBytes:process.resourceUsage().maxRSS*1024}
  await mkdir('captures/final',{recursive:true})
  await writeFile('captures/final/spatial.json',JSON.stringify(results,null,2))
  console.log({parts:geometry.partCount,manifoldChecks:geometry.manifoldChecks.length,maxFlatPanelDistortionDeg:geometry.maxFlatPanelDistortionDeg,...totals})
  if(!ok) console.error(JSON.stringify({motion,movie,failed:sweeps.filter(scope=>scope.failures.length||scope.terminalGaps.length||scope.withdrawalErrors.length)}))
  assert.ok(ok)
}
