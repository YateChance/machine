import * as THREE from 'three'
import {axes} from './rig.js'

function loops(mesh,plane,axis) {
  const array=mesh.geometry.attributes.position, matrix=mesh.matrixWorld
  const local=plane.clone().applyMatrix4(matrix.clone().invert())
  const bounds=mesh.geometry.boundingBox
  if(bounds&&!local.intersectsBox(bounds))return []
  const keys=new Map(),segments=[]
  const corners=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]
  const cut=new THREE.Vector3(),dist=[0,0,0]
  function vertex(point) {
    const projected=axis==='z'?[point.x,point.y]:axis==='x'?[point.y,point.z]:[point.z,point.x]
    const key=projected.map(value=>Math.round(value*5000)).join(',')
    if(!keys.has(key))keys.set(key,{point:new THREE.Vector2(...projected),neighbors:[]})
    return keys.get(key)
  }
  for(let start=0;start<array.count;start+=3) {
    for(let corner=0;corner<3;corner++)dist[corner]=local.distanceToPoint(corners[corner].fromBufferAttribute(array,start+corner))
    if((dist[0]>0)===(dist[1]>0)&&(dist[1]>0)===(dist[2]>0))continue
    const ends=[]
    for(let corner=0;corner<3;corner++) {
      const next=(corner+1)%3
      if((dist[corner]>0)===(dist[next]>0))continue
      cut.lerpVectors(corners[corner],corners[next],dist[corner]/(dist[corner]-dist[next])).applyMatrix4(matrix)
      ends.push(vertex(cut))
    }
    if(ends[0]===ends[1])continue
    const edge={ends,used:false}
    for(const endpoint of ends)endpoint.neighbors.push(edge)
    segments.push(edge)
  }
  const result=[]
  for(const seed of segments) {
    if(seed.used)continue
    const start=seed.ends[0],points=[start.point]
    let current=seed.ends[1]
    seed.used=true
    while(current!==start) {
      points.push(current.point)
      const next=current.neighbors.find(edge=>!edge.used)
      if(!next)break
      next.used=true
      current=next.ends[0]===current?next.ends[1]:next.ends[0]
    }
    if(current===start&&points.length>2&&Math.abs(THREE.ShapeUtils.area(points))>.0001)result.push(points)
  }
  return result
}
function contains(ring,point) {
  let inside=false
  for(let index=0,previous=ring.length-1;index<ring.length;previous=index++) {
    const first=ring[index],second=ring[previous]
    if((first.y>point.y)!==(second.y>point.y)&&point.x<(second.x-first.x)*(point.y-first.y)/(second.y-first.y)+first.x) inside=!inside
  }
  return inside
}
export function sections(model,view) {
  const plane=new THREE.Plane(),caps=new THREE.Group()
  const hatch=new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexShader:`void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`void main(){float stripe=smoothstep(.12,.2,fract((gl_FragCoord.x-gl_FragCoord.y)*.104));gl_FragColor=vec4(mix(vec3(.48,.23,.07),vec3(1.,.72,.34),stripe),1.);}`})
  view.scene.add(caps)
  function clear() {
    caps.children.forEach(child=>child.geometry.dispose())
    caps.clear()
  }
  function update({axis,offset_mm,excludeFasteners}) {
    clear()
    plane.set(axes[axis].clone().negate(),offset_mm+.0013)
    const coordinates=[]
    let contours=0
    for(const item of model.parts) {
      if(item.exempt&&excludeFasteners||!item.node.visible)continue
      for(const mesh of item.meshes) {
        const paths=loops(mesh,plane,axis).sort((first,second)=>Math.abs(THREE.ShapeUtils.area(second))-Math.abs(THREE.ShapeUtils.area(first)))
        const shapes=[]
        for(const path of paths) {
          const container=shapes.findLast(shape=>contains(shape.points,path[0])&&!shape.holes.some(hole=>contains(hole,path[0])))
          if(container)container.holes.push(path)
          else shapes.push({points:path,holes:[]})
        }
        for(const {points,holes} of shapes) {
          const combined=points.concat(...holes)
          const triangles=THREE.ShapeUtils.triangulateShape(points,holes)
          for(const triangle of triangles)for(const idx of triangle) {
            const point=combined[idx],offset=plane.constant+.012
            if(axis==='x')coordinates.push(offset,point.x,point.y)
            else if(axis==='y')coordinates.push(point.y,offset,point.x)
            else coordinates.push(point.x,point.y,offset)
          }
          contours++
        }
      }
    }
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(coordinates,3))
    caps.add(new THREE.Mesh(geometry,hatch))
    return {contours,capTriangles:coordinates.length/9}
  }
  return {plane,update,clear}
}
