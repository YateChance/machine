import * as THREE from 'three'
import { align,group,machined,mount,step } from './assembly.js'
import { aeroSection,beam,box,cylinder,extrude,loop,ring,skin,sweep,tau,turn,vec } from './geometry.js'

const joint=(radius=15.45)=>new THREE.SphereGeometry(radius,24,14)
const bootProfile=loop(6,index=>[[index*7,19],[index*7+2.4,24.5],[index*7+4,24.5],[index*7+6.7,19]]).flat()
function addArm(model,state,support,level,add) {
  const {id,inner,pivot,spread,anchor}=state
  const prefix=level===1?'upper':'lower',height=level*110,reach=pivot-inner
  const clear=[[.57,.87,76,0,0],[.87,1,0,level*18,0]]
  const arm=add(`${prefix}-fork`,`${level===1?'Upper':'Lower'} aero wishbone`,clear,[inner,height,0])
  const profile=aeroSection(64)
  for (const sign of [-1,1]) {
    const label=`${prefix}-${sign>0?'aft':'fore'}`,depth=spread*sign
    const lug=add(`${label}-clevis`,'Double shear mounting fork',step(28,0,0,.76,1),[anchor,height,depth])
    for (const offset of [-13.5,13.5]) mount(lug,machined('lug'),'titanium',[26.5,offset,0])
    mount(lug,box(10,30,44,2),'titanium',[5,0,0])
    for (const side of [-1,1]) mount(lug,cylinder(5.8,4,'x',6),'steel',[11,0,side*15])
    const stud=add(`${label}-pin`,'Shouldered pivot pin',[[.06,.35,0,level*86,0],[.7,.95,24,0,0]],[inner,height,depth])
    const shaft=mount(stud,cylinder(6,40,'y',24),'steel')
    shaft.userData.turning={axis:'y',outer:6}
    mount(stud,ring(10.6,5.2,6,'y',6,.7),'steel',[0,level*22,0])
    mount(stud,ring(11,6.2,1.5,'y',28,.35),'gold',[0,level*19.05,0])
    mount(stud,cylinder(5.3,3,'y',6),'graphite',[0,level*21,0])
    model.coaxialInsertPairs.push({host:`${id}-${label}-clevis`,pin:`${id}-${label}-pin`,boreRadius:6.35,pinRadius:6,insertionDepth:39,axisLocal:[0,1,0],withdrawalSign:level})
    const bearing=add(`${label}-bearing`,'Spherical rod end insert',[...clear,[.85,.99,0,level*55,0]],[inner,height,depth])
    mount(bearing,ring(11.9,6.35,16.8,'y',32,.65),'bronze')
    mount(arm,ring(17,12.3,15.8,'y',32,1.2),'steel',[0,0,depth])
    const branch=skin([[45,.35],[55,.57],[75,.89],[110,1],[reach-93,.86],[reach-41,.6],[reach-9,.26]].map(([distance,factor])=>profile.map(([along,up])=>[distance,up*factor,depth*(1-distance/reach)+along*factor])))
    mount(arm,branch,'carbon')
    const onAxis=distance=>[distance,0,depth*(1-distance/reach)]
    mount(arm,beam(onAxis(14),onAxis(39),8.4),'titanium')
    mount(arm,beam(onAxis(31),onAxis(42),9.3,8),'gold')
    mount(arm,beam(onAxis(42),onAxis(55),8.7),'steel')
    mount(arm,beam(onAxis(45),onAxis(47),9.4),'red')
    const threadEnd=vec(onAxis(1)).sub(vec(onAxis(0))).multiplyScalar(.62).toArray()
    const thread=beam([0,0,0],threadEnd,8.65,18)
    for (const distance of [21,22.5,24,25.5,27,28.5,30]) mount(arm,thread,'steel',onAxis(distance))
  }
  mount(arm,skin([[reach-80,49,6],[reach-57,41,9],[reach-20,19,11],[reach-1,11,9]].map(([distance,width,thickness])=>loop(20,(index,angle)=>[distance,Math.sin(angle)*thickness,Math.cos(angle)*width]))),'carbon')
  mount(arm,joint(), 'titanium',[reach,0,0])
  mount(arm,ring(13,7,12,'y',28,1),'steel',[reach,10,0])
  mount(arm,cylinder(8,5,'y',6),'gold',[reach,17,0])
  model.bindings.push(kin=>{arm.rotation.z=kin.corners.find(item=>item.id===id).armAngle})
}

