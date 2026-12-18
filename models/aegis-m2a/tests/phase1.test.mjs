import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { Box3, Vector3 } from 'three'
import { createModel, removalOrder, systems } from '../src/model.js'
import { datum, DEG, pitch, links, solveKinematics, solveTrack, TAU, actuator } from '../src/kin.js'
import { timeline } from '../src/layout.js'
import { families, channels } from '../src/finish.js'
import { checkFontCoverage } from '../templates/check-fonts-and-gif.mjs'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'
import { loadProfile, exportAuditScene } from '../templates/audit-adapter.mjs'
import { auditSpatial, worldParts, inspectPair, validateCoaxialPairs, trackWithdrawal } from '../templates/spatial-audit.mjs'
import { measureOffAxisRotationRad, measureContinuousRatioError, measurePrismaticTravel, verifyFaultInjectionClearsBore, verifyReversibleDAG } from '../templates/verify-mechanics.test.mjs'

const model=createModel(), scene=exportAuditScene(model), profile=loadProfile('ground-vehicle'), options={profile}
const part=id=>model.registry.get(id), position=id=>part(id).frame.getWorldPosition(new Vector3())
const matrix=id=>part(id).frame.matrixWorld.toArray()
const close=(left,right,tolerance=1e-6)=>assert.ok(Math.abs(left-right)<tolerance,`${left} != ${right}`)
const digest=buffer=>createHash('sha256').update(buffer).digest('hex')
const solid=id=>worldParts([part(id)],options)[0]

test('v4 真实装配 · BOM、接地、单支撑图、真孔与 UV0',()=>{
  scene.pose()
  assert.equal(systems.length,9)
  assert.ok(model.parts.length>=620&&new Set(model.parts.map(item=>item.partNumber)).size>=140)
  assert.equal(verifyReversibleDAG(model.parts).length,model.parts.length)
  assert.ok(model.parts.every(item=>item.massKg>0&&item.dimensions.every(value=>value>0)))
  assert.throws(()=>removalOrder([{instanceId:'first',blockedBy:['second']},{instanceId:'second',blockedBy:['first']}]))
  assert.throws(()=>removalOrder([{instanceId:'first',blockedBy:['unknown']}]))
  assert.throws(()=>removalOrder([model.parts[0],model.parts[0]]))
  const audit=auditSpatial(scene.parts,options)
  assert.deepEqual(audit.overlapPairs,[])
  assert.deepEqual(audit.disconnectedParts,[])
  assert.equal(Object.keys(audit.supports).length,model.parts.length)
  for(const side of ['L','R']) {
    const roots=audit.roots.filter(id=>id.startsWith('pad-'+side))
    assert.ok(roots.length>=20)
    for(const id of roots)close(solid(id).box.min.y,0,.002)
  }
  assert.deepEqual(validateCoaxialPairs(scene,options),[])
  assert.ok(model.coaxialInsertPairs.length>=118)
  const uv=auditSceneMetricUV0(model.root)
  assert.equal(uv.ok,true,JSON.stringify(uv.badSamples))
  const bounds=new Box3().setFromObject(model.root,true),size=bounds.getSize(new Vector3())
  const core=new Box3()
  for(const part of model.parts)if(part.system<7)core.expandByObject(part.object,true)
  const bare=core.getSize(new Vector3())
  close(bare.x,3700,50);close(bare.z,9900,180);close(bounds.min.y,0,.01)
  close(size.x,4160,1);close(size.z,10308.5,1);close(size.y,3774,1)
})

