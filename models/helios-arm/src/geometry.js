import * as THREE from 'three'
import {tau,rad} from './rig.js'

export const half=Math.PI/2
export const orient={x:[0,half,0],y:[-half,0,0],z:[0,0,0]}
const cache=new Map()
const memo=(key,make)=>{
  const token=JSON.stringify(key)
  if(!cache.has(token)) cache.set(token,make())
  return cache.get(token)
}
export function metric(source,wrapped=false) {
  const geo=source.index?source.toNonIndexed():source
  const {position,normal}=geo.attributes
  const pairs=new Float32Array(position.count*2)
  const first=new THREE.Vector3(), second=first.clone(),third=first.clone(),cross=first.clone()
  let next=0
  for(let index=0;index<position.count;index+=3) {
    first.fromBufferAttribute(position,index)
    second.fromBufferAttribute(position,index+1)
    third.fromBufferAttribute(position,index+2)
    cross.crossVectors(second.sub(first),third.sub(first))
    const components=[Math.abs(cross.x),Math.abs(cross.y),Math.abs(cross.z)]
    const major=components.indexOf(Math.max(...components))
    if(components[major]<1e-8) continue
    const sourceIndex=index*3, target=next*3
    if(next!==index) {
      position.array.copyWithin(target,sourceIndex,sourceIndex+9)
      normal.array.copyWithin(target,sourceIndex,sourceIndex+9)
    }
    for(let vertex=0;vertex<3;vertex++) {
      const start=target+3*vertex, dest=2*(next+vertex)
      if(wrapped&&major!==2) {
        pairs[dest]=geo.attributes.uv.getX(index+vertex)*wrapped
        pairs[dest+1]=position.array[start+2]
      } else {
        pairs[dest]=position.array[start+(major+1)%3]
        pairs[dest+1]=position.array[start+(major+2)%3]
      }
    }
    next+=3
  }
  const clean=new THREE.BufferGeometry()
  clean.setAttribute('position',new THREE.BufferAttribute(position.array.subarray(0,next*3),3))
  clean.setAttribute('normal',new THREE.BufferAttribute(normal.array.subarray(0,next*3),3))
  clean.setAttribute('uv',new THREE.BufferAttribute(pairs.subarray(0,next*2),2))
  clean.computeBoundingBox()
  clean.computeBoundingSphere()
  return clean
}

