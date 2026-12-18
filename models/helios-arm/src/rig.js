import {Group, Vector3} from 'three'

export const rad = Math.PI / 180, tau = Math.PI * 2
export const dims = {base:-263, shoulder:144, core:242, height:98, tool:193, bridge:42, upper:200, lower:232, gap:54, radius:44}
export const modules = {
  slew_turret:'回转云台', forearm_boom:'双级平行四边形臂', bevel_wrist:'差动锥齿轮腕',
  finger_upper_A:'上指 A', finger_upper_B:'上指 B', finger_oppose_A:'对置指 A', finger_oppose_B:'对置指 B',
  gyro_core:'卡口陀螺芯体', metrology_table:'检定平台与定位座'
}
export const fingers = Object.keys(modules).slice(3,7)
export const axes = {x:new Vector3(1,0,0),y:new Vector3(0,1,0),z:new Vector3(0,0,1)}
export const limits = {J1:[-30,30],J2:[27,70],J3:[-22,44],J4:[-360,360],splay:[-10,12],grip:[0,1]}
export const clamp = (value,min=0,max=1) => Math.min(max,Math.max(min,value))
export function smooth(value, start=0,end=1) {
  const ratio = clamp((value-start)/(end-start))
  return ratio * ratio * (3-2*ratio)
}
export function circle(first, lenA, second, lenB, sign) {
  const horizontal=second[0]-first[0],vertical=second[1]-first[1],distance=Math.hypot(horizontal,vertical)
  if(distance < 1e-8 || distance > lenA+lenB+1e-8 || distance < Math.abs(lenA-lenB)-1e-8) throw Error('Unreachable linkage')
  const run=(lenA**2-lenB**2+distance**2)/(2*distance), rise=sign*Math.sqrt(Math.max(0,lenA**2-run**2))
  return [first[0]+(run*horizontal-rise*vertical)/distance,first[1]+(run*vertical+rise*horizontal)/distance]
}
export function frame(parent,position=[0,0,0],rotation=[0,0,0]) {
  const group=new Group()
  group.position.fromArray(position)
  group.rotation.set(...rotation)
  parent?.add(group)
  return group
}
export function trajectory(time) {
  const reach=1-smooth(time,.012,.15)+smooth(time,.922,.999)
  const approach=1-smooth(time,.005,.084)+smooth(time,.961,1)
  const grip=smooth(time,.16,.25)-smooth(time,.862,.922)
  const twist=smooth(time,.28,.406)-smooth(time,.766,.851)
  const released=smooth(time,.406,.421)-smooth(time,.754,.766)
  const stroke=1.25*released+40.75*(smooth(time,.421,.52)-smooth(time,.672,.754))
  const raised=smooth(time,.523,.563)-smooth(time,.639,.671)
  const inspect=smooth(time,.562,.598)-smooth(time,.61,.64)
  const angle=32*inspect*rad
  const {base,shoulder,tool,bridge,upper,lower,core,height}=dims
  const target=[core-base-bridge+stroke-31*reach-tool*Math.cos(angle),height-shoulder+13*approach+152*raised-tool*Math.sin(angle)]
  const elbow=circle([0,0],upper,target,lower,1)
  return {J1:approach*-1.4,J2:Math.atan2(elbow[1],elbow[0])/rad,J3:angle/rad,J4:60*twist,
    fore:Math.atan2(target[1]-elbow[1],target[0]-elbow[0])/rad,grip,splay:reach*6,
    twist:60*twist,stroke,lift:152*raised,tilt:32*inspect,phase:time<.16?1:time<.28?2:time<.41?3:time<.61?4:5}
}

