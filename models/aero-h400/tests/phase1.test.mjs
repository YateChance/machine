import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Vector3, Quaternion } from 'three'
import { auditSpatial, inspectPair, validateCoaxialPairs, worldParts, trackWithdrawal } from '../templates/spatial-audit.mjs'
import { measureContinuousRatioError, measureOffAxisRotationRad, measureSphericalJointErrorMm, verifyFaultInjectionClearsBore } from '../templates/verify-mechanics.test.mjs'
import { checkFontCoverage } from '../templates/check-fonts-and-gif.mjs'
import { createModel,systems,resolvedProfile } from '../src/model.js'
import { solveKinematics, rad, tau, dimensions, length, sub, linkLength, cabin } from '../src/kin.js'
import { maintenance, removalOrder, serviceOffset } from '../src/maintenance.js'
import { runAudit } from '../scripts/audit.mjs'

const model=createModel(), options={profile:resolvedProfile}
const record=id=>model.registry.get(id)
const pose=input=>model.pose({input})
const jointError=(index,end)=>measureSphericalJointErrorMm(record(end?`pitch-ball-horn-${index}`:`pitch-ball-base-${index}`).frame,record(`link-eye-${index}-${end}`).frame,
  new Vector3().fromArray(end?[0,0,0]:dimensions.linkLower),new Vector3().fromArray(end?dimensions.linkSpan:[0,0,0]))
const twist = part=>Math.abs(2*Math.atan2(part.frame.quaternion.y,part.frame.quaternion.w))
const read = file=>JSON.parse(readFileSync(file,'utf8'))

test('Unique physical BOM, reversible dependency graph, separate standalone ownership',()=>{
  assert.ok(model.parts.length>=560 && new Set(model.parts.map(part=>part.partNumber)).size>=140)
  assert.equal(systems.length,9)
  assert.equal(model.registry.size,model.parts.length)
  assert.equal(new Set(model.parts.flatMap(part=>part.frame.children)).size,model.parts.reduce((sum,part)=>sum+part.frame.children.length,0))
  const service=maintenance(model)
  for (const mate of model.coaxialInsertPairs) {
    const pin=record(mate.pin),axis=new Vector3().fromArray(mate.axisLocal).applyQuaternion(pin.frame.quaternion).multiplyScalar(mate.withdrawalSign)
    const withdrawn=new Vector3().fromArray(serviceOffset(pin,mate,.57))
    assert.ok(withdrawn.dot(axis)>mate.insertionDepth && withdrawn.cross(axis).length()<1e-6)
    assert.ok(new Vector3().fromArray(serviceOffset(pin,mate,0)).length()<1e-8)
  }
  assert.equal(service.change('blade-root-0',true).ok,false)
  for (const id of service.order) assert.equal(service.change(id,true).ok,true)
  assert.equal(service.removed.size,model.parts.length)
  assert.equal(service.change('root-bolt-0-0',false).ok,false)
  for (const id of [...service.order].reverse()) assert.equal(service.change(id,false).ok,true)
  assert.equal(service.removed.size,0)
  assert.throws(()=>removalOrder([{id:'left',blockedBy:['right']},{id:'right',blockedBy:['left']}]),/cycle/)
  assert.throws(()=>removalOrder([{id:'missing',blockedBy:['nothing']}]),/Unknown/)
  for (const system of systems) {
    model.pose({standalone:system.id,explode:.49})
    for (const part of model.parts) assert.equal(part.object.visible,part.subassemblyId===system.id)
  }
  pose({})
})