function addDamper(model,state,add) {
  const {id,dir,rocker,shockBase,springSpan,head,foot}=state
  const outward=step(0,dir*202,0,.47,.88), plane=dir>0?0:37
  const pivot=add('rocker-mount','Rocker clevis',step(0,dir*58,0,.7,1),rocker)
  for (const sign of [-1,1]) {
    mount(pivot,box(76,29,7,3),'titanium',[-20,0,sign*15])
    mount(pivot,cylinder(10,6,'z',6),'steel',[0,0,sign*21])
  }
  mount(pivot,box(10,42,46,3),'titanium',[-53,-dir*13,0])
  const bell=add('rocker','Triangulated bellcrank',step(24,dir*144,0,.55,.96),rocker)
  mount(bell,machined(dir>0?'frontRocker':'rearRocker'),'bronze')
  mount(bell,ring(10,6.35,22,'z',32,1),'steel')
  mount(bell,cylinder(6,22,'z',32),'black')
  mount(bell,cylinder(5,19,'z',28),'titanium',[52,dir*22,0])
  for (const sign of [-1,1]) {
    mount(pivot,ring(10.5,5.7,1.5,'z',32,.35),'gold',[0,0,sign*19.25])
    mount(pivot,ring(7.7,3.8,2.6,'z',6,.4),'steel',[0,0,sign*24])
    mount(pivot,cylinder(3.9,1.2,'z',6),'black',[0,0,sign*24])
  }
  const rod=add('push',dir>0?'Front pushrod':'Rear pullrod',step(108,dir*58,0,.55,1))
  const length=vec(head).distanceTo(vec(foot))
  for (const sign of [-1,1]) {
    mount(rod,extrude([[-9,-1],[-7,-6],[-2,-9],[5,-9],[21,-6],[25,-4],[25,4],[21,6],[5,9],[-2,9],[-7,6]],4,.7),'titanium',[0,0,sign*12])
    mount(rod,ring(8.6,5.3,2,'z',30,.45),'bronze',[0,0,sign*14.9])
    mount(rod,ring(7.8,3.9,5,'z',6,.65),'steel',[0,0,sign*18.25])
    mount(rod,cylinder(4,3,'z',6),'black',[0,0,sign*17.2])
  }
  mount(rod,cylinder(6.8,25,'z',24),'steel',[21,0,0])
  mount(rod,cylinder(10,length-88,'x',28),'weave',[length/2,0,0])
  for (const sign of [-1,1]) {
    const along=value=>sign===1?length-value:value
    mount(rod,cylinder(7,34,'x',20),'titanium',[along(37),0,0])
    mount(rod,cylinder(10.6,10,'x',6),'gold',[along(36),0,0])
    mount(rod,cylinder(10.8,14,'x',20),'graphite',[along(49),0,0])
    mount(rod,cylinder(11,3,'x',20),'red',[along(56),0,0])
    mount(rod,cylinder(7.2,11,'x',24),'steel',[along(sign===1?26:22),0,0])
  }
  const base=add('damper-mount','Damper anchor',step(0,dir*76,0,.53,.94),shockBase)
  mount(base,box(33,10,42,3),'titanium',[-6,-dir*15,0])
  mount(base,box(40,18,43,3),'steel',[-4,-dir*27.5,0])
  if (dir<0) mount(base,box(40,28,43,2),'titanium',[-4,49.5,0])
  const shock=add('damper','Remote-reservoir coilover',outward,shockBase)
  mount(shock,ring(12,6.3,112,'x',28,.5),'graphite',[67,0,0])
  mount(shock,cylinder(9.5,16,'x',24),'steel',[5,0,0])
  mount(shock,cylinder(15,22,'x',32),'bronze',[24,0,0])
  if (dir>0) mount(shock,ring(24,12,5,'x',36,.65),'titanium',[31,0,0])
  else {
    mount(shock,ring(24,6.35,5,'x',36,.65),'titanium',[128,0,0])
    mount(shock,ring(14,6.35,2.5,'x',32,.4),'gold',[124.25,0,0])
  }
  mount(shock,cylinder(14,79,'x',24),'graphite',[73,0,41])
  for (let index=0;index<9;index++) mount(shock,ring(13.4,12,1.7,'x',32,.35),'bronze',[54+index*5,0,0])
  for (const offset of [40,102]) {
    mount(shock,cylinder(15,7,'x',28),'gold',[offset,0,41])
    mount(shock,box(7,12,34,2),'titanium',[offset,0,25])
  }
  mount(shock,cylinder(9,13,'x',12),'lockRed',[119,0,41])
  mount(shock,ring(10,6,5,'x',32,.8),'steel',[113,0,41])
  mount(shock,cylinder(4.5,2,'x',6),'black',[126,0,41])
  loop(12,(index,angle)=>mount(shock,box(8,1.5,2.3,.4),'bronze',[119,9*Math.cos(angle),41+9*Math.sin(angle)],[angle,0,0]))
  const shaft=group(shock,'Damper piston')
  mount(shaft,cylinder(6,112,'x',24),'steel',[-65,0,0])
  mount(shaft,cylinder(11,14,'x',28),'gold',[-21,0,0])
  if (dir>0) mount(shaft,ring(22,6,5,'x',36,.6),'titanium',[-29.5,0,0])
  else {
    mount(shaft,ring(24,13.9,5,'x',36,.6),'titanium',[-137,0,0])
    mount(shaft,ring(23,11,5,'x',36,.6),'titanium',[-21,0,0])
    for (const sign of [-1,1]) mount(shaft,sweep([[-137,sign*17,-13],[-137,sign*21,-17],[-134,sign*22,-18],[-24,sign*22,-18],[-21,sign*21,-17],[-21,sign*16,-13]],2.25,12),'steel')
  }
  mount(shaft,cylinder(6,13,'x',24),'steel',[-4,0,0])
  for (const sign of [-1,1]) {
    mount(shaft,machined('damperFork'),'titanium',[0,0,sign*12.25],[dir>0?0:Math.PI,0,0])
    mount(shaft,ring(6,3.6,2,'z',24,.3),'bronze',[0,-dir*14,sign*15.4])
    mount(shaft,ring(5.8,4.16,4,'z',6,.5),'steel',[0,-dir*14,sign*18.4])
  }
  mount(shaft,cylinder(6.5,25,'z',24),'steel',[0,0,0])
  const pin=add('shock-pin','Bellcrank eye pin',[[.17,.41,0,0,63],[.55,.96,24,dir*144,0]],state.shockEye)
  const journal=mount(pin,cylinder(3.35,40,'z',24),'steel')
  journal.userData.turning={axis:'z',outer:3.35}
  mount(pin,cylinder(4.9,3.2,'z',6),'graphite',[0,0,22.05])
  model.coaxialInsertPairs.push({host:`${id}-rocker`,pin:`${id}-shock-pin`,boreRadius:3.65,pinRadius:3.35,insertionDepth:29.5,axisLocal:[0,0,1],withdrawalSign:1})
  for (const suffix of ['damper','rocker']) model.registry.get(`${id}-${suffix}`).blockedBy.push(`${id}-shock-pin`)
  const coil=mount(shock,sweep(loop(326,index=>{
    const ratio=index/325,angle=ratio*tau*(dir>0?9.5:7)
    return [ratio*springSpan,20*Math.cos(angle),20*Math.sin(angle)]
  }),3.5,14),'spring',[state.springStart,0,0])
  for (const fixed of [pivot,bell,base]) fixed.position.z=plane
  model.bindings.push(kin=>{
    const pose=kin.corners.find(item=>item.id===id)
    align(rod,pose.head,pose.foot);align(shock,pose.shockBase,pose.shockEnd)
    rod.position.z=plane;shock.position.z=plane
    pin.position.set(pose.shockEye[0],pose.shockEye[1],plane)
    shaft.position.x=pose.shockLength;coil.position.x=pose.springStart;coil.scale.x=pose.springSpan/springSpan
    bell.rotation.z=pose.rockerAngle
  })
}

