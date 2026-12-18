import {test} from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {buildModel} from '../src/model.js'
import {subassemblies} from '../src/assembly.js'
import {diagnostics} from '../src/diagnostics.js'
import {permutation,sequence,beat,moves} from '../src/cube.js'
import {pose,seek,brokenChains,canTurn} from '../src/motion.js'

const model=buildModel()
test('BOM has physical meshes, unique IDs and a reversible blocker DAG',()=>{
  const bom=model.bom
  assert.ok(bom.length>=350);assert.ok(new Set(bom.map(entry=>entry.partNumber)).size>=38)
  assert.equal(new Set(bom.map(entry=>entry.instanceId)).size,bom.length)
  assert.equal(model.order.length,bom.length)
  assert.deepEqual(new Set(bom.map(entry=>entry.subassemblyId)),new Set(Object.keys(subassemblies)))
  assert.equal(Object.keys(subassemblies).length,10)
  for(const entry of bom){
    for(const name of ['instanceId','partNumber','nameZh','nameEn','category','material','mateType','stage','explodeAxisLocal','mass_g','dimensions_mm','blockedBy','parentInstanceId'])assert.ok(Object.hasOwn(entry,name),`${entry.instanceId}: ${name}`)
    assert.ok(entry.mass_g>0&&entry.dimensions_mm.every(value=>value>0))
    assert.ok(model.parts.get(entry.instanceId).meshes.length>0)
  }
  assert.equal(model.change('window0').blockedBy.length,4)
  const removed=model.change('window0',false,true)
  assert.equal(removed.changed.length,5);assert.equal(model.change(removed.changed[0],true).ok,false)
  for(const id of removed.changed.toReversed())assert.equal(model.change(id,true).ok,true)
  for(const id of model.order)assert.equal(model.change(id).ok,true,id)
  assert.equal(model.tray.length,bom.length)
  for(const id of model.order.toReversed())assert.equal(model.change(id,true).ok,true,id)
  assert.equal(model.tray.length,0)
})

test('Discrete cube returns all coordinates and orientations without drift',()=>{
  const commutator=Array.from({length:6},()=>['R','U',"R'","U'"]).flat()
  const solve=commands=>permutation(commands).map(({coord,matrix})=>[coord.toArray().map(value=>value||0),matrix.toArray()])
  const home=solve([])
  assert.equal(home.length,27);assert.equal(model.bom.filter(entry=>entry.category==='inlay').length,54)
  assert.deepEqual(solve(commutator),home);assert.deepEqual(solve(sequence),home)
  for(const move of Object.keys(moves))assert.deepEqual(solve(Array(4).fill(move)),home)
  seek(model,1,false);assert.equal(model.cube.getState().solved,true)
  assert.deepEqual(beat(1).history,sequence)
})

test('Physical pin axes, four bars, tactile clearances and hard stops across 1,744 poses',()=>{
  const maxima={};let samples=0
  function inspect(){
    const report=diagnostics(model,false)
    assert.ok(report.pinCount>=30);assert.ok(report.ok,JSON.stringify({sample:samples,report}))
    for(const [key,value] of Object.entries(report))if(typeof value==='number')maxima[key]=Math.max(maxima[key]??0,value)
    samples++
  }
  for(let index=0;index<=1080;index++){seek(model,index/1080,false);inspect()}
  for(const move of ['U',"U'",'R',"R'",'F',"F'",'L',"L'",'D',"D'",'X','Y','Z'])for(let index=0;index<=50;index++){
    pose(model,{move,progress:index/50},false);inspect()
  }
  assert.equal(samples,1744);assert.ok(maxima.maxOffAxisJointAngle_rad<1e-6);assert.ok(maxima.maxPinAxisMisalignment_rad<1e-6)
  assert.ok(maxima.maxLinkagePinError_mm<.01);assert.ok(maxima.maxCoplanarityError_mm<.0001)
  assert.equal(maxima.nonFiniteMatrices,0);assert.equal(maxima.jointLimitViolations,0)
  writeFileSync('docs/mechanics.json',JSON.stringify({samples,maxima},null,2))
})

test('Fault injection: swing, rotated mesh, translated pin and broken linkage must fail',()=>{
  seek(model,.17,false)
  const {solid}=model.pins.find(pin=>pin.id==='index_pip_pin')
  solid.rotation.x=.01
  assert.ok(diagnostics(model).maxPinAxisMisalignment_rad>.009);assert.equal(diagnostics(model).ok,false)
  solid.rotation.x=0;solid.position.y+=.18
  assert.ok(diagnostics(model).maxPinOffset_mm>.17);assert.equal(diagnostics(model).ok,false)
  solid.position.y-=.18
  const joint=model.fingers[1].pivots[1];joint.rotation.y=.004
  assert.ok(diagnostics(model).maxOffAxisJointAngle_rad>.003);joint.rotation.y=0
  const rod=model.links[1].coupler;rod.position.x=.3
  assert.ok(diagnostics(model).maxLinkagePinError_mm>.29);rod.position.x=0
  assert.equal(diagnostics(model).ok,true)
})

test('A missing drive or joint freezes its descendants and blocks the corresponding turn',()=>{
  for(const id of ['index_mcp_pin','index_coupler','drive1_slider','index_pip_pin']){
    seek(model,0,false)
    const distal=model.fingers[1].pivots[2],before=distal.quaternion.clone(),other=model.fingers[0].pivots[0].rotation.z
    const {changed}=model.change(id,false,true)
    assert.equal(canTurn(model,'U'),false);assert.equal(brokenChains(model)[0].key,'index')
    seek(model,.2,false);assert.deepEqual(distal.quaternion.toArray(),before.toArray())
    assert.notEqual(model.fingers[0].pivots[0].rotation.z,other)
    for(const removed of changed.toReversed())model.change(removed,true)
    assert.equal(canTurn(model,'U'),true);seek(model,.2,false);assert.notDeepEqual(distal.quaternion.toArray(),before.toArray())
  }
})