test('Cabin hinge axes, rail stops, dual ownership, cover isolation and deterministic restore',()=>{
  pose({})
  const matrices=()=>model.parts.flatMap(part=>part.frame.matrixWorld.toArray())
  const initial=matrices(),input={leftDoor:.1,rightDoor:.85,slidingDoor:.54}
  const samePose=(first,second)=>record(first).frame.matrixWorld.equals(record(second).frame.matrixWorld)
  for (const [name,side] of [['left',1],['right',-1]]) {
    const id=`pilot-door-${name}`,interior=[`door-liner-${name}`,`door-pull-${name}`]
    const pivot=new Vector3(side*cabin.hingeX,0,cabin.hingeZ)
    const witness=new Vector3(940*side,1090,1224)
    for (const fraction of [0,.001,.1,.5,1,.1]) {
      pose({...input,[`${name}Door`]:fraction})
      const frame=record(id).frame
      assert.ok(pivot.clone().applyMatrix4(frame.matrixWorld).distanceTo(pivot)<1e-9)
      assert.ok(measureOffAxisRotationRad(frame,new Quaternion(),new Vector3(0,1,0))<1e-6)
      const transformed=witness.clone().applyMatrix4(frame.matrixWorld)
      assert.ok(Math.abs(2*Math.atan2(frame.quaternion.y,frame.quaternion.w)+side*72*rad*fraction)<1e-12)
      if (fraction) assert.ok(side*transformed.x>side*witness.x)
      for (const trim of interior) {
        assert.equal(record(trim).followId,id)
        assert.equal(record(trim).subassemblyId,'cockpit_interior')
        assert.ok(samePose(trim,id))
      }
      assert.deepEqual(record(`sliding-door-${name}`).frame.position.toArray(),[0,0,-1090*input.slidingDoor])
      assert.ok(record(`sliding-door-${name}`).frame.quaternion.equals(new Quaternion()))
    }
    model.pose({input,explode:.13})
    assert.ok(interior.every(trim=>samePose(trim,id)))
    model.pose({input,standalone:'fuselage_cowlings',explode:.5})
    assert.ok(record(id).object.visible&&interior.every(trim=>!record(trim).object.visible))
    model.pose({input,standalone:'cockpit_interior',explode:.5})
    const taken=interior.map(trim=>record(trim).frame.matrixWorld.toArray())
    assert.ok(!record(id).object.visible&&interior.every(trim=>record(trim).object.visible))
    model.pose({standalone:'cockpit_interior',explode:.5})
    assert.deepEqual(interior.map(trim=>record(trim).frame.matrixWorld.toArray()),taken)
  }
  assert.equal(solveKinematics({leftDoor:3}).input.leftDoor,1)
  assert.equal(solveKinematics({slidingDoor:-2}).input.slidingDoor,0)
  assert.throws(()=>solveKinematics({rightDoor:NaN}),/rightDoor/)
  const jambs=model.parts.filter(part=>/^(pilot-door|door-post)-/.test(part.id))
  for (let index=0;index<=20;index++) {
    pose({leftDoor:index/1000,rightDoor:index/1000})
    assert.deepEqual(auditSpatial(jambs,{...options,assembled:false}).overlapPairs,[])
  }
  model.pose({stripShell:true})
  assert.deepEqual(matrices(),initial)
  for (const part of model.parts) assert.equal(part.object.visible,!part.removableCover)
  for (const id of ['shaft-cover-2','engine-cowl-left','mgb-hood-right']) assert.ok(!record(id).object.visible)
  for (const id of ['tail-shaft-3','engine-n1','mgb-crown','windscreen-left']) assert.ok(record(id).object.visible)
  const service=maintenance(model)
  assert.equal(service.change('shaft-cover-1',true).ok,false)
  for (const id of record('shaft-cover-1').blockedBy) assert.ok(service.change(id,true).ok)
  assert.ok(service.change('shaft-cover-1',true).ok)
  pose({})
  assert.deepEqual(matrices(),initial)
  assert.ok(model.parts.every(part=>part.object.visible))
})

test('Full revolution, actuator extremes, world-space ball closure, fixed stators, planet and shaft ratios',()=>{
  const main=[],sun=[],planet=[],tail=[],shaft=[],stators=model.parts.filter(part=>part.fixed)
  assert.equal(stators.length,5)
  let maxBall=0,maxLowerSpin=0,maxStator=0,maxLength=0
  for (let index=0;index<=360;index++) {
    const rotorAngle=index*rad
    pose({rotorAngle,rotorRpm:420,n1Pct:94,n2Pct:100,collective:.4+.6*Math.sin(rotorAngle),cyclicPitch:Math.cos(rotorAngle),cyclicRoll:Math.sin(rotorAngle),pedal:Math.cos(rotorAngle)})
    const state=model.kin
    assert.ok(state.swashplate.servos.every(servo=>servo.travel>=-26&&servo.travel<=49))
    maxLowerSpin=Math.max(maxLowerSpin,twist(record('swash-lower')))
    maxStator=Math.max(maxStator,...stators.map(part=>part.frame.quaternion.angleTo(new Quaternion())))
    const relative=record('swash-lower').frame.quaternion.clone().invert().multiply(record('swash-upper').frame.quaternion)
    assert.ok(relative.angleTo(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),rotorAngle))<1e-6)
    for (const [blade,link] of state.links.entries()) {
      maxLength=Math.max(maxLength,Math.abs(length(sub(link.upper,link.lower))-linkLength))
      maxBall=Math.max(maxBall,jointError(blade,0),jointError(blade,1))
    }
    for (const {from,to} of state.tailBlades) assert.ok(Math.abs(length(sub(to,from))-102)<1e-8)
    assert.ok(Math.abs((state.sunAngle-state.planetOrbit)*24+(state.ringAngle-state.planetOrbit)*96)<1e-8)
    main.push(rotorAngle);sun.push(state.sunAngle);planet.push(state.planetSpin);tail.push(state.tailAngle);shaft.push(state.tailDriveAngle)
  }
  assert.ok(maxBall<.05 && maxLength<.05 && maxStator<1e-6 && maxLowerSpin<1e-6)
  for (const [output,ratio] of [[sun,5],[planet,-5/3],[shaft,-15],[tail,6]]) assert.ok(measureContinuousRatioError(main,output,ratio)<1e-7)
  assert.ok(measureContinuousRatioError(main,sun,4.9)>.5)
  const first=solveKinematics({time:1,n1Pct:95,n2Pct:42}),second=solveKinematics({time:1,n1Pct:77,n2Pct:42})
  assert.equal(first.n2Angle,second.n2Angle);assert.notEqual(first.n1Angle,second.n1Angle)
  for (const collective of [-.2,1]) for (const cyclicPitch of [-1,1]) for (const cyclicRoll of [-1,1]) {
    for (let index=0;index<360;index++) {
      const state=solveKinematics({collective,cyclicPitch,cyclicRoll,rotorRpm:420,rotorAngle:index*rad})
      assert.ok(state.maxBallErrorMm<.05)
    }
  }
  const earlier=solveKinematics({collective:.1}),later=solveKinematics({collective:.92})
  assert.ok(later.bladePitches.every((pitch,index)=>pitch>earlier.bladePitches[index]))
  writeFileSync('dist/mechanics.json',JSON.stringify({maxBallErrorMm:maxBall,maxLinkLengthErrorMm:maxLength,maxStatorRad:maxStator,maxLowerSpinRad:maxLowerSpin,ratioSamples:main.length,extremePoses:2880})+'\n')
  pose({})
})

