import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { createModel } from '../src/model.js'
import { Cube, pitch, undo } from '../src/kinematics/cube.js'
import { fingerData } from '../src/kinematics/solver.js'

const model=createModel()
test('BOM: complete metadata, independent rigid parts, 20 powered channels',()=>{
  const {bom}=model, summary=bom.summary()
  assert.ok(summary.totalInstances>=220)
  assert.ok(summary.uniquePartNumbers>=32)
  assert.equal(summary.subassemblies.length,10)
  assert.equal([...bom.parts.keys()].filter(id=>id.startsWith('tendon_') && id!=='tendon_hub').length,20)
  for(const {meta,object} of bom.parts.values()) {
    assert.ok(object.children.length,meta.instanceId)
    for(const key of ['instanceId','partNumber','nameZh','nameEn','subassemblyId','category','material','dimensions_mm','mass_g','mateType','parentInstanceId','blockedBy']) assert.ok(meta[key]!==undefined,key)
    assert.ok(meta.dimensions_mm.every(value=>Number.isFinite(value) && value>0))
    assert.ok(meta.mass_g>0)
  }
})

test('Acyclic prerequisites: blocked cover, complete removal and reverse assembly',()=>{
  const {state,bom}=model
  assert.equal(state.remove('palm_lid'),false)
  assert.equal(state.locks('palm_lid').length,4)
  assert.equal(state.remove('palm_lid',true),true)
  assert.equal(state.install('lid_screw_2'),false)
  while(state.next()) {
    const id=state.next()
    const parent=state.get(id).meta.parentInstanceId
    if (parent) assert.ok(state.get(parent).installed,`${id} must be removed before ${parent}`)
    assert.ok(state.remove(id))
  }
  assert.equal(bom.summary().installedCount,0)
  assert.equal(new Set(state.tray).size,bom.parts.size)
  while(state.tray.length) assert.ok(state.install())
  assert.deepEqual(state.broken(),[])
  assert.equal(bom.summary().installedCount,bom.parts.size)
})

test('27 cubies: exact commutator identity and 144-move inverse, with whole-cube rolls',()=>{
  const cube=new Cube(new Group()), initial=cube.state().cells
  const commutator=['R','U',"R'","U'"]
  cube.apply(Array(6).fill(commutator).flat())
  assert.deepEqual(cube.state().cells,initial)
  const sequence=Array(12).fill(['X','L',"Z'",'U','R',"D'",'B',"Y'",'F','U','D',"F'"]).flat()
  for (const move of sequence) {
    const action=cube.begin(move)
    assert.equal(action.cells.length,action.roll?27:9)
    cube.turn(.5)
    assert.equal(Math.abs(cube.state().angle_deg),45)
    cube.finish()
    assert.equal(new Set(cube.cells.map(cell=>cell.grid.join())).size,27)
    for(const {grid,basis,group} of cube.cells) {
      assert.ok([...grid,...basis].every(value=>[-1,0,1].includes(value)))
      assert.deepEqual(group.position.toArray(),grid.map(value=>value*pitch))
      assert.ok(Math.abs(group.quaternion.length()-1)<1e-12)
    }
  }
  cube.apply(undo(sequence))
  assert.deepEqual(cube.state().cells,initial)
  assert.equal(cube.history.length,0)
})

test('51 poses per gait: finite matrices, rigid phalanges, pin closure and contact',()=>{
  const {study,fingers}=model
  for(const move of ['U','F','R','L','D','X','Y','Z'].flatMap(code=>[code,code+"'"])) {
    study.reset()
    study.enqueue([move])
    for(let frame=0;frame<=50;frame++) {
      study.advance(frame ? study.duration/50:0)
      const report=model.diagnostics()
      assert.equal(report.hasNaNMatrix,false)
      assert.ok(report.maxLinkagePinError_mm<.01)
      assert.ok(Math.min(...report.tipClearances_mm)>-.06,`${move}:${frame} ${report.tipClearances_mm}`)
      if(frame===25) assert.ok(report.tipClearances_mm.filter(value=>Math.abs(value)<.5).length>=2)
      for(const [index,finger] of fingers.entries()) {
        const {points}=finger.pose
        for(const [segment,length] of fingerData[index].lengths.entries()) {
          const span=points[segment].distanceTo(points[segment+1])
          assert.ok(Math.abs(length-span)<.01,`${move}:${frame} ${finger.key} ${segment}: ${span}`)
        }
      }
    }
  }
})

test('Removing index pin stalls U; undamaged fingers still respond to wave; repair resumes',()=>{
  const {study,state,cube,fingers}=model
  study.reset()
  const before=cube.state().cells, tip=fingers[1].pose.points[3].clone(), middle=fingers[2].pose.points[3].clone()
  assert.equal(state.remove('index_pip_pin'),false)
  assert.ok(state.remove('index_pip_pin',true))
  assert.equal(study.enqueue(['U']),false)
  study.advance(3)
  assert.deepEqual(cube.state().cells,before)
  assert.deepEqual(study.fault,['index'])
  study.setPreset('finger_wave')
  study.advance(.4)
  assert.ok(fingers[1].pose.points[3].equals(tip))
  assert.ok(fingers[2].pose.points[3].distanceTo(middle)>1)
  while(state.tray.length) state.install()
  study.setPreset('manual')
  assert.ok(study.enqueue(['U']))
  study.advance(1.8)
  assert.notDeepEqual(cube.state().cells,before)
})