export function lathe(profile,segments=64,sweep=tau) {
  return memo(['turn',profile,segments,sweep],()=>{
    const points=profile.map(([axial,radius])=>new THREE.Vector2(radius,axial))
    const geo=new THREE.LatheGeometry(points,segments,0,sweep).rotateX(half)
    return metric(geo,Math.max(...points.map(point=>point.x))*sweep)
  })
}
export function ring(outer,inner,depth,chamfer=.36,segments=outer>28?96:outer>9?56:32,sweep=tau) {
  const lip=Math.min(chamfer,depth*.38,(outer-inner)*.32),end=depth/2
  const section=[[-end,inner+lip],[-end,outer-lip],[-end+lip,outer],[end-lip,outer],[end,outer-lip],[end,inner+lip]]
  if(inner>0) section.push([end-lip,inner],[-end+lip,inner],section[0])
  else {section[0]=[-end,0];section[5]=[end,0]}
  return lathe(section,segments,sweep)
}
export const solid=(radius,depth,bevel=.4,segments)=>ring(radius,0,depth,bevel,segments)
export const rounded=(width,height,corner,centerX=0,centerY=0)=>{
  const path=new THREE.Shape(),left=centerX-width/2,right=centerX+width/2,top=centerY+height/2,bottom=centerY-height/2
  const radius=Math.min(corner,width/2-.001,height/2-.001)
  path.moveTo(left+radius,bottom)
  path.lineTo(right-radius,bottom).quadraticCurveTo(right,bottom,right,bottom+radius)
  path.lineTo(right,top-radius).quadraticCurveTo(right,top,right-radius,top)
  path.lineTo(left+radius,top).quadraticCurveTo(left,top,left,top-radius)
  path.lineTo(left,bottom+radius).quadraticCurveTo(left,bottom,left+radius,bottom)
  return path
}
export function polygon(points) {return new THREE.Shape(points.map(point=>new THREE.Vector2(...point)))}
export const regular=(radius,count,phase=0)=>polygon(Array.from({length:count},(_,index)=>[radius*Math.cos(phase+index*tau/count),radius*Math.sin(phase+index*tau/count)]))
export function extrude(path,depth,holes=[],bevel=.3,segments=6) {
  for(const hole of holes) {
    if(hole instanceof THREE.Path) path.holes.push(hole)
    else {
      const [across,up,radius]=hole
      const bore=new THREE.Path()
      bore.absarc(across,up,radius,0,tau,true)
      path.holes.push(bore)
    }
  }
  const edge=Math.min(bevel,depth*.35)
  const result=new THREE.ExtrudeGeometry(path,{depth:depth-edge*2,curveSegments:segments,bevelEnabled:edge>0,bevelSegments:2,bevelThickness:edge,bevelSize:edge})
  return metric(result.translate(0,0,edge-depth/2))
}
export function plate(width,height,depth,corner=1,bevel=.35,holes=[]) {
  return memo(['plate',width,height,depth,corner,bevel,holes],()=>extrude(rounded(width-2*bevel,height-2*bevel,corner),depth,holes.map(([across,up,radius])=>[across,up,radius+bevel]),bevel,9))
}
export function link(length,radius,depth,bore,slot=0) {
  return memo(['link',length,radius,depth,bore,slot],()=>{
    const edge=Math.min(radius*.09,.8,depth*.19)
    const profile=new THREE.Shape(), outer=radius-edge
    profile.absarc(0,0,outer,half,half*3,false)
    profile.absarc(length,0,outer,-half,half,false)
    profile.closePath()
    const holes=[[0,0,bore+edge],[length,0,bore+edge]]
    if(slot>0) holes.push(rounded(length-radius*2.3,slot,slot*.45,length/2))
    return extrude(profile,depth,holes,edge,12)
  })
}
export function involute(teeth,module,width,hole) {
  return memo(['gear',teeth,module,width,hole],()=>{
    const pitch=teeth*module/2,base=pitch*Math.cos(20*rad),root=pitch-module*1.22,tip=pitch+module
    const fn=radius=>{const angle=Math.acos(Math.min(1,base/radius));return Math.tan(angle)-angle}
    const profile=[]
    const point=(radius,angle)=>profile.push([radius*Math.cos(angle),radius*Math.sin(angle)])
    for(let tooth=0;tooth<teeth;tooth++) {
      const mid=tau*tooth/teeth,halfWidth=Math.PI/(teeth*2)+fn(pitch)
      point(root,mid-halfWidth-.15/teeth)
      for(const sign of [-1,1]) for(let step=0;step<=5;step++) {
        const radius=Math.max(root,base)+(tip-Math.max(root,base))*(sign<0?step:5-step)/5
        point(radius,mid+sign*(halfWidth-fn(radius)))
      }
      point(root,mid+halfWidth+.15/teeth)
    }
    return extrude(polygon(profile),width,[[0,0,hole]],Math.min(.075,module*.04),18)
  })
}
export function pipe(points,radius,steps=48,sides=10) {
  const curve=new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)))
  return metric(new THREE.TubeGeometry(curve,steps,radius,sides,false))
}
export function helix(radius,wire,length,pitch) {
  return memo(['helix',radius,wire,length,pitch],()=>{
    const steps=Math.ceil(22*length/pitch)
    const points=Array.from({length:steps+1},(_,index)=>{
      const height=length*index/steps,angle=tau*height/pitch
      return [radius*Math.cos(angle),radius*Math.sin(angle),height-length/2]
    })
    return pipe(points,wire,steps,8)
  })
}
export function facets(coordinates) {
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(coordinates,3))
  geo.computeVertexNormals()
  return metric(geo)
}
export function knurl(radius,width,teeth,rows) {
  const triangles=[]
  for(let row=0;row<rows;row++)for(let tooth=0;tooth<teeth;tooth++) {
    const point=(offset,level,raise=0)=>{
      const angle=(tooth+offset+(row%2)*.5)*tau/teeth
      return [(radius+raise)*Math.cos(angle),(radius+raise)*Math.sin(angle),width*((row+level)/(rows+1)-.5)]
    }
    const apex=point(0,1,.74),base=[point(-.5,1),point(0,0),point(.5,1),point(0,2)]
    base.forEach((corner,index)=>triangles.push(...corner,...base[(index+1)%4],...apex))
  }
  return facets(triangles)
}