test('双侧刚性链 · 正反、半节、整圈、张紧行程、末首销距和转向符号',()=>{
  for(let index=-80;index<=80;index++) {
    const track=solveTrack(index*pitch/23)
    assert.ok(track.residual<1e-6&&Math.abs(track.tension)<2.1)
    assert.equal(track.shoes.length,links)
    for(const [station,shoe] of track.shoes.entries()) {
      const adjacent=track.shoes[(station+1)%links]
      close(shoe.last.y,adjacent.first.y);close(shoe.last.z,adjacent.first.z)
      close(Math.hypot(shoe.last.y-shoe.first.y,shoe.last.z-shoe.first.z),pitch)
      close(shoe.z+pitch/2*Math.cos(shoe.pitch),shoe.last.z)
      close(shoe.y-pitch/2*Math.sin(shoe.pitch),shoe.last.y)
    }
    for(const [angle,radius] of [[track.sprocket,datum.driveR],[track.idler,datum.idlerR],[track.roller,datum.returnR],[track.road,datum.roadR]])close(angle*radius,track.travel)
  }
  const pivot=solveKinematics({time:3,pivotSteer:1})
  close(pivot.sL,-pivot.sR);close(pivot.sL,12000)
  const straight=solveKinematics({time:3,driveSpeed:-10})
  close(straight.sL,straight.sR);close(straight.sR,-30000)
  const first=solveTrack(0),last=solveTrack(links*pitch)
  for(const [index,link] of first.shoes.entries())close(link.z,last.shoes[index].z)
  for(const direction of [-1,1]) {
    const from=solveTrack(direction*pitch-.0001), to=solveTrack(direction*pitch+.0001)
    for(const [index,link] of from.shoes.entries())close(link.y,to.shoes[index].y,.001)
  }
})

test('连续齿比、双圆、耳轴与 14 根摆臂转动纯度 · 偏轴和丢圈负例',()=>{
  scene.pose()
  const arms=model.parts.filter(item=>item.id.startsWith('arm-'))
  const inputAngles=[],outputAngles=[], rest=arms.map(item=>item.frame.quaternion.clone()),axis=new Vector3(1,0,0)
  const pivot=part('gun-trunnion-L').frame,baseline=pivot.quaternion.clone()
  assert.equal(arms.length,14)
  for(let index=0;index<=120;index++) {
    const turretYaw=(index/120-.5)*TAU, gunElev=(-9+index*29/120)*DEG
    const kin=solveKinematics({turretYaw,gunElev,suspensionWave:1,driveSpeed:10,time:index/4})
    inputAngles.push(kin.yaw);outputAngles.push(kin.pinion)
    close(kin.lift.residual,0);close(actuator(gunElev).residual,0)
    model.update({...kin,yaw:0})
    close(measureOffAxisRotationRad(pivot,baseline,axis),0)
    for(const [station,arm] of arms.entries())close(measureOffAxisRotationRad(arm.frame,rest[station],axis),0)
  }
  const signed=-datum.ringTeeth/datum.pinionTeeth
  close(measureContinuousRatioError(inputAngles,outputAngles,signed),0)
  const damaged=outputAngles.slice();damaged[49]+=TAU
  assert.ok(measureContinuousRatioError(inputAngles,damaged,signed)>6)
  try {
    pivot.rotateZ(.01)
    assert.ok(measureOffAxisRotationRad(pivot,baseline,axis)>.009)
  } finally {scene.pose()}
  assert.throws(()=>solveKinematics({turretYaw:NaN}))
  assert.throws(()=>solveTrack(Infinity),TypeError)
  close(solveKinematics({gunElev:80}).elevation,20*DEG)
})

test('后坐 / 复进 · 固定缸与旋转导向的真实世界轴',()=>{
  const settings={turretYaw:1.231,gunElev:17*DEG}
  scene.pose({input:settings})
  const barrel=position('gun-barrel'), head=matrix('gun-cylinder-L'),rod=position('gun-rod-L')
  const axis=new Vector3(0,0,-1).transformDirection(part('gun-barrel').frame.matrixWorld)
  scene.pose({input:{...settings,fireRecoil:.18}})
  for(const [id,rest] of [['gun-barrel',barrel],['gun-rod-L',rod]]) {
    const measured=measurePrismaticTravel(position(id),rest,axis)
    close(measured.travelMm,300);close(measured.lateralMm,0)
  }
  assert.deepEqual(matrix('gun-cylinder-L'),head)
  scene.pose({input:{...settings,fireRecoil:.87}})
  close(model.kin.breech,266);close(model.kin.recoil,0)
  scene.pose({input:{...settings,fireRecoil:1}})
  close(position('gun-barrel').distanceTo(barrel),0);close(model.kin.breech,0)
})