test('Physical fault injection and restoration: stator, synchronism, swing, socket, pin, deep bore, support, broken shaft, NaN',()=>{
  pose({})
  try {
    record('stator-1').frame.rotateZ(.2)
    assert.ok(record('stator-1').frame.quaternion.angleTo(new Quaternion())>.19)
    pose({});record('swash-lower').frame.rotateY(.22);assert.ok(twist(record('swash-lower'))>.2)
    pose({});record('swash-upper').frame.rotateY(.15);assert.ok(twist(record('swash-upper'))>.14)
    pose({});record('link-eye-0-1').frame.position.x+=4;assert.ok(jointError(0,1)>3.9)
    pose({});record('mast').frame.rotateX(.032)
    assert.ok(measureOffAxisRotationRad(record('mast').frame,new Quaternion(),new Vector3(0,1,0))>.031)
    pose({});record('flap-pin-1').object.position.x+=2
    assert.ok(validateCoaxialPairs(model,options).some(error=>error.includes('flap-pin-1')))
    assert.ok(trackWithdrawal(model,new Map(),null,options).some(error=>error.includes('lateral')))
    pose({});record('flap-pin-1').object.position.y+=400
    const solids=worldParts([record('hub-star'),record('flap-pin-1')],options)
    const {distance}=inspectPair(...solids)
    verifyFaultInjectionClearsBore({travelMm:400,insertionDepthMm:116,contactToleranceMm:.25,measuredGapMm:distance})
    assert.ok(auditSpatial(model.parts,options).disconnectedParts.includes('flap-pin-1'))
    pose({});model.root.position.y+=11
    assert.deepEqual(auditSpatial(model.parts,options).roots,[])
    model.root.position.y=0;pose({})
    record('mast').object.position.z=NaN
    assert.throws(()=>worldParts([record('mast')],options),/Invalid/)
    assert.throws(()=>solveKinematics({cyclicPitch:NaN}),/Invalid/)
    for (const id of ['tail-coupling-2','tail-shaft-3']) {
      const input={removed:[id],holdTail:-1.5}
      pose({...input,rotorAngle:.1})
      const first=record('tail-blade-0').frame.matrixWorld.clone()
      pose({...input,rotorAngle:4.8})
      assert.ok(first.equals(record('tail-blade-0').frame.matrixWorld))
      assert.match(model.kin.brokenChains[0],/Anti-Torque Loss/)
      assert.equal(model.kin.tailThrustN,0)
      pose({rotorAngle:4.8})
      assert.ok(!first.equals(record('tail-blade-0').frame.matrixWorld))
    }
  } finally {model.root.position.set(0,0,0);pose({})}
  assert.deepEqual(validateCoaxialPairs(model,options),[])
  assert.ok(jointError(0,1)<.05)
})

test('Offline package, six real PBR families, 36 byte-exact baked images and font cmap',()=>{
  const bytes=readFileSync('dist/index.html'), metadata=read('dist/build.json')
  assert.equal(bytes.length,metadata.offlineBytes)
  assert.ok(bytes.length<10_000_000)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),metadata.sha256)
  assert.equal(bytes.toString().match(/data:image\/png;base64/g).length,36)
  const fonts=checkFontCoverage({woff2Files:metadata.fonts,texts:[JSON.stringify(read('dist/bom.json')),'尾传断链，反扭矩失衡']})
  assert.ok(fonts.ok&&metadata.fontReport.ok)
  const rebuilt=JSON.parse(execFileSync('flock',['-w','1800','/tmp/autodl-gpu.lock',process.env.PBR_NODE,'scripts/rebuild-pbr.mjs'],{encoding:'utf8'}))
  assert.equal(Object.keys(rebuilt).length,36)
  writeFileSync('dist/pbr-verification.json',JSON.stringify(rebuilt,null,2)+'\n')
})

test('Full-resolution v4 audit: every pair, support graph, 100-step sweeps, coupled extreme poses, metric UV0',()=>{
  const report=runAudit()
  assert.equal(report.sweeps.length,10)
  assert.equal(report.totalPairs,report.parts*(report.parts-1)/2)
  console.table(report.sweeps)
})