export function createRig() {
  const root=frame(), joints=[], sockets=[], stages=[], digits=[], drives={}
  function joint(name,parent,position,axis,range=[-Infinity,Infinity],type='Revolute') {
    const node=frame(parent,position)
    node.name=name
    const item={node,axis:axes[axis],origin:node.position.clone(),rest:node.quaternion.clone(),range,type,value:0}
    joints.push(item)
    node.setScalar=value=>{
      item.value=value
      if(type==='Prismatic') node.position.copy(item.origin).addScaledVector(item.axis,value)
      else node.quaternion.setFromAxisAngle(item.axis,value)
    }
    return node
  }
  function pin(parent,seat,child,stud,axis='z') {
    sockets.push({parent,seat:new Vector3(...seat),child,stud:new Vector3(...stud),axis:axes[axis]})
  }
  const base=frame(root,[dims.base,0,0])
  const turret=joint('J1',base,[0,0,0],'y',limits.J1.map(value=>value*rad))
  const pinion=joint('pinion',base,[-75,65,0],'y',[-Math.PI,Math.PI],'Gear')
  let anchor=frame(turret,[0,dims.shoulder,0])
  for (const [index,length] of [dims.upper,dims.lower].entries()) {
    const id=index?'fore':'main', start=anchor
    const top=joint(id+'_upper',start,[0,27,0],'z',index?[-1.35,-.3]:limits.J2.map(value=>value*rad))
    const bottom=joint(id+'_lower',start,[0,-27,0],'z')
    const head=joint(id+'_bridge',top,[length,0,0],'z')
    const end=frame(head,[0,-27,0])
    pin(end,[0,-27,0],bottom,[length,0,0])
    const tail=joint(id+'_trunnion',start,[0,-13,22],'z')
    const shaft=joint(id+'_lead',tail,[0,0,0],'x',[-100,100],'Screw')
    const travel=joint(id+'_nut',tail,[0,0,0],'x',[100,205],'Prismatic')
    const pivot=joint(id+'_crank',top,[length*.73,-23,22],'z')
    pin(travel,[0,0,0],pivot,[0,0,0])
    stages.push({index,id,start,top,bottom,head,end,length,tail,shaft,travel,pivot})
    anchor=frame(end,[dims.bridge,0,0])
  }
  const wrist=stages[1].end
  const pitch=joint('J3',wrist,[0,0,0],'z',limits.J3.map(value=>value*rad))
  const roll=joint('J4',pitch,[0,0,0],'x',limits.J4.map(value=>value*rad))
  const gears=['x','x','y','y'].map((axis,index)=>joint('bevel_'+index,pitch,[45,0,0],axis,[-tau,tau],'Gear'))
  const stator=frame(root,[dims.core,dims.height,0])
  const slide=joint('extract',stator,[0,0,0],'x',[0,42],'Prismatic')
  const lift=joint('inspection',slide,[0,0,0],'y',[0,152],'Prismatic')
  const tilt=joint('tilt',lift,[0,0,0],'z',[0,32*rad])
  const lock=joint('bayonet',tilt,[0,0,0],'x',[0,60*rad])
  const outer=joint('gimbal_outer',lock,[0,0,0],'y',[-.5,.5])
  const inner=joint('gimbal_inner',outer,[0,0,0],'z',[-.6,.6])
  const rotor=joint('flywheel',inner,[0,0,0],'x')
  for(const [index,id] of fingers.entries()) {
    const angle=[-10,-77,49,-142][index]*rad
    const mount=frame(roll,[0,0,0],[angle,0,0])
    const hub=index<2?0:10.45/Math.cos(5.5*rad)
    const spread=joint(id+'_splay',mount,[0,hub,0],'x',[-.22,.22],index<2?'Revolute':'Gear')
    const upper=index<2, length=upper?89:94, offset=upper?16:14, radius=upper?51:50
    const closed=Math.asin((54-radius)/length)
    const origin=dims.tool-length*Math.cos(closed)-31
    const saddle=frame(spread,[origin,radius-hub,0])
    const crank=joint(id+'_drive',saddle,[0,0,0],'z',[closed,closed+.38])
    const guide=joint(id+'_return',saddle,[offset,-5,0],'z',[closed,closed+.38])
    const carrier=joint(id+'_jaw',crank,[length,0,0],'z')
    const pad=frame(carrier,[31,-10,0])
    const motor=joint(id+'_motor',saddle,[0,0,0],'z',[-6,6],'Gear')
    pin(carrier,[offset,-5,0],guide,[length,0,0])
    digits.push({index,id,upper,mount,hub,spread,origin,radius,saddle,crank,guide,carrier,pad,motor,closed,length,offset})
  }
  const rig={root,base,turret,pinion,stages,wrist,pitch,roll,gears,stator,slide,lift,tilt,lock,outer,inner,rotor,digits,joints,sockets,drives}
  rig.pose=trajectory(.25)
  rig.update=(request,clock=0,missing=new Set())=>{
    const pose={...request}, broken=Object.keys(drives).filter(chain=>drives[chain].some(id=>missing.has(id)))
    const blocked=chain=>broken.includes(chain)
    for(const key of ['J1','J2','fore','J3','J4','splay']) if(blocked(key)) pose[key]=rig.pose[key]
    if(broken.length) for(const key of ['twist','stroke','lift','tilt']) pose[key]=rig.pose[key]
    rig.brokenChains=broken
    turret.setScalar(pose.J1*rad)
    pinion.setScalar(-4*pose.J1*rad)
    for(const stage of stages) {
      const {top,bottom,head,length,tail,shaft,travel,pivot,index}=stage
      const angle=(index?pose.fore:pose.J2)*rad
      const far=[length*Math.cos(angle),27+length*Math.sin(angle)]
      const lower=circle([0,-27],length,far,dims.gap,-1)
      top.setScalar(angle)
      bottom.setScalar(Math.atan2(lower[1]+27,lower[0]))
      head.setScalar(Math.atan2(far[1]-lower[1],far[0]-lower[0])-Math.PI/2-angle)
      const run=.73*length*Math.cos(angle)+23*Math.sin(angle)
      const rise=.73*length*Math.sin(angle)-23*Math.cos(angle)+40
      const span=Math.hypot(run,rise), bearing=Math.atan2(rise,run)
      tail.setScalar(bearing)
      travel.setScalar(span)
      shaft.setScalar(tau*(span-.73*length)/5)
      pivot.setScalar(bearing-angle)
      stage.span=span
    }
    pitch.setScalar(pose.J3*rad)
    roll.setScalar(pose.J4*rad)
    gears.forEach((gear,index)=>gear.setScalar([-1,1,-1,1][index]*pose.J4*rad))
    slide.setScalar(pose.stroke)
    lift.setScalar(pose.lift)
    tilt.setScalar(pose.tilt*rad)
    lock.setScalar(pose.twist*rad)
    outer.setScalar(.32*Math.sin(clock*1.7+.6))
    inner.setScalar(.43*Math.cos(clock*1.3))
    rotor.setScalar(clock*35)
    for(const digit of digits) {
      const {id,index,closed,offset,spread,crank,guide,carrier,length,motor}=digit
      const grip=blocked(id)?digit.grip:pose.grip
      digit.grip=grip
      spread.setScalar(index<2?0:(index===2?1:-1)*pose.splay*rad)
      const angle=closed+.35*(1-Math.min(grip/.94,1))
      motor.setScalar(-6*angle)
      const tip=[length*Math.cos(angle),length*Math.sin(angle)]
      const link=circle([offset,-5],length,tip,Math.hypot(offset,5),-1)
      crank.setScalar(angle)
      guide.setScalar(Math.atan2(link[1]+5,link[0]-offset))
      carrier.setScalar(Math.atan2(link[1]-tip[1],link[0]-tip[0])+Math.atan2(5,offset)-angle)
    }
    rig.pose=pose
    rig.root.updateMatrixWorld(true)
    for(const digit of digits) {
      const local=lock.worldToLocal(digit.pad.getWorldPosition(new Vector3()))
      digit.contactError=Math.abs(Math.hypot(local.y,local.z)-dims.radius)
      digit.force=!blocked(digit.id)&&digit.contactError<.01&&Math.abs(local.x)<8 ? 214*Math.max(0,digit.grip-.94) : 0
    }
    return pose
  }
  rig.update(rig.pose)
  return rig
}