test('脱开小齿轮、断供、断销、误挂定子 · 恢复后无漂移',()=>{
  const hold=solveKinematics({turretYaw:.94,time:.3,driveSpeed:4}), command={time:4,driveSpeed:12,turretYaw:-2,hold}
  const cut=solveKinematics({...command,removed:['ring-pinion','pin-L01']})
  close(cut.yaw,hold.yaw);close(cut.sL,hold.sL);assert.notEqual(cut.sR,hold.sR)
  assert.equal(cut.faults.length,2)
  const disconnected=solveKinematics({...command,removed:['engine-feed']})
  close(hold.crank,disconnected.crank);close(disconnected.sR,hold.sR)
  scene.pose()
  const base=matrix('ring-base'), stator=part('ring-base')
  try {
    scene.pose({input:command})
    assert.deepEqual(matrix('ring-base'),base)
    stator.rotates=true
    scene.pose({input:command})
    assert.notDeepEqual(matrix('ring-base'),base)
  } finally {delete stator.rotates;scene.pose()}
  const baseline=scene.parts.map(item=>matrix(item.id))
  for(const system of systems) {
    scene.pose({input:timeline(.8),standalone:system.id,explode:1})
    assert.deepEqual(scene.parts.filter(item=>item.object.visible).map(item=>item.id),scene.parts.filter(item=>item.subassemblyId===system.id).map(item=>item.id))
  }
  scene.pose()
  assert.deepEqual(scene.parts.map(item=>matrix(item.id)),baseline)
  scene.pose({input:timeline(.8)})
  const later=scene.parts.map(item=>matrix(item.id))
  scene.pose({input:timeline(.1)});scene.pose({input:timeline(.8)})
  assert.deepEqual(scene.parts.map(item=>matrix(item.id)),later)
})

test('深孔拔出、插入中横移与回退、偏心和全图孤岛',()=>{
  scene.pose()
  const progress=new Map(), journal=part('engine-crank'), target=journal.object
  const mate=model.coaxialInsertPairs.find(pair=>pair.pin===journal.id)
  try {
    target.position.z=8
    assert.deepEqual(trackWithdrawal(scene,progress,null,options),[])
    assert.throws(()=>verifyFaultInjectionClearsBore({travelMm:8,insertionDepthMm:mate.insertionDepth,contactToleranceMm:1.5,measuredGapMm:0}))
    target.position.z=5
    assert.ok(trackWithdrawal(scene,progress,null,options).some(error=>error.includes('reversing')))
    target.position.x=3
    assert.ok(trackWithdrawal(scene,progress,null,options).some(error=>error.includes('lateral')))
    assert.ok(validateCoaxialPairs(scene,options).some(error=>error.includes('eccentric')))
    target.position.set(0,0,9500)
    const gap=inspectPair(solid(mate.host),solid(mate.pin)).distance
    verifyFaultInjectionClearsBore({travelMm:9500,insertionDepthMm:mate.insertionDepth,contactToleranceMm:1.5,measuredGapMm:gap})
    const negative=auditSpatial(scene.parts,options)
    assert.ok(negative.disconnectedParts.includes(journal.id))
  } finally {scene.pose()}
  assert.deepEqual(validateCoaxialPairs(scene,options),[])
})

test('PBR v2.1.0 · 在新目录逐字节重建 36 个通道',()=>{
  mkdirSync('.runtime/tmp',{recursive:true})
  const dir=mkdtempSync('.runtime/tmp/rebuild-')
  try {
    for(const family of families) {
      execFileSync('bash',['scripts/gpu-lock-ref.sh','bake',`pbr/${family}/source/bake.ts`,`${dir}/${family}`])
      for(const channel of channels) {
        const file=`${family}/master/${channel}.png`
        assert.equal(digest(readFileSync('pbr/'+file)),digest(readFileSync(dir+'/'+file)),file)
      }
    }
  } finally {rmSync(dir,{recursive:true})}
})

test('单页包 · 离线字节、SHA-256 与全部实际嵌入字体',()=>{
  const html=readFileSync('dist/index.html'),manifest=JSON.parse(readFileSync('dist/build.json'))
  assert.equal(html.length,manifest.offlineBytes)
  assert.equal(digest(html),manifest.sha256)
  assert.ok(html.length<10000000)
  const woff2Files=manifest.fonts.map(name=>`refs/${name}.woff2`)
  for(const file of woff2Files)assert.ok(html.includes(readFileSync(file).toString('base64')))
  for (const family of families)for(const name of channels)assert.ok(html.includes(readFileSync(`pbr/${family}/master/${name}.png`).toString('base64')))
  assert.equal(checkFontCoverage({woff2Files,texts:manifest.texts}).ok,true)
})