function addTie(model,state,add,knuckle) {
  const {id,side}=state
  const lever=model.part(knuckle,'suspension_front',`${id}-steering-arm`,'Upright steering ear',step(114,0,0,.53,1))
  mount(lever,beam([-35,0,-112*side],[5,0,-50*side],12),'titanium')
  mount(lever,box(13,22,28,3), 'steel',[7,0,-54*side])
  mount(lever,joint(12.5),'steel',[-35,0,-112*side])
  mount(lever,cylinder(9,27,'y',6),'gold',[-35,0,-112*side])
  const link=add('tie-rod','Track rod',step(74,0,-side*58,.53,1))
  mount(link,cylinder(8,276,'x',24),'carbon',[166,0,0])
  for (const offset of [20,313]) {
    mount(link,cylinder(6.5,19,'x',20),'steel',[offset,0,0])
    mount(link,cylinder(9,8,'x',6),'gold',[offset,0,0])
  }
  model.bindings.push(kin=>{const pose=kin.corners.find(item=>item.id===id);align(link,pose.tieStart,pose.tieEnd)})
}
function addDrive(model,state,add) {
  const {id,anchor,pivot}=state
  const cv=add('halfshaft','CV drive shaft',step(75,0,0,.59,1),[anchor,0,0])
  const length=pivot-anchor+13
  mount(cv,cylinder(15,length-10,'x',28),'steel',[length/2,0,0])
  for (const sign of [-1,1]) {
    const end=group(cv,'CV bellows',[sign===1?0:length,0,0],[0,sign===1?0:Math.PI,0])
    mount(end,cylinder(31,22,'x',32),'titanium',[12.25,0,0])
    mount(end,turn([[18,14],[18,30],...bootProfile.map(([along,radius])=>[along+23,radius+7-along*.24]),[68,17],[68,14]],'x',32),'rubber')
    mount(end,ring(32,30,5,'x',36,.8),'gold',[16,0,0])
  }
  const link=add('drop-link','Anti-roll drop link',step(46,0,82,.57,.96),[anchor,0,100])
  mount(link,beam([41,59,0],[110,-86,77],7),'titanium')
  mount(link,beam([0,59,0],[41,59,0],10),'graphite')
  for (const point of [[41,59,0],[110,-86,77]]) mount(link,joint(11),'gold',point)
  model.bindings.push(kin=>{
    const pose=kin.corners.find(item=>item.id===id)
    cv.quaternion.setFromAxisAngle(vec([0,0,1]),Math.atan2(pose.jump,pose.hub-anchor+13)).multiply(new THREE.Quaternion().setFromAxisAngle(vec([1,0,0]),pose.spin))
  })
}
export function suspension(model,state,support,knuckle) {
  const system=state.front?'suspension_front':'suspension_rear'
  const add=(suffix,name,path,position)=>model.part(support,system,`${state.id}-${suffix}`,name,path,position)
  for (const level of [-1,1]) addArm(model,state,support,level,add)
  addDamper(model,state,add)
  if (state.front) addTie(model,state,add,knuckle)
  else addDrive(model,state,add)
}
