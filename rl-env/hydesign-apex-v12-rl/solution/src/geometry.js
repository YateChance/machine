import * as THREE from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export const pi=Math.PI, tau=2*pi, rad=pi/180, up=[0,1,0], right=[1,0,0], forward=[0,0,1]
export const vec=coords=>new THREE.Vector3(...coords)
export const add=(first,second)=>first.map((value,index)=>value+second[index])
export const mul=(coords,scale)=>coords.map(value=>value*scale)
export const mix=(first,last,amount)=>first+(last-first)*amount
export const clamp=value=>Math.max(0,Math.min(1,value))
export function smooth(value){const ratio=clamp(value);return ratio*ratio*(3-2*ratio)}
export function curve(keys,position){
  let idx=0
  while(idx<keys.length-2&&keys[idx+1][0]<position)idx++
  const first=keys[idx],last=keys[idx+1],before=keys[idx-1]||first,after=keys[idx+2]||last
  const span=last[0]-first[0],ratio=clamp((position-first[0])/span)
  return first.slice(1).map((start,col)=>{
    const stop=last[col+1], left=span*(stop-before[col+1])/(last[0]-before[0]),rightSlope=span*(after[col+1]-start)/(after[0]-first[0])
    return mix(start,stop,smooth(ratio))+ratio*(1-ratio)*((1-ratio)*left-ratio*rightSlope)
  })
}
export function grid(cols,rows,point,reverse=false){
  const positions=[],indices=[]
  for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
    positions.push(...point(col/cols,row/rows))
    if(row&&col){
      const end=row*(cols+1)+col,start=end-cols-2
      if(reverse)indices.push(start,end,start+1,start,end-1,end)
      else indices.push(start,start+1,end,start,end,end-1)
    }
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  return geo
}
export function combine(items){
  const shapes=items.map(item=>{
    const geom=item.index?item.toNonIndexed():item
    geom.deleteAttribute('uv');return geom
  })
  return mergeGeometries(shapes,false)
}
export function shell(cols,rows,point,thickness=4,reverse=false){
  const face=grid(cols,rows,point,reverse),inner=face.clone()
  const {position,normal}=inner.attributes
  for(let index=0;index<position.count;index++){
    const outer=vec([]).fromBufferAttribute(position,index),direction=vec([]).fromBufferAttribute(normal,index)
    position.setXYZ(index,...outer.addScaledVector(direction,-thickness).toArray())
    normal.setXYZ(index,...direction.negate().toArray())
  }
  const indices=inner.index.array
  for(let index=0;index<indices.length;index+=3)[indices[index],indices[index+1]]=[indices[index+1],indices[index]]
  const walls=[[cols,0,1],[cols,rows*(cols+1),1],[rows,0,cols+1],[rows,cols,cols+1]].map(([length,start,stride])=>grid(length,1,(along,depth)=>vec([]).fromBufferAttribute(depth?position:face.attributes.position,start+Math.round(length*along)*stride).toArray()))
  return combine([face,inner,...walls])
}
export function lathe(profile,segments=64,axis='x',arc=tau,start=0){
  const geo=new THREE.LatheGeometry(profile.map(([axial,radius])=>new THREE.Vector2(radius,axial)),segments,start,arc)
  if(axis==='x')geo.rotateZ(-pi/2)
  if(axis==='z')geo.rotateX(pi/2)
  return geo
}
export function ring(outer,inner,length,axis='z',segments=48,edge=1){
  const half=length/2,bevel=Math.min(edge,half*.8,(outer-inner)*.4)
  return lathe([[-half,inner],[-half,outer-bevel],[-half+bevel,outer],[half-bevel,outer],[half,outer-bevel],[half,inner],[half-bevel,inner],[-half,inner]],segments,axis)
}
export function pin(radius,length,axis='z',segments=24){
  const geo=new THREE.CylinderGeometry(radius,radius,length,segments)
  if(axis==='x')geo.rotateZ(-pi/2)
  if(axis==='z')geo.rotateX(pi/2)
  return geo
}
export function ball(width,height=width,depth=width,segments=20){return new THREE.SphereGeometry(1,segments,Math.max(8,segments/2)).scale(width,height,depth)}
export function rod(start,end,radius,segments=14,tip=radius){
  const direction=vec(end).sub(vec(start)),geometry=new THREE.CylinderGeometry(tip,radius,direction.length(),segments)
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vec(up),direction.normalize()))
  return geometry.translate(...mul(add(start,end),.5))
}
export function pipe(coords,radius,segments=36,sides=10,closed=false){
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coords.map(vec),closed),segments,radius,sides,closed)
}
export function plate(coords,depth,bevel=1,axis='z',holes=[]){
  const shape=coords.isShape||coords instanceof THREE.Shape?coords:new THREE.Shape(coords.map(pair=>new THREE.Vector2(...pair)))
  for(const [horiz,vert,radius] of holes){const path=new THREE.Path();path.absarc(horiz,vert,radius,0,tau,true);shape.holes.push(path)}
  const fillet=Math.min(bevel,depth*.44)
  const geo=new THREE.ExtrudeGeometry(shape,{depth:depth-fillet*2,curveSegments:6,steps:1,bevelEnabled:fillet>0,bevelThickness:fillet,bevelSize:fillet,bevelSegments:3})
  geo.translate(0,0,fillet-depth/2)
  if(axis==='x')geo.rotateY(-pi/2)
  if(axis==='y')geo.rotateX(pi/2)
  return geo
}
export function slab(width,height,depth,radius=4,bevel=1,axis='z'){
  const half=width/2,high=height/2,turn=Math.min(radius,half,high),shape=new THREE.Shape()
  shape.moveTo(-half+turn,-high);shape.lineTo(half-turn,-high);shape.quadraticCurveTo(half,-high,half,-high+turn)
  shape.lineTo(half,high-turn);shape.quadraticCurveTo(half,high,half-turn,high)
  shape.lineTo(-half+turn,high);shape.quadraticCurveTo(-half,high,-half,high-turn)
  shape.lineTo(-half,-high+turn);shape.quadraticCurveTo(-half,-high,-half+turn,-high)
  return plate(shape,depth,bevel,axis)
}
export function fastener(size=7,axis='z'){
  const geo=combine([ring(size,size*.49,size*.8,'z',20,.55),pin(size*.51,size*.44,'z',6).translate(0,0,-size*.21),pin(size*.58,size*1.9).translate(0,0,-size*1.32)])
  if(axis==='x')geo.rotateY(pi/2)
  if(axis==='y')geo.rotateX(-pi/2)
  return geo
}
export function surfaceFrame(geometry,approximate,normalHint){
  const {position,normal}=geometry.attributes,probe=vec(approximate),hint=vec(normalHint).normalize()
  let best=Infinity,origin,outward
  for(let index=0;index<position.count;index++){
    const vertex=vec([]).fromBufferAttribute(position,index),distance=vertex.distanceToSquared(probe)
    if(distance>=best)continue
    const candidate=vec([]).fromBufferAttribute(normal,index).normalize()
    if(candidate.dot(hint)<.5)continue
    origin=vertex;outward=candidate;best=distance
  }
  if(!origin)throw Error('Mounting face missing')
  const tangent=vec(Math.abs(outward.z)<.9?forward:right).cross(outward).normalize()
  return {origin,outward,rotation:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(tangent,outward.clone().cross(tangent),outward))}
}
const converted=new WeakMap()
export function metric(geometry){
  if(converted.has(geometry))return converted.get(geometry)
  const geo=geometry.index?geometry.toNonIndexed():geometry
  const values=geo.attributes.position.array,normals=geo.attributes.normal.array,uv=new Float32Array(values.length/3*2)
  const first=vec([]),second=vec([]),third=vec([])
  let write=0
  for(let start=0;start<values.length;start+=9){
    first.fromArray(values,start);second.fromArray(values,start+3).sub(first);third.fromArray(values,start+6).sub(first)
    const cross=second.cross(third),mag=cross.toArray().map(Math.abs),dominant=mag.indexOf(Math.max(...mag))
    const horiz=(dominant+1)%3,vert=(dominant+2)%3,offset=write/3*2
    if(mag[dominant]<=1e-6)continue
    for(let corner=0;corner<3;corner++){
      uv[offset+corner*2]=values[start+corner*3+horiz]/64
      uv[offset+corner*2+1]=values[start+corner*3+vert]/64
    }
    const area=Math.abs((uv[offset+2]-uv[offset])*(uv[offset+5]-uv[offset+1])-(uv[offset+3]-uv[offset+1])*(uv[offset+4]-uv[offset]))
    if(area<=2e-10)throw Error('Metric UV precision loss')
    if(write!==start){values.copyWithin(write,start,start+9);normals.copyWithin(write,start,start+9)}
    write+=9
  }
  if(write!==values.length){
    geo.clearGroups()
    geo.setAttribute('position',new THREE.BufferAttribute(values.subarray(0,write),3))
    geo.setAttribute('normal',new THREE.BufferAttribute(normals.subarray(0,write),3))
  }
  geo.setAttribute('uv',new THREE.BufferAttribute(uv.subarray(0,write/3*2),2));geo.computeBoundingBox();geo.computeBoundingSphere()
  converted.set(geometry,geo);return geo
}
