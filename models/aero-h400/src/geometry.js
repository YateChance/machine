import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { applyMetricBoxUV0, applyPrincipalAxisUV0 } from '../templates/check-metric-uv.mjs'
import { add, align, at, identity, length, mul, rx, rz, sub, tau, unit } from './kin.js'

export const origin = [0,0,0]
export const axes = {x:[1,0,0],y:[0,1,0],z:[0,0,1]}
const turn = {x:rz(-Math.PI/2),y:identity,z:rx(Math.PI/2)}
const extrudeTurn = {x:[0,Math.SQRT1_2,0,Math.SQRT1_2],y:rx(-Math.PI/2),z:identity}
export const circle = (radius, count = 40, offset = 0) => Array.from({length:count},(_,index)=>{
  const angle = offset+index*tau/count
  return [Math.cos(angle)*radius,Math.sin(angle)*radius]
})
export const hole = (horizontal, vertical, radius, segments = 24) => circle(radius,segments).map(point=>add(point,[horizontal,vertical]))
export const around = (count, callback, offset = 0) => Array.from({length:count},(_,index)=>callback(offset+tau*index/count,index))
export const along = (from,to,ratio) => add(from,mul(sub(to,from),ratio))
export const step = (start,end,vector) => [start,end,...vector]
export const spread = (horizontal = 0, vertical = 0, depth = 0) => [[.43,.94,horizontal,vertical,depth]]
export const sample = (source, state) => typeof source === 'function' ? source(state) : source

function section(vertices, indices) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function revolved(profile, count = 40) {
  const vertices = [], indices = []
  for (const [row, [radius, height]] of profile.entries()) {
    const [nextRadius, nextHeight] = profile[(row+1)%profile.length]
    if (!radius && !nextRadius) continue
    const start = vertices.length/3
    around(count,(angle,index)=>{
      const cosine = Math.cos(angle), sine = -Math.sin(angle)
      vertices.push(radius*cosine,height,radius*sine,nextRadius*cosine,nextHeight,nextRadius*sine)
      const here = start+index*2, next = start+((index+1)%count)*2
      if (radius) indices.push(here,next,here+1)
      if (nextRadius) indices.push(next,next+1,here+1)
    })
  }
  return section(vertices,indices)
}

export function loft(stations, reverse = false) {
  const count = stations[0].length, vertices = stations.flat(2), indices = []
  for (let row=1;row<stations.length;row++) for (let index=0;index<count;index++) {
    const start = (row-1)*count+index, next = (row-1)*count+(index+1)%count
    indices.push(start,next,start+count,next,next+count,start+count)
  }
  for (let index=2;index<count;index++) {
    const last = count*(stations.length-1)
    indices.push(0,index,index-1,last,last+index-1,last+index)
  }
  if (reverse) indices.reverse()
  return section(vertices,indices)
}

export function plateGeometry(outline, holes, depth, edge = 0) {
  const path = points=>points.map(point=>new THREE.Vector2(...point))
  const profile = new THREE.Shape(path(outline))
  for (const points of holes) profile.holes.push(new THREE.Path(path(points)))
  return new THREE.ExtrudeGeometry(profile,{depth:depth-2*edge,bevelEnabled:!!edge,bevelThickness:edge,bevelSize:edge,bevelSegments:1,steps:1}).translate(0,0,edge-depth/2)
}

