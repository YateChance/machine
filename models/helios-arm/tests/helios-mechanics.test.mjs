import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {createModel} from '../src/model.js'
import {trajectory,limits,rad,tau,createRig} from '../src/rig.js'
import {diagnose} from '../src/diagnostics.js'
import {scanClearance} from './clearance.mjs'

const model=createModel(),{rig,order,byId,removed}=model
const near=(actual,expected,epsilon=1e-8)=>assert.ok(Math.abs(actual-expected)<epsilon,`${actual} vs ${expected}`)
function checkPose(pose,time,maxima) {
  rig.update(pose,time*20,removed)
  const metrics=diagnose(rig)
  assert.equal(metrics.hasNaNMatrix,false)
  assert.equal(metrics.jointLimitViolations,0)
  assert.equal(metrics.physicalPinCount,33)
  for(const [field,tolerance] of Object.entries({maxOffAxisJointAngle_rad:1e-6,maxPinAxisMisalignment_rad:1e-6,maxLinkagePinError_mm:.01,maxSliderError_mm:.01})) {
    assert.ok(metrics[field]<tolerance,`${field} at ${time}: ${metrics[field]}`)
    maxima[field]=Math.max(maxima[field]||0,metrics[field])
  }
  const scalar=node=>rig.joints.find(entry=>entry.node===node).value
  near(scalar(rig.pinion),-4*scalar(rig.turret))
  const [left,right]=rig.digits.slice(2).map(digit=>digit.spread)
  near(scalar(left),-scalar(right))
  near(left.getWorldPosition(new Vector3()).distanceTo(right.getWorldPosition(new Vector3())),20.9)
  for(const [index,gear] of rig.gears.entries())near(scalar(gear),(index%2?1:-1)*scalar(rig.roll))
  for(const stage of rig.stages) {
    const distance=stage.tail.getWorldPosition(new Vector3()).distanceTo(stage.pivot.getWorldPosition(new Vector3()))
    near(stage.travel.position.x,distance)
    near(scalar(stage.shaft),tau*(distance-.73*stage.length)/5)
    near(scalar(stage.top),scalar(stage.bottom))
  }
  return metrics
}

test('nine subassemblies, serialized metadata, physical instances and reversible DAG',()=>{
  const summary=model.summary()
  assert.equal(summary.subassemblies.length,9)
  assert.ok(summary.totalInstances>=290&&summary.uniquePartNumbers>=34)
  assert.equal(new Set(order).size,summary.totalInstances)
  assert.ok(new Set(model.parts.flatMap(item=>item.meshes.map(mesh=>mesh.geometry))).size>=34)
  for(const {meta,meshes} of model.parts) {
    for(const key of ['partNumber','instanceId','nameZh','nameEn','category','material','mateType','subassemblyId'])assert.ok(meta[key])
    assert.ok(meta.dimensions_mm.every(value=>value>0)&&meta.mass_g>0&&meshes.length>0)
    assert.ok(!meta.parentInstanceId||byId.has(meta.parentInstanceId))
    assert.ok(meshes.every(mesh=>mesh.userData.id===meta.instanceId))
    near(Math.hypot(...meta.explodeAxisLocal),1)
  }
  assert.equal(model.move('reticle'),false)
  for(const id of order)assert.ok(model.move(id),id)
  assert.equal(removed.size,summary.totalInstances)
  assert.equal(model.move('lens_bolt0',true),false)
  for(const id of order.toReversed())assert.ok(model.move(id,true),id)
  assert.equal(removed.size,0)
})

test('200 cycle samples: twist, world axes, link closures, locked tool, insertion and reverse',()=>{
  const maxima={},phases=new Set()
  for(let index=0;index<200;index++) {
    const time=index/199,pose=trajectory(time),metrics=checkPose(pose,time,maxima)
    phases.add(pose.phase)
    if(pose.grip===1) {
      near(metrics.toolCenterError_mm,0,.01);near(metrics.toolAxisError_rad,0,1e-6)
      assert.ok(metrics.forces_N.every(value=>value>0))
      near(rig.roll.rotation.x,rig.lock.rotation.x)
    }
    if(pose.stroke>0)near(pose.twist,60)
    if(pose.stroke<42) {
      near(metrics.cartridgeOffset_mm,0,.01);near(metrics.cartridgeTilt_rad,0,1e-6)
    }
    near(metrics.stroke_mm,pose.stroke)
  }
  assert.equal(phases.size,5)
  const inspection=trajectory(.6)
  near(inspection.stroke,42);near(inspection.tilt,32);near(inspection.twist,60)
  assert.deepEqual({...trajectory(1),phase:1},trajectory(0))
  console.log('cycle',maxima)
})

test('300 manual poses, all 64 six-axis limit corners plus seeded intermediate positions',()=>{
  let seed=701
  const maxima={}
  for(let index=0;index<300;index++) {
    const pose=trajectory(0)
    for(const [bit,[key,[min,max]]] of Object.entries(limits).entries()) {
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      pose[key]=min+(max-min)*(index<64?(index>>bit)&1:seed/4294967296)
    }
    checkPose(pose,index/300,maxima)
  }
  console.log('manual',maxima)
})

test('injected swing, displaced pin and bad travel are detected',()=>{
  const specimen=createRig()
  specimen.digits[0].crank.rotateY(.002)
  specimen.stages[1].travel.position.z+=.15
  specimen.pinion.setScalar(400*rad)
  const report=diagnose(specimen)
  assert.ok(report.maxOffAxisJointAngle_rad>.0019)
  assert.ok(report.maxPinAxisMisalignment_rad>.0019)
  assert.ok(report.maxLinkagePinError_mm>.14&&report.maxSliderError_mm>.14)
  assert.equal(report.jointLimitViolations,1)
  const pin=byId.get('fore_screw_pin').meshes[0]
  pin.position.y+=.1
  assert.ok(diagnose(rig).maxLinkagePinError_mm>.09)
  pin.position.y-=.1
})

test('broken transmission freezes the affected drive, then resumes after repair',()=>{
  for(const [id,chain,read] of [
    ['pinion_15','J1',()=>rig.turret.rotation.y],['main_screw_pin','J2',()=>rig.stages[0].top.rotation.z],
    ['fore_screw_pin','fore',()=>rig.stages[1].top.rotation.z],['bevel_2','J4',()=>rig.roll.rotation.x],
    ...rig.digits.map(digit=>[digit.id+'_pin3',digit.id,()=>digit.crank.rotation.z])
  ]) {
    rig.update(trajectory(0))
    const start=read(),sequence=model.plan(id)
    for(const key of sequence)assert.ok(model.move(key))
    rig.update(trajectory(.45),9,removed)
    near(read(),start)
    assert.deepEqual(rig.brokenChains,[chain])
    assert.ok(rig.digits.filter(digit=>digit.id!==chain).every(digit=>digit.grip===1))
    for(const key of sequence.toReversed())assert.ok(model.move(key,true))
    rig.update(trajectory(.45),9,removed)
    assert.notEqual(start,read());assert.deepEqual(rig.brokenChains,[])
  }
})

test('mesh sweep: stator, three J slots and V cradle vs cartridge, lugs, palm and fingers',()=>{
  const results=scanClearance(model,Array.from({length:201},(_,index)=>index/200),true)
  console.log('BVH tests',results.pairs)
  assert.ok(results.pairs>1000)
  assert.deepEqual(results.hits,{})
})
