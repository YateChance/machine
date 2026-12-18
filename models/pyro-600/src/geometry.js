import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { applyMetricBoxUV0, applyPrincipalAxisUV0 } from '../templates/check-metric-uv.mjs'

export const tau = Math.PI*2
export const vec = point => new THREE.Vector3(...point)
const orientation = {z:[0,0,0],x:[0,-Math.PI/2,0],y:[Math.PI/2,0,0]}
const primitive = (geometry,position,rotation,mat) => ({geometry,position,rotation,mat})
export function box(position,size,radius=0,mat) {
  return primitive(radius?new RoundedBoxGeometry(...size,1,Math.min(radius,...size.map(value=>value*.49))):new THREE.BoxGeometry(...size),position,null,mat)
}
export function turn(item,axis,angle) {
  item.rotation ||= [0,0,0]
  item.rotation[axis]=angle
  return item
}
export function roundPath(path,across,up,width,height,radius,angle=0) {
  const halfWidth=width/2,halfHeight=height/2,fillet=Math.min(radius,halfHeight,halfWidth)
  const cosine=Math.cos(angle),sine=Math.sin(angle)
  const xy=(right,top)=>[across+right*cosine-top*sine,up+top*cosine+right*sine]
  path.moveTo(...xy(-halfWidth+fillet,-halfHeight))
  for (let corner=0;corner<4;corner++) {
    const right=corner<2?halfWidth:-halfWidth,top=corner===1||corner===2?halfHeight:-halfHeight
    const signX=Math.sign(right),signY=Math.sign(top)
    const start=corner%2?[right,top-signY*fillet]:[right-signX*fillet,top]
    const end=corner%2?[right-signX*fillet,top]:[right,top-signY*fillet]
    path.lineTo(...xy(...start))
    if (fillet) path.quadraticCurveTo(...xy(right,top),...xy(...end))
  }
  path.closePath()
  return path
}
function extrude(shape,depth,holes,segments,bevel) {
  for (const spec of holes) {
    const cut = new THREE.Path()
    if (spec.length===3) cut.absarc(spec[0],spec[1],spec[2],0,tau,true)
    else roundPath(cut,...spec)
    shape.holes.push(cut)
  }
  const geo = new THREE.ExtrudeGeometry(shape,{depth:depth-2*bevel,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:segments})
  geo.translate(0,0,-depth/2+bevel)
  return geo
}
export function plate(position,size,radius=0,holes=[],axis='z',mat,bevel=0) {
  const [width,height,depth]=size
  const shape=roundPath(new THREE.Shape(),0,0,width-2*bevel,height-2*bevel,Math.max(0,radius-bevel))
  return primitive(extrude(shape,depth,holes,6,bevel),position,[...orientation[axis]],mat)
}
export function profile(position,outline,depth,holes=[],axis='z',mat) {
  const shape=new THREE.Shape(outline.map(point=>new THREE.Vector2(...point)))
  return primitive(extrude(shape,depth,holes,8,0),position,[...orientation[axis]],mat)
}
export function disk(position,radius,length,axis='z',mat,segments=40,inner=0) {
  let geometry
  if (inner) {
    const shape=new THREE.Shape()
    shape.absarc(0,0,radius,0,tau,false)
    geometry=extrude(shape,length,[[0,0,inner]],segments/2,0)
  } else {
    geometry=new THREE.CylinderGeometry(radius,radius,length,segments)
    geometry.rotateX(Math.PI/2)
  }
  const item=primitive(geometry,position,[...orientation[axis]],mat)
  item.turning={axis:'z',outer:radius}
  return item
}
export function torus(position,radius,wire,axis='z',mat,segments=80) {
  return primitive(new THREE.TorusGeometry(radius,wire,10,segments),position,[...orientation[axis]],mat)
}
export function ball(position,radius,mat) {
  return primitive(new THREE.SphereGeometry(radius,14,10),position,null,mat)
}
export function turnedCap(position,radius,mat) {
  const curve=repeat(11,index=>{
    const phase=index*Math.PI/20
    return new THREE.Vector2(radius*Math.cos(phase),radius*Math.sin(phase))
  })
  curve.unshift(new THREE.Vector2(0,0))
  const geometry=new THREE.LatheGeometry(curve,40)
  geometry.rotateX(Math.PI/2)
  return primitive(geometry,position,null,mat)
}
export function tube(points,radius,mat,radial=10,closed=false) {
  const path = points.map(vec), vertices=[], normals=[]
  const tangent=new THREE.Vector3(),binormal=new THREE.Vector3(),normal=new THREE.Vector3(), offset=new THREE.Vector3()
  const length=path.length
  const rings=[]
  for (let index=0;index<length;index++) {
    const prev=path[index-1]??(closed?path.at(-1):path[index]),next=path[index+1]??(closed?path[0]:path[index])
    tangent.subVectors(next,path[index]).normalize().add(offset.subVectors(path[index],prev).normalize()).normalize()
    if (!index) normal.set(...(Math.abs(tangent.x)<.85?[1,0,0]:[0,1,0]))
    binormal.crossVectors(tangent,normal).normalize()
    normal.crossVectors(binormal,tangent).normalize()
    const ring=[]
    for (let side=0;side<radial;side++) {
      const phase=tau*side/radial
      const direction=normal.clone().multiplyScalar(Math.cos(phase)).addScaledVector(binormal,Math.sin(phase))
      ring.push([path[index].clone().addScaledVector(direction,radius),direction])
    }
    rings.push(ring)
  }
  const emit=(point,direction)=>{vertices.push(...point.toArray());normals.push(...direction.toArray())}
  for (let index=0;index<length-(closed?0:1);index++) {
    const first=rings[index],second=rings[(index+1)%length]
    for (let side=0;side<radial;side++) {
      const next=(side+1)%radial
      emit(...first[side]);emit(...first[next]);emit(...second[side]);emit(...first[next]);emit(...second[next]);emit(...second[side])
    }
  }
  if (!closed) for (const index of [0,length-1]) {
    const outward=path[index].clone().sub(path[index?index-1:1]).normalize()
    for (let side=0;side<radial;side++) {
      const next=(side+1)%radial
      emit(path[index],outward);emit(rings[index][index?side:next][0],outward);emit(rings[index][index?next:side][0],outward)
    }
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
  return primitive(geometry,[0,0,0],null,mat)
}
export function bend(points,radius=6,segments=5) {
  const output=[points[0]]
  for (let index=1;index<points.length-1;index++) {
    const corner=vec(points[index]),before=vec(points[index-1]).sub(corner),after=vec(points[index+1]).sub(corner)
    const size=Math.min(radius,before.length()*.49,after.length()*.49)
    before.setLength(size);after.setLength(size)
    for (let step=0;step<=segments;step++) {
      const phase=step/segments
      output.push(corner.clone().addScaledVector(before,(1-phase)**2).addScaledVector(after,phase**2).toArray())
    }
  }
  return [...output,points.at(-1)]
}
export function loop(width,height,radius) {
  const points=[]
  for (let corner=0;corner<4;corner++) {
    const right=(corner===0||corner===3?1:-1)*(width/2-radius),top=(corner<2?1:-1)*(height/2-radius)
    for (let step=0;step<=9;step++) {
      const angle=(corner+step/9)*tau/4
      points.push([right+radius*Math.cos(angle),top+radius*Math.sin(angle)])
    }
  }
  return points
}
export function fastener(position,axis='z',radius=4,sign=1,mat='chrome') {
  const normal='xyz'.indexOf(axis)
  const at=distance=>position.map((value,index)=>value+(index===normal?sign*distance:0))
  const depth=radius*.64
  const cap=disk(at(depth*.5),radius,depth,axis,mat,24,radius*.39)
  const socket=disk(at(.18),radius*.4,.3,axis,'black',6)
  return [cap,socket,disk(at(.18),radius*1.13,.35,axis,mat,24,radius*.35)]
}
export function metric(geometry,tile,directional) {
  const flat=geometry.index?geometry.toNonIndexed():geometry
  const normals=flat.attributes.normal?.clone()
  const result=directional?applyPrincipalAxisUV0(flat,{tileMm:tile,grainAxis:[1,0,0]}):applyMetricBoxUV0(flat,tile)
  if (normals) result.setAttribute('normal',normals)
  return result
}
export const stage=(right,up,front,begin=.42,end=.96)=>[right,up,front,begin,end]
export const alongX=(value,begin,end)=>stage(value,0,0,begin,end)
export const alongY=(value,begin,end)=>stage(0,value,0,begin,end)
export const alongZ=(value,begin,end)=>stage(0,0,value,begin,end)
export const repeat=(count,build)=>Array.from({length:count},(_,index)=>build(index))