const tiles = {pearl:120,carbon:82,titanium:110,gold:135,heat:380,rubber:95}
export function createFactory(model, materials) {
  const numbers = new Map(), palette = new Map()
  function material(name) {
    if (materials?.[name]) return materials[name]
    if (!palette.has(name)) palette.set(name,new THREE.MeshStandardMaterial({name}))
    return palette.get(name)
  }
  function factory(system, prefix) {
    return function part(id, name, finish, path = [], pose = at(origin), options = {}) {
      if (model.registry.has(id)) throw Error(`Duplicate part ${id}`)
      const object = new THREE.Group(), frame = new THREE.Group()
      object.name = id
      frame.name = name
      object.add(frame)
      model.root.add(object)
      const key = `${prefix}-${name}-${options.variant??''}`
      if (!numbers.has(key)) numbers.set(key,`H4-${prefix}-${String(numbers.size+1).padStart(3,'0')}`)
      const record = {instanceId:id,id,partNumber:numbers.get(key),subassemblyId:system,name,material:finish,object,frame,
        path,pose,datum:'Y+ / 主轴中心',blockedBy:[],drives:[],mates:[],...options}
      model.parts.push(record)
      model.registry.set(id,record)
      const builder = {
        record,
        mesh(geometry, position = origin, rotation = identity, surface = finish, grain = null) {
          const tile = tiles[surface] ?? 120
          const normal = geometry.getAttribute('normal')
          let metric
          if (grain || ['carbon','titanium','heat'].includes(surface)) {
            metric = applyPrincipalAxisUV0(geometry,{tileMm:tile,grainAxis:grain??axes.z})
          } else {
            const smooth = geometry.index ? geometry.toNonIndexed() : geometry.clone()
            metric = applyMetricBoxUV0(smooth,tile)
            if (normal) metric.setAttribute('normal',(geometry.index?geometry.toNonIndexed():geometry).attributes.normal)
          }
          const mesh = new THREE.Mesh(metric,material(surface))
          mesh.name = `${id}:${frame.children.length}`
          mesh.userData = {instanceId:id,surface,tileMm:tile}
          mesh.position.fromArray(position)
          mesh.quaternion.fromArray(rotation)
          mesh.castShadow = mesh.receiveShadow = true
          frame.add(mesh)
          return mesh
        },
        box(size, center = origin, radius = 0, surface = finish, rotation = identity) {
          const shape = radius ? new RoundedBoxGeometry(...size,1,radius) : new THREE.BoxGeometry(...size)
          return this.mesh(shape,center,rotation,surface)
        },
        lathe(profile, center = origin, axis = 'y', surface = finish, segments = 40) {
          return this.mesh(revolved(profile,segments),center,typeof axis === 'string'?turn[axis]:axis,surface,axes.y)
        },
        tube(outer, inner, height, center = origin, axis = 'y', surface = finish, segments = 32, bevel = 0) {
          const half = height/2
          const profile = bevel ? [[inner,-half],[outer-bevel,-half],[outer,bevel-half],[outer,half-bevel],[outer-bevel,half],[inner,half]] : [[inner,-half],[outer,-half],[outer,half],[inner,half]]
          const mesh = this.lathe(profile,center,axis,surface,segments)
          mesh.userData.turning = {axis:'y',outer,inner}
          return mesh
        },
        rod(from,to,radius,surface = finish,segments = 16,bore = 0) {
          return this.tube(radius,bore,length(sub(to,from)),along(from,to,.5),align(axes.y,sub(to,from)),surface,segments)
        },
        beam(from,to,width,depth,surface = finish, edge = 0) {
          return this.box([width,length(sub(to,from)),depth],along(from,to,.5),edge,surface,align(axes.y,sub(to,from)))
        },
        ball(radius,center = origin,surface = finish,segments = 16) {
          return this.mesh(new THREE.SphereGeometry(radius,segments,segments/2),center,identity,surface)
        },
        plate(outline,holes,thickness,center = origin,axis = 'z',surface = finish,edge = 0) {
          return this.mesh(plateGeometry(outline,holes,thickness,edge),center,typeof axis === 'string'?extrudeTurn[axis]:axis,surface)
        },
        pipe(points,radius,surface = finish,segments = 24,sides = 10) {
          const curve = new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)))
          const geometry = new THREE.TubeGeometry(curve,segments,radius,sides,false)
          const indices = Array.from(geometry.index.array)
          for (let index=2;index<sides;index++) {
            const last = segments*(sides+1)
            indices.push(0,index,index-1,last,last+index-1,last+index)
          }
          geometry.setIndex(indices)
          return this.mesh(geometry,origin,identity,surface,unit(sub(points.at(-1),points[0])))
        }
      }
      return builder
    }
  }
  return factory
}

export function coaxial(model, host, pin, pinMesh, boreRadius, pinRadius, insertionDepth, axis, withdrawalSign = 1) {
  const mate = {host,pin,pinMesh,boreRadius,pinRadius,insertionDepth,axisLocal:axis,withdrawalSign}
  model.registry.get(host).mates.push({type:'Cylindrical',other:pin,axis,boreRadius,pinRadius,insertionDepth})
  model.coaxialInsertPairs.push(mate)
}
