import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { vec } from '../spec/bom-schema.js'

export const tau = Math.PI * 2
export const X = [1,0,0], Y = [0,1,0], Z = [0,0,1], origin = [0,0,0]
const normal = vec(Z), cache = new Map()
const mapped = new WeakSet()

function metricUV(geom) {
  const {uv} = geom.attributes, params = geom.parameters
  const scale = (index,width,height) => uv.setXY(index,(uv.getX(index)-.5)*width,(uv.getY(index)-.5)*height)
  switch(geom.type) {
    case 'RoundedBoxGeometry': {
      const {width,height,depth,radius} = params
      const arc = radius*(Math.PI/2-2)
      const faces = [[depth,height],[width,depth],[width,height]]
      for(let index=0;index<uv.count;index++) {
        const [span,rise] = faces[Math.floor(3*index/uv.count)]
        scale(index,span+arc,rise+arc)
      }
      break
    }
    case 'LatheGeometry': {
      const {points,phiLength} = params
      const radius = Math.max(...points.map(point=>point.x))
      const distances = [0]
      for(let index=1;index<points.length;index++) distances.push(distances.at(-1)+points[index].distanceTo(points[index-1]))
      const outer = points.findIndex(point=>point.x===radius)
      const middle = (distances[outer]+distances[outer+1])/2
      for(let index=0;index<uv.count;index++) {
        uv.setXY(index,(uv.getX(index)-.5)*phiLength*radius,distances[index%points.length]-middle)
      }
      break
    }
    case 'CylinderGeometry': {
      const {radialSegments,heightSegments,radiusTop,height,thetaLength} = params
      const sideCount = (radialSegments+1)*(heightSegments+1)
      for(let index=0;index<uv.count;index++) {
        if(index<sideCount) scale(index,thetaLength*radiusTop,height)
        else scale(index,2*radiusTop,2*radiusTop)
      }
      break
    }
    case 'TorusGeometry':
      for(let index=0;index<uv.count;index++) scale(index,params.arc*params.radius,tau*params.tube)
      break
    case 'TubeGeometry': {
      const length = params.path.getLength()
      for(let index=0;index<uv.count;index++) scale(index,length,tau*params.radius)
      break
    }
  }
  if(geom.index && geom.type!=='TubeGeometry') geom.computeTangents()
  mapped.add(geom)
}

