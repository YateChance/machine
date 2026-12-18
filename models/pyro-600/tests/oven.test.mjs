import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Box3,Vector3} from 'three'
import {auditSpatial,worldParts,inspectPair,trackWithdrawal,validateCoaxialPairs} from '../templates/spatial-audit.mjs'
import {auditSceneMetricUV0} from '../templates/check-metric-uv.mjs'
import {measureOffAxisRotationRad,verifyReversibleDAG,verifyFaultInjectionClearsBore} from '../templates/verify-mechanics.test.mjs'
import {createModel,sortBOM,systems} from '../src/model.js'
import {solveKinematics,intersect,radians,linkage} from '../src/kin.js'
import {workshop} from '../src/workbench.js'

const model=createModel(),get=id=>model.registry.get(id),frame=id=>get(id).frame
const options={profile:'appliance-thermal',terminalGapMm:3}
const measured=(...ids)=>auditSpatial(ids.length?ids.map(get):model.parts,options)
const equal=(left,right,tolerance=1e-6)=>assert.ok(Math.abs(left-right)<tolerance,`${left} vs ${right}`)
const transforms=()=>model.parts.map(part=>[part.id,...part.frame.matrixWorld.toArray()])
const joint=(id,offset)=>frame(id).localToWorld(new Vector3(0,offset,0))
const recover=()=>{model.pose();model.root.updateMatrixWorld(true)}
test('BOM 唯一、八域、可逆依赖链与循环负例',()=>{
  const {parts}=model
  assert.ok(parts.length>=320&&new Set(parts.map(part=>part.partNumber)).size>=120)
  assert.equal(new Set(parts.map(part=>part.subassemblyId)).size,8)
  assert.equal(verifyReversibleDAG(parts).length,parts.length)
  const graph=parts.map(({instanceId,blockedBy})=>({instanceId,blockedBy:[...blockedBy]}))
  graph[0].blockedBy.push(graph[0].instanceId);assert.throws(()=>sortBOM(graph),/成环/)
  const operator=workshop(model),state={removed:[],blocked:[],standalone:null}
  assert.equal(operator.disassemble(state,'baffle').ok,false)
  assert.equal(state.blocked.length,4)
  for(const id of model.order)assert.ok(operator.disassemble(state,id).ok)
  assert.equal(state.removed.length,parts.length)
  assert.equal(operator.disassemble(state,'baffle-screw0',true).ok,false)
  for(const id of [...model.order].reverse())assert.ok(operator.disassemble(state,id,true).ok)
  assert.equal(state.removed.length,0)
})
test('实际三角网接地、真孔验证与 UV0',()=>{
  recover()
  const report=measured()
  assert.deepEqual(report.overlapPairs,[]);assert.deepEqual(report.islands,[])
  assert.deepEqual(validateCoaxialPairs(model,options),[])
  assert.equal(model.coaxialInsertPairs.length,11)
  assert.ok(auditSceneMetricUV0(model.root).ok)
  for(let index=0;index<4;index++)equal(new Box3().setFromObject(get(`foot${index}`).object,true).min.y,0,.01)
  equal(get('fascia').dimensionsMm[0],595);equal(get('base').dimensionsMm[0],558)
  equal(get('fascia').bounds.max.y-get('lower-trim').bounds.min.y,595)
})
test('360 步双圆闭合、两侧摇臂销心与弹簧眼距',()=>{
  const rest=linkage(0)
  const crankLength=Math.hypot(34,8)
  let maximum=0
  for(let step=0;step<=360;step++) {
    const hinge=linkage(radians(step*88/360))
    for(const sign of [-1,1]) {
      for(const prefix of ['crank','rocker','coupler','joint','cam']) {
        const part=get(prefix+sign);part.motion(part.frame,{hinge})
      }
      const pin=joint(`joint${sign}`,0),cam=joint(`cam${sign}`,0)
      maximum=Math.max(maximum,hinge.residualMm,pin.distanceTo(joint(`rocker${sign}`,62)),pin.distanceTo(joint(`coupler${sign}`,0)),
        cam.distanceTo(joint(`coupler${sign}`,82)),cam.distanceTo(joint(`crank${sign}`,crankLength)))
    }
  }
  assert.ok(maximum<1e-7);equal(rest.springLength,219.00653,.0001);equal(linkage(radians(88)).springLength,238.85148,.0001)
  assert.throws(()=>intersect([1,1],[400,1],62,82));recover()
})
test('注入摇臂 swing、偏轴风机、定子误转和未退销侧移，恢复基准',()=>{
  const rocker=frame('rocker1'),rest=rocker.quaternion.clone(),axis=new Vector3(1,0,0)
  model.pose({input:{doorOpen:.44,timeSec:.517}})
  assert.ok(measureOffAxisRotationRad(rocker,rest,axis)<1e-6)
  try {
    rocker.rotateZ(.03);assert.ok(measureOffAxisRotationRad(rocker,rest,axis)>.02)
  } finally {recover()}
  const shaft=get('fan-shaft').object
  try {
    shaft.position.x=1.8
    assert.ok(validateCoaxialPairs(model,options).length>=3)
    assert.ok(trackWithdrawal(model,new Map()).some(error=>error.includes('lateral')))
    assert.equal(measured('bearing','fan-shaft').overlapPairs.length,1)
  } finally {recover()}
  const housing=frame('stator'),identity=housing.quaternion.clone()
  try {
    model.pose({input:{timeSec:1.011}});assert.equal(housing.quaternion.angleTo(identity),0)
    housing.rotateZ(.09);assert.ok(housing.quaternion.angleTo(identity)>.08)
  } finally {housing.quaternion.copy(identity);recover()}
  assert.deepEqual(validateCoaxialPairs(model,options),[])
})
test('关门强抽玻璃碰撞、滑轨误序与门封/测温负例',()=>{
  recover()
  const gate=solveKinematics({doorOpen:69.99/88,rackSlide:1})
  assert.equal(gate.slideMm,0)
  assert.deepEqual(solveKinematics({doorOpen:70/88,rackSlide:1}).rails,[0,160,320])
  try {
    frame('grid').position.z=160
    assert.ok(measured('grid','door-inner').overlapPairs.length>0)
  } finally {recover()}
  model.pose({input:{doorOpen:1,rackSlide:1}})
  const travel=()=>[0,1,2].map(level=>frame(`rail1-${level}`).position.z)
  assert.deepEqual(travel(),[0,160,320])
  try {frame('rail1-1').position.z=320;assert.notDeepEqual(travel(),[0,160,320])} finally {recover()}
  const glassGap=()=>inspectPair(...worldParts([get('door-inner'),get('seal')],options)).distance
  assert.ok(glassGap()<.7)
  try {get('seal').object.position.z-=4;assert.ok(glassGap()>3)} finally {recover()}
  for(const faults of [{detachedFeed:true},{blockedAir:true},{probe:true},{sealGap:true},{insulation:true},{fan:true}]) {
    const fault=solveKinematics({targetTempC:480,mode:'pyrolytic',timeSec:100,faults})
    assert.equal(fault.powerW,0);assert.ok(fault.alarms.length)
  }
})
test('锁止阈值、断链保相与有量纲升温',()=>{
  assert.equal(solveKinematics({targetTempC:300}).locked,false)
  const hot=solveKinematics({targetTempC:480,mode:'pyrolytic',timeSec:1800})
  assert.ok(hot.locked);assert.ok(hot.cavityTempC>410&&hot.cavityTempC<485)
  assert.ok(hot.outerGlassTempC<hot.glassTempsC[1]&&hot.glassTempsC[1]<hot.cavityTempC)
  assert.ok(hot.glow.every(intensity=>intensity<1))
  const early=solveKinematics({targetTempC:480,doorOpen:.12,mode:'pyrolytic'})
  assert.equal(early.locked,false);assert.equal(early.powerW,0)
  const removed=['fan-shaft'],holdFan=hot.fanAngle
  for (const timeSec of [12,50,150]) {
    const disabled=solveKinematics({removed,holdFan,timeSec})
    assert.equal(disabled.fanRpm,0);equal(disabled.fanAngle,holdFan);assert.equal(disabled.powerW,0)
  }
  for(const key of ['doorOpen','targetTempC','rackSlide','knobTemp','timeSec'])assert.throws(()=>solveKinematics({[key]:NaN}))
})
test('深孔脱离：实量孔壁距离、整机孤岛及 NaN 变换',()=>{
  recover();const shaft=get('fan-shaft').object
  try {
    shaft.position.z=-510
    const measuredGapMm=inspectPair(...worldParts([get('bearing-rear'),get('fan-shaft')],options)).distance
    assert.ok(verifyFaultInjectionClearsBore({travelMm:510,insertionDepthMm:114,contactToleranceMm:.7,measuredGapMm}))
    assert.ok(measured().disconnectedParts.includes('fan-shaft'))
    shaft.position.z=NaN;assert.throws(()=>worldParts([get('fan-shaft')],options),/Invalid world matrix/)
  } finally {recover()}
  assert.deepEqual(measured().disconnectedParts,[])
})
test('非顺序寻址、每个独立域可见集与归零矩阵',()=>{
  model.pose({input:{doorOpen:.8,timeSec:512.3}});const original=transforms()
  for(const system of systems) {
    model.pose({standalone:system.id,explode:.82})
    assert.ok(model.parts.every(part=>part.object.visible===(part.subassemblyId===system.id)))
    model.pose({input:{doorOpen:.1,timeSec:41}})
    model.pose({input:{doorOpen:.8,timeSec:512.3}});assert.deepEqual(transforms(),original)
  }
  recover()
})
test('离线单文件、字体与 36 张母图哈希',()=>{
  const file=readFileSync('dist/index.html'),report=JSON.parse(readFileSync('captures/audit/bundle.json'))
  assert.equal(file.byteLength,report.offlineBytes);assert.ok(report.fontCoverage.ok&&file.byteLength<10000000)
  assert.equal(createHash('sha256').update(file).digest('hex'),report.sha256)
  let count=0
  for(const recipe of JSON.parse(readFileSync('pbr/manifest.json')))for(const [channel,hash] of Object.entries(recipe.hash)) {
    const master=readFileSync(`pbr/${recipe.id}/${channel}.png`)
    assert.equal(createHash('sha256').update(master).digest('hex'),hash)
    assert.ok(file.includes(master.toString('base64')));count++
  }
  assert.equal(count,36)
})
