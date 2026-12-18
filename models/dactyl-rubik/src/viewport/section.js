import * as THREE from 'three'

const excluded = new Set(['fastener','pin','bearing','clip','screw','pulley','tendon','link','spring','actuator','electronics','harness'])
export const mayCut = (part,config) => config.enabled && (!config.excludeFasteners || !excluded.has(part.meta.category))

function cutLoops(mesh,plane,axis) {
  const geom = mesh.geometry, pos = geom.attributes.position, indices = geom.index?.array
  const matrix = mesh.matrixWorld, near = new THREE.Plane().copy(plane).applyMatrix4(matrix.clone().invert())
  if(!geom.boundingBox) geom.computeBoundingBox()
  if(!near.intersectsBox(geom.boundingBox)) return []
  const count = indices?.length ?? pos.count
  const vertices = [new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]
  const distances = [0,0,0], adjacency = new Map()
  const locate = point => {
    point.applyMatrix4(matrix)
    const flat = new THREE.Vector2(point.getComponent((axis+1)%3),point.getComponent((axis+2)%3))
    const key = Math.round(flat.x*1e4)+','+Math.round(flat.y*1e4)
    if (!adjacency.has(key)) adjacency.set(key,{flat,links:new Set()})
    return adjacency.get(key)
  }
  for(let offset=0;offset<count;offset+=3) {
    let mask=0
    for(let corner=0;corner<3;corner++) {
      const ref=offset+corner
      vertices[corner].fromBufferAttribute(pos,indices ? indices[ref]:ref)
      distances[corner]=near.distanceToPoint(vertices[corner])
      if(distances[corner]>0) mask|=1<<corner
    }
    if(mask===0 || mask===7) continue
    const ends=[]
    for(let edge=0;edge<3;edge++) {
      const next=(edge+1)%3, start=distances[edge], stop=distances[next]
      if((start>0)===(stop>0)) continue
      ends.push(locate(vertices[edge].clone().lerp(vertices[next],start/(start-stop))))
    }
    if (ends[0]===ends[1]) continue
    ends[0].links.add(ends[1]); ends[1].links.add(ends[0])
  }
  const loops=[]
  for(const point of adjacency.values()) {
    if(!point.links.size) continue
    const loop=[]
    let current=point
    while(current.links.size) {
      const next=current.links.values().next().value
      loop.push(current.flat)
      current.links.delete(next); next.links.delete(current)
      current=next
      if (current===point) break
    }
    if(loop.length>=3 && current===point) loops.push(loop)
  }
  return loops
}

function inside(point,loop) {
  let result=false, previous=loop.at(-1)
  for(const vertex of loop) {
    if((vertex.y>point.y)!==(previous.y>point.y) && point.x<(previous.x-vertex.x)*(point.y-vertex.y)/(previous.y-vertex.y)+vertex.x) result=!result
    previous=vertex
  }
  return result
}

export class Section {
  plane = new THREE.Plane()
  config = {enabled:false,axis:'z',offset_mm:0,excludeFasteners:true}
  material = new THREE.ShaderMaterial({side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`void main(){float hatch=smoothstep(.69,.74,fract((gl_FragCoord.x+gl_FragCoord.y)*.098));
      gl_FragColor=vec4(mix(vec3(1.,.68,.27),vec3(.53,.23,.075),hatch),1.);}`})
  constructor(view){ this.view=view }
  set(options) {
    Object.assign(this.config,options)
    if(this.cap) {this.cap.geometry.dispose();this.view.scene.remove(this.cap);this.cap=null}
    if (!this.config.enabled) return
    const axis='xyz'.indexOf(this.config.axis.toLowerCase())
    this.plane.normal.set(0,0,0).setComponent(axis,-1)
    this.plane.constant=this.config.offset_mm+.00071
    const coordinates=[], point=new THREE.Vector3().setComponent(axis,this.plane.constant)
    this.view.model.bom.root.updateMatrixWorld(true)
    for(const part of this.view.model.bom.parts.values()) {
      if (!part.object.visible || !mayCut(part,this.config)) continue
      for(const mesh of part.surfaces) {
        const loops = cutLoops(mesh,this.plane,axis)
        for(const loop of loops) {
          const depth=loops.filter(other=>other!==loop && inside(loop[0],other)).length
          if(depth%2) continue
          const holes=loops.filter(other=>other!==loop && inside(other[0],loop))
          const triangles = THREE.ShapeUtils.triangulateShape(loop,holes)
          const vertices=[loop,...holes].flat()
          for(const triangle of triangles) for(const index of triangle) {
            const vertex=vertices[index]
            point.setComponent((axis+1)%3,vertex.x).setComponent((axis+2)%3,vertex.y)
            coordinates.push(point.x,point.y,point.z)
          }
        }
      }
    }
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(coordinates,3))
    this.cap=new THREE.Mesh(geometry,this.material)
    this.view.scene.add(this.cap)
  }
}
