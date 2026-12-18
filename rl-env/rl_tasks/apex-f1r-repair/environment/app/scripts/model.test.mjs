import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3,Quaternion,Vector3 } from 'three'
import { solveKinematics,rad } from '../src/kin.js'
import { createModel } from '../src/model.js'
import { systems } from '../src/systems.js'
import { auditSpatial,inspectPair,trackWithdrawal,validateCoaxialPairs,worldParts } from '../templates/spatial-audit.mjs'
import { measureContinuousRatioError,measureOffAxisRotationRad,verifyFaultInjectionClearsBore,verifyReversibleDAG } from '../templates/verify-mechanics.test.mjs'
import { checkGeometryIntegrity } from '../templates/kit/qa/verifier.js'
import { units } from '../src/geometry.js'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'

const model=createModel(),options={profile:'ground-vehicle'}
const part=id=>model.registry.get(id),frame=id=>part(id).frame
const pose=(input={},settings={})=>model.update(solveKinematics(input),settings)
const sample=()=>model.parts.map(item=>item.frame.matrixWorld.toArray())
const gap=(first,second)=>inspectPair(...worldParts([part(first),part(second)],options)).distance
const angularError=(first,second)=>first.angleTo(second)
const rotation=id=>frame(id).getWorldQuaternion(new Quaternion())

test('P1: unique reversible inventory, ownership and isolated visibility',()=>{
  const order=verifyReversibleDAG(model.parts)
  assert.equal(model.registry.size,order.length)
  assert.ok(order.length>=550&&order.length<=720)
  const owners=new Set()
  for (const item of model.parts) item.object.traverse(node=>{
    if (!node.isMesh) return
    assert.ok(!owners.has(node));owners.add(node)
  })
  const baseline=sample()
  try {
    for (const {id} of systems) {
      pose({steerAngle:-20,rideHeight:18,wheelSpin:9},{standalone:id,explode:.8})
      const expected=model.parts.filter(item=>item.subassemblyId===id)
      const complete=()=>model.parts.filter(item=>item.object.visible).length===expected.length&&expected.every(item=>item.object.visible)
      assert.ok(complete());expected[0].object.visible=false;assert.ok(!complete())
    }
    assert.throws(()=>verifyReversibleDAG([...model.parts,model.parts[0]]))
    assert.throws(()=>verifyReversibleDAG([{instanceId:'shock',blockedBy:['fork']},{instanceId:'fork',blockedBy:['shock']}]))
  } finally {pose()}
  assert.deepEqual(sample(),baseline)
})

test('P1: 720 degree analytic steering, static link lengths, damper and rim stops',()=>{
  let minLength=Infinity
  for (let index=0;index<=720;index++) {
    const value=solveKinematics({rideHeight:18*Math.cos(index*rad),steerAngle:20*Math.sin(index*rad),wheelSpin:index*rad})
    assert.ok(value.maxError<1e-8)
    for (const item of value.corners) minLength=Math.min(minLength,item.shockLength)
    if (Math.abs(value.steerAngle)>.01) {
      const turns=value.corners.slice(0,2).map(item=>Math.abs(item.yaw))
      const positive=angles=>value.steerAngle>0?angles[0]>angles[1]:angles[1]>angles[0]
      assert.ok(positive(turns));assert.ok(!positive(turns.reverse()))
    }
  }
  assert.ok(112<=.85*minLength)
  const travel=[-18,-9,0,9,18].map(rideHeight=>solveKinematics({rideHeight}).corners)
  for (const [index,previous] of travel.slice(0,-1).entries()) for (const [corner,pose] of previous.entries()) {
    assert.ok(travel[index+1][corner].springSpan<pose.springSpan)
    assert.ok(travel[index+1][corner].springSpan>(pose.front?9.5:7)*7)
  }
  assert.equal(solveKinematics({steerAngle:80}).steerAngle,20)
  assert.equal(solveKinematics({rideHeight:-40}).rideHeight,-18)
  assert.throws(()=>solveKinematics({wheelSpin:NaN}))
})

test('P1: rolling signs, fixed calipers and off-axis injection',()=>{
  const values=[0,.1,1,6,13,44]
  const measured=[]
  const state={rideHeight:8,steerAngle:14}
  pose(state)
  const orientation=rotation('FL-caliper')
  const spin=part('FL-rim').object.parent,rest=spin.quaternion.clone(),axis=new Vector3(1,0,0)
  try {
    for (const wheelSpin of values) {
      pose({...state,wheelSpin});measured.push(spin.rotation.x)
      assert.ok(angularError(orientation,rotation('FL-caliper'))<1e-6)
      assert.ok(measureOffAxisRotationRad(spin,rest,axis)<1e-6)
      assert.ok(angularError(rotation('FL-rotor'),rotation('FL-rim'))<1e-6)
      assert.ok(angularError(rotation('FR-rotor'),rotation('FR-rim'))<1e-6)
    }
    assert.ok(measureContinuousRatioError(values,measured,1)<1e-10)
    assert.ok(measureContinuousRatioError(values,measured,.5)>1)
    frame('FL-caliper').rotation.x+=.15
    assert.ok(angularError(orientation,rotation('FL-caliper'))>.14)
    spin.rotateZ(.04);assert.ok(measureOffAxisRotationRad(spin,rest,axis)>.039)
  } finally {frame('FL-caliper').rotation.x=0;spin.rotation.set(0,0,0);pose()}
})

