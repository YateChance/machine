import * as THREE from 'three'
import {vec,PI,rad,unit,cable} from './geometry.js'
import {smooth} from './assembly.js'
import {beat,center,half,moves,moveAngle,turning} from './cube.js'
import {padRadius} from './fingers.js'
import {setSlide} from './drive.js'

const clamp=THREE.MathUtils.clamp
export function intersection(first,firstRadius,second,secondRadius,branch=1){
  const along=second.x-first.x,up=second.y-first.y,dist=Math.max(1e-9,Math.hypot(along,up))
  if(dist>firstRadius+secondRadius+1e-7||dist<Math.abs(firstRadius-secondRadius)-1e-7)return null
  const offset=(firstRadius**2-secondRadius**2+dist**2)/(2*dist)
  const altitude=Math.sqrt(Math.max(0,firstRadius**2-offset**2))*branch
  return vec(first.x+(along*offset-up*altitude)/dist,first.y+(up*offset+along*altitude)/dist,0)
}

function solveLinkage(finger,draw){
  const {pivots,lengths,linkage,tendon}=finger
  const [mcp,pip,dip]=pivots.map(pivot=>pivot.rotation.z)
  const {crank,length,rodPivot,rocker}=linkage
  const driven=vec(length*Math.cos(pip)+crank*Math.sin(pip+dip),length*Math.sin(pip)-crank*Math.cos(pip+dip),0)
  const origin=vec(),start=intersection(origin,crank,driven,length,-1)
  if(!start)throw Error('Unreachable linkage')
  rocker.rotation.set(0,0,Math.atan2(start.y,start.x))
  rodPivot.position.copy(start);rodPivot.rotation.set(0,0,Math.atan2(driven.y-start.y,driven.x-start.x))
  finger.pulleys.forEach((wheel,index)=>wheel.rotation.set(0,0,[mcp,pip,dip][index]*1.5))
  if(!draw)return
  const points=[],cursor=vec(),radius=3.48
  let previous=0
  for(const [index,angle] of [mcp,mcp+pip,mcp+pip+dip].entries()){
    for(let step=0;step<=7;step++){
      const phase=previous+(angle-previous)*step/7
      const next=vec(cursor.x+radius*Math.sin(phase),cursor.y-radius*Math.cos(phase),0)
      if(!points.length||next.distanceToSquared(points.at(-1))>1e-6)points.push(next)
    }
    cursor.x+=Math.cos(angle)*(lengths[index]-(index===2?8:0));cursor.y+=Math.sin(angle)*(lengths[index]-(index===2?8:0))
    previous=angle
  }
  points.push(cursor)
  const fresh=cable(points,.37,64)
  if(tendon.geometry.attributes.position.count===fresh.attributes.position.count){
    for(const attr of ['position','normal','uv']){
      const target=tendon.geometry.attributes[attr];target.array.set(fresh.attributes[attr].array);target.needsUpdate=true
    }
    tendon.geometry.boundingSphere.copy(fresh.boundingSphere);tendon.geometry.boundingBox.copy(fresh.boundingBox)
    fresh.dispose()
  }else{tendon.geometry.dispose();tendon.geometry=fresh}
}

const acts={U:'index',R:'middle',F:'index',L:'thumb',D:'ring',B:'pinky',X:'index',Y:'thumb',Z:'middle'}
export function brokenChains(model){
  return model.fingers.flatMap((finger,index)=>{
    const {key}=finger
    const drive=['screw','slider','nut','motor','cable'].map(part=>'drive'+index+'_'+part)
    const locks=['abd_pin','yoke','mcp_pin','mcp_body','tendon','pip_pin','pip_body','rocker_pin','rocker','coupler','coupler_pin','dip_pin','dip_body','pad'].map(part=>key+'_'+part)
    const missing=[...drive,...locks].filter(id=>!model.has(id))
    if(!missing.length)return []
    let hold=missing.some(id=>drive.includes(id))?0:3
    if(missing.some(id=>/mcp|yoke|abd|tendon/.test(id)))hold=Math.min(hold,1)
    if(missing.some(id=>/pip|rocker/.test(id)))hold=Math.min(hold,2)
    return [{key,missing,hold}]
  })
}
export function canTurn(model,move){
  if(!moves[move?.[0]])return false
  if(model.tray.some(id=>model.parts.get(id).meta.subassemblyId==='rubiks_speedcube'))return false
  return !brokenChains(model).some(chain=>chain.key===acts[move[0]]||move[0]==='U'&&chain.key==='thumb'||'XYZ'.includes(move[0]))
}