function geometry(key, make) {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key)
}
export function mesh(parent, geom, material, pos = origin, axis = Z) {
  if(!mapped.has(geom)) metricUV(geom)
  const body = new THREE.Mesh(geom,material)
  body.position.set(...pos)
  body.quaternion.setFromUnitVectors(normal, vec(axis).normalize())
  body.castShadow = body.receiveShadow = true
  parent.add(body)
  return body
}
export function box(parent, size, bevel, material, pos, axis) {
  return mesh(parent,geometry(`box:${size}:${bevel}`, () => new RoundedBoxGeometry(...size,bevel>.8?3:2,bevel)),material,pos,axis)
}
export function ellipsoid(parent, radii, material, pos, axis) {
  const geom = geometry(`sphere:${radii}`,()=>{
    const sphere = new THREE.SphereGeometry(1,32,20)
    const {uv} = sphere.attributes
    for(let index=0;index<uv.count;index++) {
      uv.setXY(index,(uv.getX(index)-.5)*Math.PI*(radii[0]+radii[2]),(uv.getY(index)-.5)*Math.PI*radii[1])
    }
    return sphere
  })
  const body = mesh(parent,geom,material,pos,axis)
  body.scale.set(...radii)
  return body
}
export function lathe(parent, profile, material, pos, axis, segments = 64) {
  const geom = geometry('lathe:'+profile+':'+segments, () => {
    const points = profile.map(point => new THREE.Vector2(...point))
    return new THREE.LatheGeometry(points,segments).rotateX(Math.PI/2)
  })
  return mesh(parent,geom,material,pos,axis)
}
export function ring(parent, outer, inner, length, material, pos, axis, bevel = .25, segments = outer > 25 ? 112 : 40) {
  const half = length/2, lip = Math.min(bevel, half*.85,(outer-inner)*.42)
  return lathe(parent,[[inner,-half+lip],[inner+lip,-half],[outer-lip,-half],[outer,-half+lip],
    [outer,half-lip],[outer-lip,half],[inner+lip,half],[inner,half-lip],[inner,-half+lip]],material,pos,axis,segments)
}
export function cylinder(parent, radius, length, material, pos, axis, count = radius>12 ? 56 : 28) {
  return mesh(parent,geometry(`cyl:${radius}:${length}:${count}`,() =>
    new THREE.CylinderGeometry(radius,radius,length,count).rotateX(Math.PI/2)),material,pos,axis)
}
export function torus(parent, radius, section, material, pos, axis, arc = tau) {
  return mesh(parent,geometry(`tor:${radius}:${section}:${arc}`,() =>
    new THREE.TorusGeometry(radius,section,10,radius>20 ? 112:40,arc)),material,pos,axis)
}
export function contour(points, radius = 0, path = new THREE.Shape()) {
  for (let index = 0; index < points.length; index++) {
    const mid = vec([...points[index],0])
    const end = step => {
      const other = vec([...points[(index+step+points.length)%points.length],0]).sub(mid)
      return other.setLength(Math.min(other.length()*.49, radius)).add(mid)
    }
    const before = end(-1), after = end(1)
    if (index === 0) path.moveTo(before.x,before.y)
    else path.lineTo(before.x,before.y)
    if (radius) path.quadraticCurveTo(mid.x,mid.y,after.x,after.y)
  }
  path.closePath()
  return path
}
export function circleHole(shape, cx, cy, radius, sides = 0) {
  const path = new THREE.Path()
  if (!sides) path.absarc(cx,cy,radius,0,tau,false)
  else contour(Array.from({length:sides},(_,index)=>[cx+radius*Math.cos(index*tau/sides),cy+radius*Math.sin(index*tau/sides)]),0,path)
  shape.holes.push(path)
}
export function extrude(shape, depth, bevel = .2, curves = 8) {
  return new THREE.ExtrudeGeometry(shape,{depth:depth-2*bevel,bevelEnabled:bevel>0,bevelSegments:3,
    bevelSize:bevel,bevelThickness:bevel,curveSegments:curves}).translate(0,0,-depth/2+bevel)
}
export function plate(parent, outline, holes, depth, radius, bevel, material, pos, axis) {
  const key = `plate:${JSON.stringify([outline,holes,depth,radius,bevel])}`
  return mesh(parent,geometry(key,() => {
    const shape = contour(outline,radius)
    for (const hole of holes) {
      if (Array.isArray(hole[0])) shape.holes.push(contour(hole,radius*.6,new THREE.Path()))
      else circleHole(shape,...hole)
    }
    return extrude(shape,depth,bevel)
  }),material,pos,axis)
}
export function socketHead(parent, radius, length, material, recess, pos = origin, axis = Z) {
  const depth = radius*.67
  const geom = geometry('hex:'+radius,() => {
    const shape = new THREE.Shape()
    shape.absarc(0,0,radius*.94,0,tau)
    circleHole(shape,0,0,radius*.51,6)
    return extrude(shape,depth,radius*.065,14)
  })
  const head = mesh(parent,geom,material,pos,axis)
  cylinder(head,radius*.62,.15,recess,[0,0,-depth*.26],Z,6)
  if (length > 0) {
    cylinder(head,radius*.51,length,material,[0,0,-(length+depth)/2])
    for (let index=0;index<4;index++) torus(head,radius*.5,.075,material,[0,0,-depth/2-length+.3+index*.38])
  }
  return head
}
export function bearing(parent, outer, inner, width, mat, pos = origin, axis = Z) {
  const race = ring(parent,outer,inner,width,mat.steel,pos,axis,.21)
  const face=width/2
  ring(race,outer*1.09,outer*.82,.54,mat.silver,[0,0,face-.08],Z,.09)
  ring(race,outer*.835,inner+.28,.3,mat.titanium,[0,0,face])
  torus(race,outer*.78,.115,mat.black,[0,0,face+.17])
  ring(race,inner+.4,inner,.47,mat.steel,[0,0,face],Z,.06)
  return race
}
export function cable(parent, points, radius, material, segments = 36, sides = 8) {
  const path = new THREE.CatmullRomCurve3(points.map(point => vec(point)))
  const body = mesh(parent,new THREE.TubeGeometry(path,segments,radius,sides,false),material)
  body.userData.curve = true
  return body
}
export function updateCable(body, points, stations) {
  const {path,tubularSegments,radialSegments,radius} = body.geometry.parameters
  if (points) {
    path.points = points
    path.arcLengthDivisions = Math.max(32,tubularSegments*2)
    path.updateArcLengths()
  }
  const frames = stations ? null:path.computeFrenetFrames(tubularSegments,false)
  const {position,normal:normals,uv} = body.geometry.attributes
  const length = path.getLength()
  const offset = new THREE.Vector3(), axis = vec(Z)
  let vertex = 0
  for (let row=0; row<=tubularSegments; row++) {
    const fraction = stations ? Math.min(1,stations[row]/length):row/tubularSegments
    const center = stations ? path.getPoint(fraction):path.getPointAt(fraction)
    const radial = stations ? path.getTangent(fraction).cross(axis):frames.normals[row]
    const binormal = stations ? axis:frames.binormals[row]
    for (let side=0; side<=radialSegments; side++) {
      const angle = side/radialSegments*tau
      offset.copy(radial).multiplyScalar(-Math.cos(angle)).addScaledVector(binormal,Math.sin(angle))
      normals.setXYZ(vertex,offset.x,offset.y,offset.z)
      uv.setX(vertex,(fraction-.5)*length)
      offset.multiplyScalar(radius).add(center)
      position.setXYZ(vertex++,offset.x,offset.y,offset.z)
    }
  }
  position.needsUpdate = normals.needsUpdate = uv.needsUpdate = true
  body.geometry.boundingBox = null
  body.geometry.computeBoundingSphere()
}
