import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Scene, Vector3 } from 'three'
import { createModel } from '../src/model.js'
import { fingerData, padRadius } from '../src/kinematics/solver.js'
import { measureOffAxisRotationRad } from '../src/kinematics/mechanics.js'
import { Layout } from '../src/assembly/layout.js'
import { InspectionTray } from '../src/assembly/tray.js'
import { Finish } from '../src/viewport/finish.js'

const position = node => new Vector3().setFromMatrixPosition(node.matrixWorld)
const axis = node => new Vector3().setFromMatrixColumn(node.matrixWorld,2).normalize()

test('Serial hinges, coplanar joints and closed four-bars throughout 1,103 poses',context=>{
  const model = createModel(), {study,fingers} = model
  const maxima = {maxOffAxisJointAngle_rad:0,maxPinAxisMisalignment_rad:0,maxLinkagePinError_mm:0}
  let samples = 0, flatness = 0, minGap = Infinity, minContacts = 5, maxLayerGap = 0, layerSamples = 0
  const inspect = label => {
    const report = model.diagnostics()
    samples++
    assert.equal(report.revoluteCount,67)
    assert.equal(report.hasNaNMatrix,false,label)
    assert.equal(report.jointLimitViolations,0,label)
    assert.ok(report.maxOffAxisJointAngle_rad<1e-6,label)
    assert.ok(report.maxPinAxisMisalignment_rad<1e-6,label)
    assert.ok(report.maxLinkagePinError_mm<.01,label)
    for (const key of Object.keys(maxima)) maxima[key]=Math.max(maxima[key],report[key])
    if (study.holding) {
      minGap = Math.min(minGap,...report.tipClearances_mm)
      minContacts = Math.min(minContacts,report.tipClearances_mm.filter(gap=>gap<.5).length)
      assert.ok(minGap>=0 && minContacts>=3,label)
      const action = model.cube.active
      if (study.phase===2 && !action.roll) {
        const index = {U:1,D:3,F:1,B:4,L:0,R:2}[action.move[0]]
        assert.equal(study.target,fingers[index].key)
        const center = model.cube.pivot.worldToLocal(position(fingers[index].pad.socket))
        const offsets = center.toArray().map((value,axis)=>axis===action.index ?
          Math.abs(value*action.side-18.8)-9.75 : Math.abs(value)-28.55)
        const gap = Math.hypot(...offsets.map(value=>Math.max(0,value)))-padRadius(index)
        assert.ok(gap>=0 && gap<.1,`${label} active layer gap ${gap} mm`)
        maxLayerGap = Math.max(maxLayerGap,gap)
        layerSamples++
      }
    }
    for (const [index,finger] of fingers.entries()) {
      const {baseMount,saddle,pivots,pad,pose,joints,bars,cord,line} = finger
      const {base,mountQuat,lengths} = fingerData[index]
      assert.deepEqual(baseMount.position.toArray(),base)
      assert.ok(baseMount.quaternion.equals(mountQuat))
      assert.equal(saddle.socket.parent,baseMount)
      assert.equal(cord.socket.parent,saddle.socket)
      assert.equal(saddle.socket.rotation.x,0)
      assert.equal(saddle.socket.rotation.z,0)
      const points = [...pivots,pad.socket].map(position)
      const [mcp,pip,dip,tip] = points
      const normal = pip.clone().sub(mcp).cross(dip.clone().sub(mcp))
      assert.ok(normal.length()>1e-6,label)
      const residual = Math.abs(tip.clone().sub(mcp).dot(normal.normalize()))
      flatness = Math.max(flatness,residual)
      assert.ok(residual<1e-4,`${label} ${finger.key}: ${residual} mm`)
      for (const [number,point] of points.entries()) assert.ok(point.distanceTo(pose.points[number])<1e-9,label)
      for (const [number,pivot] of pivots.entries()) {
        assert.equal(pivot.parent,number?pivots[number-1]:saddle.socket)
        assert.deepEqual(pivot.position.toArray(),[number?lengths[number-1]:0,0,0])
        assert.equal(pivot.rotation.x,0)
        assert.equal(pivot.rotation.y,0)
        assert.equal(joints[number].pulley.socket.rotation.z,pivot.rotation.z*.5)
        if (number) assert.ok(pivot.rotation.z>=.03 && pivot.rotation.z<=(number===1?1.65:1.36),label)
        if (number<2) assert.equal(bars[number].rockers[1].socket.rotation.z,.92+pivots[number+1].rotation.z)
        const shaft = joints[number].shaft
        assert.ok(position(shaft).sub(points[number]).cross(axis(shaft)).length()<1e-9,label)
        const arc = line.geometry.parameters.path.curves[number*2+1]
        for (const fraction of [0,.5,1]) {
          const center = arc.getPoint(fraction)
          assert.equal(center.z,0)
          assert.ok(Math.abs(center.applyMatrix4(cord.socket.matrixWorld).distanceTo(points[number])-4.35)<1e-9,label)
        }
      }
    }
  }
  for (const move of [...'UFRLDXYZB'].flatMap(code=>[code,code+"'"])) {
    study.reset()
    assert.ok(study.enqueue([move]))
    for (let frame=0;frame<=50;frame++) {
      study.advance(frame?study.duration/50:0)
      inspect(`${move}:${frame}`)
    }
  }
  for (const preset of ['finger_wave','precision_pinch','open_rest']) {
    study.setPreset(preset)
    for (let frame=0;frame<=50;frame++) {
      study.advance(.04)
      inspect(`${preset}:${frame}`)
    }
  }
  for (let mask=0;mask<32;mask++) {
    for (const [index,finger] of fingers.entries()) study.overrides.set(finger.key,(mask>>index)&1)
    study.pose()
    inspect(`slider:${mask}`)
  }
  assert.equal(samples,1103)
  assert.equal(layerSamples,324)
  context.diagnostic(JSON.stringify({samples,...maxima,flatness,minGap,minContacts,layerSamples,maxLayerGap}))
})