function contactTarget(cube,finger,progress){
  const move=cube.move?.[0],fraction=turning(progress),key=finger.key
  const active=key===acts[move],flip='XYZ'.includes(move)
  const sweep=(fraction*2-1)*(cube.move&&moveAngle(cube.move)>0?1:-1)
  const phase=smooth(progress/.19)*smooth((1-progress)/.19)
  const lift=(progress<.5?Math.sin(PI*clamp(progress/.19,0,1)):Math.sin(PI*clamp((1-progress)/.19,0,1)))*(active?4:1.1)
  const [normal,lateral,vertical]=[
    ['y',-15,-12],['z',10,13],['x',-14,10],['x',-19,-10],['x',-18,-24]
  ][finger.index]
  let point=normal==='y'?vec(lateral,0,vertical):normal==='z'?vec(lateral,vertical,0):vec(0,lateral,vertical)
  let ray=vec(...unit[normal])
  if(active){
    if(move==='U'||move==='Y'){
      if(key==='thumb')point.z+=phase*sweep*9
      else {point.x+=phase*(sweep*13-7);point.y+=phase*4.5}
    }else if(move==='F'||move==='X'){
      point.x+=phase*(-3-sweep*9);point.y+=phase*(2+6*sweep)
    }else if(move==='L'){point.z+=phase*13*sweep;point.x-=phase*5}
    else if(move==='D'){point.z-=phase*11*sweep;point.y-=phase*2}
    else{point.y+=phase*(1+sweep*7);point.z+=phase*(sweep*7-3)}
  }else if(flip){
    if(normal==='x')point.y+=sweep*phase*3
    if(normal==='z')point.x-=sweep*phase*4
    if(normal==='y')point.z+=sweep*phase*4
  }
  point.add(center)
  let depth=58
  for(let step=0;step<20;step++){
    const gap=cube.distance(point.clone().addScaledVector(ray,depth))-padRadius-.12
    if(Math.abs(gap)<.001)break
    depth-=gap
    if(depth<15){depth=35;break}
  }
  if(key==='index'&&move==='R'){
    const span=half*(Math.abs(Math.cos(cube.angle))+Math.abs(Math.sin(cube.angle)))
    depth=Math.max(depth,span+padRadius+.55)
  }
  if(key==='index'&&['Y','Z'].includes(move))depth+=4.3*Math.sin(PI*fraction)
  if(key==='ring')depth+=.34*(active?1-phase:1)
  return {point:point.addScaledVector(ray,depth+lift),ray,active}
}

function fitFinger(finger,cube,target){
  const {base,lengths,index}=finger
  const handToBase=base.matrixWorld.clone().invert().multiply(finger.hand.matrixWorld)
  const point=target.point.clone().applyMatrix4(handToBase)
  const abd=clamp(Math.atan2(-point.z,point.x),-74*rad,74*rad)
  const along=point.x*Math.cos(abd)-point.z*Math.sin(abd)-9,up=point.y
  const [first,second,third]=lengths
  const plane=handToBase.clone().invert().multiply(new THREE.Matrix4().makeRotationY(abd))
  const [preferred,min,max]=[[27,-30,80],[137,40,170],[104,10,149],[98,10,155],[96,10,154]][index]
  let best=null
  for(let angle=min;angle<=max;angle+=2){
    const distal=angle*rad
    const wrist=vec(along-third*Math.cos(distal),up-third*Math.sin(distal),0)
    const elbow=intersection(vec(),first,wrist,second,-1)
    if(!elbow)continue
    const mcp=Math.atan2(elbow.y,elbow.x),middle=Math.atan2(wrist.y-elbow.y,wrist.x-elbow.x)
    const pip=middle-mcp,dip=distal-middle
    if(mcp< -89*rad||mcp>130*rad||pip<0||pip>135*rad||dip<0||dip>114*rad)continue
    let cost=(angle-preferred)**2*.003+(pip-dip)**2
    const samples=[elbow.clone(),wrist.clone(),elbow.clone().lerp(wrist,.5),wrist.clone().lerp(vec(along,up,0),.7)]
    for(const sample of samples){
      sample.x+=9;sample.applyMatrix4(plane)
      const gap=cube.distance(sample)-6.22
      if(gap<0)cost+=gap*gap*14
    }
    if(!best||cost<best.cost)best={angles:[abd,mcp,pip,dip],cost}
  }
  return best?.angles
}