test('P1: real rotor genus, signed volume, full UV projection and ground contacts',()=>{
  const result=auditSpatial(model.parts,options)
  assert.deepEqual(result.overlapPairs,[]);assert.deepEqual(result.disconnectedParts,[])
  assert.equal(result.roots.length,4)
  for (const {id,front,side} of solveKinematics().corners) {
    const bounds=new Box3().setFromObject(frame(`${id}-slick`),true)
    assert.equal(bounds.min.y,0);assert.equal(bounds.max.y,720)
    const center=bounds.getCenter(new Vector3())
    assert.ok(Math.abs(center.x-side*(front?810:790))<.01)
    assert.ok(Math.abs(center.z-(front?1800:-1800))<.01)
    const rotor=frame(`${id}-rotor`).children[0].geometry
    const topology=checkGeometryIntegrity(rotor,units)
    assert.equal(topology.status,'PASS');assert.ok(topology.metrics.signedVolume_m3>0)
    const vertices=new Set(),points=rotor.attributes.position
    for (let index=0;index<points.count;index++) vertices.add([points.getX(index),points.getY(index),points.getZ(index)].join(','))
    assert.ok(1-(vertices.size-points.count/6)/2>=31)
  }
  assert.ok(auditSceneMetricUV0(model.root).ok)
})

test('P1: axes, premature lateral withdrawal, reversal and deep bore',()=>{
  const journal=part('FL-upper-aft-pin').object,host='FL-upper-aft-clevis'
  const progress=new Map()
  try {
    assert.deepEqual(validateCoaxialPairs(model,options),[])
    journal.position.x=2
    assert.ok(validateCoaxialPairs(model,options).some(message=>message.includes(host)))
    assert.ok(trackWithdrawal(model,progress).some(message=>message.includes('lateral')))
    journal.position.set(0,8,0);trackWithdrawal(model,progress)
    journal.position.y=4;assert.ok(trackWithdrawal(model,progress).some(message=>message.includes('reversing')))
    journal.position.y=8
    assert.throws(()=>verifyFaultInjectionClearsBore({travelMm:8,insertionDepthMm:39,contactToleranceMm:1.5,measuredGapMm:gap(host,journal.name)}))
    journal.position.y=93
    assert.ok(verifyFaultInjectionClearsBore({travelMm:93,insertionDepthMm:39,contactToleranceMm:1.5,measuredGapMm:gap(host,journal.name)}))
    const report=auditSpatial(model.parts,options)
    assert.ok(report.disconnectedParts.includes(journal.name))
  } finally {pose()}
  assert.deepEqual(validateCoaxialPairs(model,options),[])
})

test('P1: disconnected feed and deterministic inverse path',()=>{
  const line=part('FL-brake-line').object
  try {
    assert.ok(gap('FL-caliper',line.name)<1.5)
    line.position.x+=26
    assert.ok(gap('FL-caliper',line.name)>1.5)
  } finally {pose()}
  const input={steerAngle:-10,wheelSpin:13.7,rideHeight:11}
  pose(input,{explode:.8});const control=sample()
  pose({},{explode:.1});pose(input,{explode:.8});assert.deepEqual(sample(),control)
  pose();assert.ok(gap('FL-caliper',line.name)<1.5)
})

test('P2: DRS pure twist, both actuator seats, stops and reversed winding',()=>{
  const panel=frame('RW-flap'),initial=panel.quaternion.clone()
  const axis=new Vector3(1,0,0)
  try {
    for (let drsOpen=0;drsOpen<=38;drsOpen++) {
      pose({drsOpen})
      assert.ok(Math.abs(panel.rotation.x+drsOpen*rad)<1e-10)
      assert.ok(measureOffAxisRotationRad(panel,initial,axis)<1e-6)
      assert.ok(gap('RW-actuator','RW-cylinder')<1.5&&gap('RW-flap','RW-cylinder')<1.5)
      const result=auditSpatial(model.parts.filter(item=>item.subassemblyId==='rear_wing_drs'),{...options,assembled:false})
      assert.deepEqual(result.overlapPairs,[])
    }
    assert.equal(solveKinematics({drsOpen:81}).drsOpen,38)
    assert.equal(solveKinematics({drsOpen:-1}).drsOpen,0)
    const blades=[1,2,3,4].map(index=>frame(`FW-plane-${index}`).children[0].geometry)
    for (const blade of blades) {
      assert.ok(blade.userData.airfoil.sections>20)
      assert.equal(checkGeometryIntegrity(blade,units).status,'PASS')
      assert.ok(checkGeometryIntegrity(blade.clone().scale(-1,1,1),units).metrics.signedVolume_m3<0)
    }
    for (const index of [1,2,3]) assert.ok(gap(`FW-plane-${index}`,`FW-plane-${index+1}`)>3)
  } finally {pose()}
})

test('P2: one inventory, 3D mat support, missing root injection and reversible kit',()=>{
  const reference=sample(),settings={...options,supportMode:'multi_root'}
  try {
    pose({},{kit:1});const target=sample()
    assert.ok(model.parts.every(part=>part.kit.slot&&part.object.visible))
    assert.equal(model.kitSlots.flatMap(slot=>slot.parts).length,model.parts.length)
    const kit=auditSpatial(model.parts,settings)
    assert.deepEqual(kit.overlapPairs,[]);assert.deepEqual(kit.disconnectedParts,[])
    const partSet=model.kitSlots.find(slot=>slot.id==='halo').parts
    for(const item of partSet) item.object.position.y+=30
    assert.equal(auditSpatial(partSet,settings).disconnectedParts.length,partSet.length)
    pose({},{kit:.25});pose({},{kit:1});assert.deepEqual(sample(),target)
  } finally {pose()}
  assert.deepEqual(sample(),reference)
})
