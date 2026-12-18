import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { createModel } from '../src/model.js'
import { DEG, solveKinematics } from '../src/kin.js'
import { timeline } from '../src/layout.js'
import { loadProfile } from '../templates/audit-adapter.mjs'
import { auditSpatial, validateCoaxialPairs } from '../templates/spatial-audit.mjs'

const model=createModel(), profile=loadProfile('ground-vehicle')
const shell='armor_turret_shell', crew='optics_crew_hatches'
const part=id=>model.registry.get(id), world=id=>part(id).frame.matrixWorld.clone()
const relative=(base,child)=>world(base).invert().multiply(world(child))
const close=(left,right,epsilon=1e-6)=>assert.ok(Math.abs(left-right)<epsilon,`${left} != ${right}`)
const same=(left,right)=>left.elements.forEach((value,index)=>close(value,right.elements[index]))
const origin=id=>new Vector3().setFromMatrixPosition(world(id))
const orientation=id=>new Quaternion().setFromRotationMatrix(world(id))

test('九域 · 三个真实舱口、分层楔甲、十六筒与唯一 BOM',()=>{
  const count=prefix=>model.parts.filter(item=>item.id.startsWith(prefix)).length
  assert.equal(model.registry.size,model.parts.length)
  assert.equal(model.systems.length,9)
  assert.equal(model.parts.filter(item=>item.system<7).length,703)
  assert.ok(model.parts.filter(item=>item.subassemblyId===shell).length>=110)
  assert.ok(model.parts.filter(item=>item.subassemblyId===crew).length>=65)
  assert.equal(count('smoke-tube-'),16)
  assert.equal(count('skirt-armor-'),14)
  for(const prefix of ['wedge-face-','wedge-nera-','wedge-back-'])assert.equal(count(prefix),8)
  assert.equal(count('radio-whip-'),2)
  for(const code of ['L','R']) {
    const laminate=part('wedge-nera-'+code+'01')
    assert.equal(new Set(laminate.frame.children.map(mesh=>mesh.material.name)).size,3)
    assert.deepEqual(laminate.blockedBy,['wedge-face-'+code+'01'])
    assert.ok(model.order.indexOf(laminate.id)<model.order.indexOf('wedge-back-'+code+'01'))
  }
})

test('舱盖铰链轴、双重归属和随动局部基准 · 注入错挂与复原',()=>{
  model.pose()
  const rest=model.parts.map(item=>world(item.id))
  for(const code of ['L','R']) {
    const lid='hatch-'+code, liner='hatch-liner-'+code, pin='hatch-pin-'+code
    model.pose()
    const relativeRest=relative(lid,liner)
    assert.equal(part(liner).subassemblyId,crew)
    assert.equal(part(liner).followId,lid)
    assert.equal(part(lid).subassemblyId,shell)
    for(const opening of [0,.12,.5,1])for(const yaw of [-180,-90,90,180]) {
      const input={hatchOpen:opening,turretYaw:yaw*DEG}
      model.pose({input})
      const anchor=world(lid)
      same(relative(lid,liner),relativeRest)
      same(relative(pin,lid),new Matrix4().makeRotationX(-opening*103*DEG))
      close(origin(lid).distanceTo(origin(pin)),0)
      model.pose({input,explode:.09})
      same(relative(lid,liner),relativeRest)
      model.pose({input,standalone:shell,explode:.9})
      assert.equal(part(liner).object.visible,false)
      model.pose({input,standalone:crew,explode:1})
      assert.equal(part(lid).object.visible,false)
      same(world(lid),anchor)
      assert.equal(model.parts.filter(item=>item.id===liner&&item.object.visible).length,1)
      close(relative(lid,liner).elements[13]-relativeRest.elements[13],-176)
    }
    model.pose({input:{hatchOpen:.12,turretYaw:Math.PI/2}})
    try {
      part(liner).frame.rotateY(.05)
      model.root.updateMatrixWorld(true)
      assert.throws(()=>same(relative(lid,liner),relativeRest))
    } finally {model.pose()}
  }
  model.parts.forEach((item,index)=>same(world(item.id),rest[index]))
})

test('防盾、独立周视和镜窗轴、滑盖和侧裙 · 反向及止挡',()=>{
  model.pose()
  const mount=relative('gun-trunnion-L','mantlet-L'), driver=origin('hatch-driver')
  const window=relative('citv-head','citv-window'),base=origin('citv-head')
  for(const fraction of [0,.12,.5,.97,1,.33,0]) {
    const input={turretYaw:0,gunElev:(-9+29*fraction)*DEG,citvYaw:(2*fraction-1)*Math.PI,
      citvPitch:(55*fraction-20)*DEG,hatchOpen:fraction,skirtOpen:fraction,sightDoor:fraction,fireRecoil:.18}
    model.pose({input})
    const expected=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),input.citvYaw)
    close(orientation('citv-rotor').angleTo(expected),0)
    expected.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-input.citvPitch))
    close(orientation('citv-head').angleTo(expected),0)
    same(relative('citv-head','citv-window'),window)
    close(origin('citv-head').distanceTo(base),0)
    same(relative('gun-trunnion-L','mantlet-L'),mount)
    close(origin('hatch-driver').distanceTo(driver),747*fraction)
    for(const code of ['L','R']) {
      const sign=code==='L'?1:-1
      same(world('skirt-armor-'+code+'4').setPosition(0,0,0),new Matrix4().makeRotationZ(sign*fraction*76*DEG))
      same(world('emes-door-'+code).setPosition(0,0,0),new Matrix4().makeRotationY(sign*fraction*108*DEG))
    }
  }
  const clamped=solveKinematics({citvPitch:3,hatchOpen:2,skirtOpen:-1})
  close(clamped.sightPitch,-35*DEG);close(clamped.hatchAngle,-103*DEG);close(clamped.skirtAngle,0)
})

test('剥壳只改变可见性 · 全图核验初开、满仰、转台和后坐极值',()=>{
  const input={turretYaw:-Math.PI/2,gunElev:20*DEG,hatchOpen:.12,skirtOpen:1,grilleOpen:1,fireRecoil:.18,sightDoor:1,citvPitch:35*DEG}
  model.pose({input})
  const prior=model.parts.map(item=>world(item.id))
  model.pose({input,stripShell:true})
  assert.equal(part('skirt-armor-L4').object.visible,false)
  assert.equal(part('gun-cylinder-L').object.visible,true)
  model.parts.forEach((item,index)=>same(world(item.id),prior[index]))
  assert.deepEqual(validateCoaxialPairs(model,{profile}),[])
  assert.deepEqual(auditSpatial(model.parts,{profile,assembled:false}).overlapPairs,[])
  model.pose({input:timeline(0)})
  const first=model.parts.map(item=>world(item.id))
  model.pose({input:timeline(.8)});model.pose({input:timeline(1)})
  model.parts.forEach((item,index)=>same(world(item.id),first[index]))
})
