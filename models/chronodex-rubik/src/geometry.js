import * as THREE from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export const PI=Math.PI,TAU=2*PI,rad=PI/180
export const vec=(...xyz)=>new THREE.Vector3(...xyz)
export const axis={x:[0,PI/2,0],y:[-PI/2,0,0],z:[0,0,0],nx:[0,-PI/2,0],ny:[PI/2,0,0],nz:[0,PI,0]}
export const unit={x:[1,0,0],y:[0,1,0],z:[0,0,1],nx:[-1,0,0],ny:[0,-1,0],nz:[0,0,-1]}
export function node(parent,point=[0,0,0],rotation=axis.z){
  const frame=new THREE.Group()
  frame.position.set(...point);frame.rotation.set(...rotation)
  parent?.add(frame)
  return frame
}

const cache=new Map()
function cached(key,make){
  if(!cache.has(key))cache.set(key,metric(make()))
  return cache.get(key)
}
export function metric(input){
  const geom=input.index?input.toNonIndexed():input
  const pos=geom.getAttribute('position'),uv=new Float32Array(pos.count*2)
  const first=vec(),second=vec(),third=vec(),normal=vec()
  let kept=0
  for(let offset=0;offset<pos.count;offset+=3){
    first.fromBufferAttribute(pos,offset);second.fromBufferAttribute(pos,offset+1);third.fromBufferAttribute(pos,offset+2)
    normal.crossVectors(second.sub(first),third.sub(first))
    if(normal.lengthSq()<1e-15)continue
    const major=Math.abs(normal.x)>Math.abs(normal.y)?(Math.abs(normal.x)>Math.abs(normal.z)?0:2):(Math.abs(normal.y)>Math.abs(normal.z)?1:2)
    const horizontal=major===0?2:0,vertical=major===1?2:1
    for(let corner=0;corner<3;corner++){
      const source=offset+corner,target=kept+corner
      uv[target*2]=pos.array[3*source+horizontal]/24
      uv[target*2+1]=pos.array[3*source+vertical]/24
      if(source!==target)for(const attr of [pos,geom.attributes.normal])attr.copyAt(target,attr,source)
    }
    kept+=3
  }
  if(kept<pos.count)for(const name of ['position','normal'])geom.setAttribute(name,new THREE.BufferAttribute(geom.attributes[name].array.slice(0,kept*3),3))
  geom.setAttribute('uv',new THREE.BufferAttribute(uv.subarray(0,kept*2),2))
  geom.clearGroups();geom.computeBoundingBox();geom.computeBoundingSphere()
  return geom
}
export function mesh(parent,geometry,material,point=[0,0,0],rotation=axis.z){
  const solid=new THREE.Mesh(geometry,material)
  solid.position.set(...point);solid.rotation.set(...rotation)
  solid.castShadow=true;solid.receiveShadow=true;parent.add(solid)
  return solid
}
export const rounded=(width,height,depth,bevel=.5,segments=2)=>cached(`r:${[width,height,depth,bevel,segments]}`,()=>new RoundedBoxGeometry(width,height,depth,segments,bevel))
export const cyl=(radius,length,segments=32,top=radius)=>cached(`c:${[radius,length,segments,top]}`,()=>new THREE.CylinderGeometry(top,radius,length,segments).rotateX(PI/2))
export const ring=(radius,wire,steps=40)=>cached(`t:${[radius,wire,steps]}`,()=>new THREE.TorusGeometry(radius,wire,8,steps))
export const ball=radius=>cached(`b:${radius}`,()=>new THREE.SphereGeometry(radius,18,12))
export function turned(profile,segments=48){
  return cached('l:'+segments+JSON.stringify(profile),()=>new THREE.LatheGeometry([...profile,profile[0]].map(point=>new THREE.Vector2(...point)),segments).rotateX(PI/2))
}
export function sleeve(outer,inner,thick,fillet=.1,segments=40){
  const half=thick/2,edge=Math.min(fillet,half*.7,(outer-inner)*.36)
  return turned([[inner,-half+edge],[inner+edge,-half],[outer-edge,-half],[outer,-half+edge],[outer,half-edge],[outer-edge,half],[inner+edge,half],[inner,half-edge]],segments)
}
export function rect(width,height,radius,centerX=0,centerY=0){
  const left=centerX-width/2,right=centerX+width/2,bottom=centerY-height/2,top=centerY+height/2
  radius=Math.min(radius,width/2-.0001,height/2-.0001)
  const path=new THREE.Shape()
  path.moveTo(left+radius,bottom);path.lineTo(right-radius,bottom);path.quadraticCurveTo(right,bottom,right,bottom+radius)
  path.lineTo(right,top-radius);path.quadraticCurveTo(right,top,right-radius,top);path.lineTo(left+radius,top)
  path.quadraticCurveTo(left,top,left,top-radius);path.lineTo(left,bottom+radius);path.quadraticCurveTo(left,bottom,left+radius,bottom)
  return path
}
export function poly(points){
  const path=new THREE.Shape(points.map(point=>new THREE.Vector2(...point)))
  path.closePath()
  return path
}
export function regular(radius,count,phase=0,centerX=0,centerY=0){
  return poly(Array.from({length:count},(_,index)=>[centerX+radius*Math.cos(phase+TAU*index/count),centerY+radius*Math.sin(phase+TAU*index/count)]))
}
export function extrude(shape,thickness,holes=[],bevel=.15,curveSegments=5){
  const paths=holes.map(hole=>Array.isArray(hole)?new THREE.Path().absarc(...hole,0,TAU,true):hole)
  const key=JSON.stringify([shape.getPoints(3),thickness,paths.map(path=>path.getPoints(3)),bevel,curveSegments])
  return cached(key,()=>{
    shape.holes.push(...paths)
    return new THREE.ExtrudeGeometry(shape,{depth:thickness-2*bevel,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments}).translate(0,0,bevel-thickness/2)
  })
}
export function plate(width,height,thickness,radius,holes=[],bevel=.16){return extrude(rect(width-2*bevel,height-2*bevel,radius),thickness,holes,bevel)}
export function link(length,radius,bore,thick,slot=true){
  const shape=new THREE.Shape()
  shape.absarc(0,0,radius,PI/2,3*PI/2,false);shape.absarc(length,0,radius,-PI/2,PI/2,false);shape.closePath()
  const holes=[[0,0,bore+.11],[length,0,bore+.11]]
  if(slot&&length>2.75*radius)holes.push(rect(length-2.45*radius,radius*.94,radius*.31,length/2))
  return extrude(shape,thick,holes,.11,9)
}
export function cable(points,radius,steps=32,segments=8){
  return metric(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(point=>Array.isArray(point)?vec(...point):point)),steps,radius,segments,false))
}
export function helix(length,radius,wire,turns,detail=16){
  return cached('h:'+[length,radius,wire,turns,detail],()=>{
    const count=Math.ceil(turns*detail)
    const points=Array.from({length:count+1},(_,index)=>{
      const phase=index/count*TAU*turns
      return vec(radius*Math.cos(phase),radius*Math.sin(phase),length*(index/count-.5))
    })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),count,wire,6,false)
  })
}
export function socket(holder,materials,radius,length,torx=false){
  const height=radius*.8,depth=height*.66,inner=radius*.51
  const head=torx?poly(Array.from({length:24},(_,index)=>{
    const phase=index*TAU/24,dist=inner*(1+.16*Math.cos(phase*6))
    return [dist*Math.cos(phase),dist*Math.sin(phase)]
  })):regular(inner,6,PI/6)
  mesh(holder,cyl(radius*.54,length,18),materials.steel,[0,0,-length/2])
  mesh(holder,cyl(radius,height-depth,32),materials.dark,[0,0,(height-depth)/2])
  mesh(holder,extrude(regular(radius*.947,32),depth,[head],radius*.045),torx?materials.steel:materials.graphite,[0,0,height-depth/2])
}
export function bearing(holder,mats,radius,bore,depth){
  const span=radius-bore
  mesh(holder,sleeve(radius,radius-span*.25,depth),mats.steel)
  mesh(holder,sleeve(bore+.28*span,bore,depth+.15),mats.steel)
  mesh(holder,sleeve(radius-.25*span,bore+.28*span,.64*depth),mats.graphite)
  mesh(holder,sleeve(radius-.28*span,bore+.32*span,.12),mats.bronze,[0,0,depth*.36])
  for(let index=0;index<10;index++){
    const phase=index*TAU/10
    mesh(holder,ball(span*.21),mats.steel,[Math.cos(phase)*(bore+.51*span),Math.sin(phase)*(bore+.51*span),-depth*.29])
  }
}
export function clip(holder,mats,bore){
  const profile=[]
  for(const radius of [bore*1.46,bore*.99])for(let index=0;index<=32;index++){
    const angle=.53+(TAU-1.06)*(radius>bore?index:32-index)/32
    profile.push([radius*Math.cos(angle),radius*Math.sin(angle)])
  }
  mesh(holder,extrude(poly(profile),.34,[],.034),mats.graphite)
}