function clearPad(finger,cube,target){
  let angles=fitFinger(finger,cube,target)
  if(!angles)return null
  for(let pass=0;pass<6;pass++){
    const [abd,mcp,pip,dip]=angles,theta=mcp+pip+dip
    const direction=vec(Math.cos(theta)*Math.cos(abd),Math.sin(theta),-Math.cos(theta)*Math.sin(abd))
      .transformDirection(finger.hand.matrixWorld.clone().invert().multiply(finger.base.matrixWorld))
    const tail=target.point.clone().addScaledVector(direction,-4.5)
    let clearance=Math.min(cube.distance(tail),cube.distance(tail.lerp(target.point,.5)))-padRadius-.09
    const flex=target.point.clone().addScaledVector(direction,-9)
    clearance=Math.min(clearance,cube.distance(flex)-6.02)
    if(finger.key==='index'){
      const plane=finger.hand.matrixWorld.clone().invert().multiply(finger.base.matrixWorld).multiply(new THREE.Matrix4().makeRotationY(abd))
      const elbow=vec(9+finger.lengths[0]*Math.cos(mcp),finger.lengths[0]*Math.sin(mcp),-9.25)
      const wrist=elbow.clone().add(vec(finger.lengths[1]*Math.cos(mcp+pip),finger.lengths[1]*Math.sin(mcp+pip),0))
      for(const pivot of [elbow,wrist]){
        for(const offset of [0,1.6]){
          const radius=offset?3.8:2.5
          for(let index=0;index<8;index++){
            const angle=index*PI/4
            const sample=vec(Math.cos(angle)*radius,Math.sin(angle)*radius,offset).add(pivot).applyMatrix4(plane)
            clearance=Math.min(clearance,cube.distance(sample)-.11)
          }
        }
      }
    }
    if(clearance>-.005)break
    target.point.addScaledVector(target.ray,.06-clearance)
    const next=fitFinger(finger,cube,target)
    if(!next)break
    angles=next
  }
  return angles
}

export function pose(model,frame,draw=true){
  const {cube,wrist,fingers,slides}=model
  const {history=[],move=null,progress=0,manual=null,style='cube',time=0}=frame
  const pulse=Math.sin(progress*Math.PI)**2,phase=(moveAngleSafe(move)*pulse)
  const perform=style==='cube'
  cube.pose(history,move,progress)
  cube.root.visible=perform
  const pitch=manual?.pitch??(-6+phase*3.25),yaw=manual?.yaw??(phase*5.2)
  wrist.pitch.rotation.set(0,0,rad*clamp(pitch,-18,18));wrist.yaw.rotation.set(0,rad*clamp(yaw,-20,20),0)
  wrist.gears.forEach(({driven,outerAxis,sign})=>{
    const angle=(pitch+(outerAxis?yaw:-yaw))*rad*sign
    if(outerAxis)driven.rotation.set(0,0,angle)
    else driven.rotation.set(0,angle,0)
  })
  model.thumbSwivel.rotation.set(0,0,(-4+phase*2.8)*rad)
  model.pinkySwivel.rotation.set(0,0,(5+pulse*2)*rad)
  const faults=brokenChains(model)
  model.reachMisses=[]
  for(const finger of fingers){
    finger.base.updateWorldMatrix(true,false)
    const {pivots,abd,index,key}=finger,fault=faults.find(entry=>entry.key===key)
    const target=contactTarget(cube,finger,progress)
    let angles=perform?clearPad(finger,cube,target):[0,0,0,0]
    if(!angles){
      model.reachMisses.push(key)
      angles=index===0?[0,-1.35,.74,.6]:[0,-.3,1.25,1.12]
    }
    if(!perform){
      const weight=style==='zero'?0:style==='pinch'?(index<2?.78:.21):.48+.44*Math.sin(time*PI*2-index*1.15)
      angles=[0,weight*48*rad,weight*1.43,weight*1.18]
      if(style==='pinch'&&index<2){
        const point=vec(108,36,index===0?11:23.4)
        angles=fitFinger(finger,{distance:()=>100},{point})??angles
      }
    }
    if(manual?.[key]){
      const {flex,spread}=manual[key]
      if(spread!==undefined)angles[0]=clamp(spread,-65,65)*rad
      if(flex!==undefined)angles.splice(1,3,...[-23+flex*.78,flex,flex*.8].map(degrees=>degrees*rad))
    }
    const stroke=(angles[2]+angles[3]+.42*angles[1])*5.25+3
    const slide=slides[index]
    if(!fault||fault.hold>0)setSlide(slide,stroke)
    if(!fault||fault.hold>0)abd.rotation.set(0,angles[0],0)
    pivots.forEach((pivot,segment)=>{
      if(!fault||fault.hold>segment+1)pivot.rotation.set(0,0,angles[segment+1])
    })
    finger.target=target;solveLinkage(finger,draw)
  }
  setSlide(slides[5],9+Math.sin(phase)*7)
  if(model.thenarWheels)model.thenarWheels.forEach((wheel,idx)=>wheel.rotation.set(0,0,(slides[idx]?.stroke??0)/3.21))
  model.root.updateMatrixWorld(true)
  model.frame=frame
}
function moveAngleSafe(move){return move?moveAngle(move)/(PI/2):0}
export function seek(model,time,draw=true){pose(model,{...beat(time),time},draw)}