test('Diagnostics detect illegal swing, tilted bearing races, reverse flexion and displaced pins',()=>{
  const model = createModel(), finger = model.fingers[1]
  const {saddle,pivots,joints,bars} = finger
  const revolutes = [model.wrist.pitch,model.wrist.hand,saddle.socket,...pivots,joints[1].pulley.socket,
    bars[0].rod.socket,...bars[1].rockers.map(rocker=>rocker.socket)]
  for (const joint of revolutes) {
    const saved = joint.quaternion.clone()
    joint.rotateX(.017)
    const result = model.diagnostics()
    assert.ok(Math.abs(result.maxOffAxisJointAngle_rad-.017)<1e-10,joint.name)
    assert.ok(result.maxPinAxisMisalignment_rad>.016,joint.name)
    joint.quaternion.copy(saved)
  }
  const normal = new Vector3(0,0,1)
  const flipped = new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI)
  assert.equal(measureOffAxisRotationRad({quaternion:flipped},new Quaternion(),normal),Math.PI)
  joints[1].races[0].rotateY(.02)
  assert.ok(model.diagnostics().maxPinAxisMisalignment_rad>.019)
  joints[1].races[0].rotateY(-.02)
  pivots[1].rotation.set(0,0,-.01)
  pivots[2].rotation.set(0,0,1.39)
  saddle.socket.rotation.set(0,.31,0)
  assert.equal(model.diagnostics().jointLimitViolations,3)
  bars[0].pins[1].socket.position.x+=.1
  assert.ok(model.diagnostics().maxLinkagePinError_mm>.099)
})

test('Frozen serial sockets survive global, local and catalog layouts; PIP ghost fits every surface',context=>{
  const model = createModel(), {bom,study,state} = model
  study.reset()
  study.enqueue(['U'])
  study.advance(.9)
  bom.root.updateMatrixWorld(true)
  const view = {model,scene:new Scene(),camera:{aspect:1.6},lines:true,frame(){}}
  const layout = new Layout(view), tray = new InspectionTray(view)
  view.finish = new Finish(view)
  const matrices = new Map([...bom.parts].map(([id,part])=>[id,part.socket.matrixWorld.clone()]))
  const part = state.get('index_pip_pin'), adjacent = state.get('index_pip_bearing_L')
  const neighbor = state.get('middle_pip_pin')
  let maxError = 0
  for (const [factor,scope,flat] of [[.55,'ALL',false],[1,'ALL',false],[.96,'SUB:finger_index',false],[0,'ALL',true],[0,'ALL',false]]) {
    Object.assign(view,{factor,scope,flat})
    layout.apply()
    for (const [id,item] of bom.parts) assert.ok(item.socket.matrixWorld.equals(matrices.get(id)),id)
    if (factor) {
      assert.ok(layout.guides.children[0].geometry.attributes.position.count>0)
      const relative = position(part.object).sub(position(adjacent.object))
      const separation = relative.clone().cross(axis(part.socket)).length()
      assert.ok(separation<1e-9)
      maxError=Math.max(maxError,separation)
      if (factor>.65) assert.ok(relative.length()>50)
      if (scope!=='ALL') assert.ok(position(neighbor.socket).equals(position(neighbor.object)))
    } else if (flat) {
      assert.ok(part.object.scale.x>0 && part.object.scale.x!==1)
    } else for (const item of bom.parts.values()) assert.ok(item.object.matrixWorld.equals(item.socket.matrixWorld))
  }
  assert.ok(state.remove(part.id,true))
  layout.apply()
  tray.enabled=true
  tray.loadSlots=()=>{}
  tray.refresh(part.id)
  assert.equal(tray.target,part.id)
  tray.ghost.updateMatrixWorld(true)
  const ghost = tray.ghost.children[0]
  assert.equal(ghost.children.length,part.surfaces.length)
  for (const [number,surface] of part.surfaces.entries()) {
    const copy = ghost.children[number]
    assert.equal(copy.geometry,surface.geometry)
    const error = position(copy).distanceTo(position(surface))
    assert.ok(error<1e-9 && axis(copy).distanceTo(axis(surface))<1e-9)
    maxError=Math.max(maxError,error)
  }
  while (state.tray.length) assert.ok(state.install())
  layout.apply()
  assert.ok(part.object.visible && part.object.matrixWorld.equals(matrices.get(part.id)))
  context.diagnostic(`Maximum exploded-axis / ghost position residual: ${maxError} mm`)
})
