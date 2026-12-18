import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ensureOutwardWinding, dropDegenerate, weightedCreasedNormals } from '../templates/kit/hs/normals.js'
import { bishopFrames, multiSectionLoft, naca4Airfoil } from '../templates/kit/hs/surfaces.js'
import { pipeRoute } from '../templates/kit/hs/assembly.js'
import { applyMetricBoxUV0, applyPrincipalAxisUV0 } from '../templates/check-metric-uv.mjs'

export const units = { unitToMm:1, weld:.001, areaPower:1.8 }
export const machinedCrease = name => ({rotor:.85,driveFlange:.85,bell:32,cowl:29,keel:29,frontRocker:2,rearRocker:2,damperFork:4}[name]??10)
export const tau = 2*Math.PI
export const vec = point => new THREE.Vector3(...point)
export const loop = (count, visit) => Array.from({length:count}, (_,index) => visit(index, tau*index/count))
export const circle = (radius, count = 32, height = radius) => loop(count, (index,angle) => [Math.cos(angle)*radius, Math.sin(angle)*height])
const completed = new WeakMap()
export function finish(source, directional = false) {
  if (completed.has(source)) return completed.get(source)
  const clean = ensureOutwardWinding(dropDegenerate(source))
  const mapped = directional ? applyPrincipalAxisUV0(clean,{tileMm:64}) : applyMetricBoxUV0(clean,64)
  const result = weightedCreasedNormals(mapped,{...units, creaseDeg:source.userData.crease ?? 34})
  result.userData = {...mapped.userData, ...source.userData}
  completed.set(source,result)
  return result
}
export function box(width,height,depth,radius=0,segments=1) {
  const shape = radius ? new RoundedBoxGeometry(width,height,depth,segments,Math.min(radius,Math.min(width,height,depth)*.47)) : new THREE.BoxGeometry(width,height,depth)
  if (!radius) shape.userData.flat = true
  return shape
}
export function cylinder(radius,length,axis='y',segments=32,top=radius) {
  const geometry = new THREE.CylinderGeometry(top,radius,length,segments)
  if (axis==='x') geometry.rotateZ(-Math.PI/2)
  if (axis==='z') geometry.rotateX(Math.PI/2)
  return geometry
}
export function turn(profile,axis='x',segments=64) {
  const points = profile.concat([profile[0]]).map(([along,radius]) => new THREE.Vector2(radius,along))
  const shape = new THREE.LatheGeometry(points,segments)
  if (axis==='x') shape.rotateZ(-Math.PI/2)
  if (axis==='z') shape.rotateX(Math.PI/2)
  return shape
}
export function ring(outer,inner,length,axis='x',segments=48,bevel=0) {
  const end = length/2, chamfer = Math.min(bevel,end*.8,(outer-inner)*.4)
  return turn(chamfer ? [[-end,inner],[-end,outer-chamfer],[-end+chamfer,outer],[end-chamfer,outer],[end,outer-chamfer],[end,inner]] : [[-end,inner],[-end,outer],[end,outer],[end,inner]],axis,segments)
}
export function extrude(points,depth,bevel=0) {
  const shape = new THREE.Shape(points.map(point => new THREE.Vector2(...point)))
  const geo = new THREE.ExtrudeGeometry(shape,{depth:depth-2*bevel,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,steps:1})
  if (!bevel) geo.userData.flat = true
  return geo.translate(0,0,-depth/2+bevel)
}
export function roundedProfile(width,height,radius,centerX=0,centerY=0,steps=5) {
  const halfWidth=width/2, halfHeight=height/2
  const round = Math.min(radius, halfWidth*.998,halfHeight*.998)
  return loop(4,(index,angle) => loop(steps+1, step => {
    const theta=angle+step*Math.PI/2/steps
    return [centerX+(index===0||index===3?1:-1)*(halfWidth-round)+Math.cos(theta)*round,
      centerY+(index<2?1:-1)*(halfHeight-round)+Math.sin(theta)*round]
  })).flat()
}
export function loftZ(sections) {
  return multiSectionLoft(sections.map(([depth,profile2D]) => ({point:vec([0,0,depth]),profile2D})), {initialNormal:vec([1,0,0]),...units})
}
export function skin(rings,closed=false) {
  const positions = []
  const triangle = (first,second,third) => positions.push(...first,...second,...third)
  const size=rings[0].length
  for (let row=0;row<rings.length-(closed?0:1);row++) {
    const front=rings[row],back=rings[(row+1)%rings.length]
    for (let index=0;index<size;index++) {
      const next=(index+1)%size
      triangle(front[index],front[next],back[next]); triangle(front[index],back[next],back[index])
    }
  }
  if (!closed) for (const [row,reverse] of [[rings[0],true],[rings.at(-1),false]]) {
    const normal = vec(row[1]).sub(vec(row[0])).cross(vec(row[2]).sub(vec(row[0])))
    const spans = [0,1,2].map(axis => Math.max(...row.map(point=>point[axis]))-Math.min(...row.map(point=>point[axis])))
    const omit = spans.includes(0) ? spans.indexOf(0) : normal.toArray().map(Math.abs).indexOf(Math.max(...normal.toArray().map(Math.abs)))
    const profile = row.map(point=>new THREE.Vector2(...point.filter((value,axis)=>axis!==omit)))
    const winding = THREE.ShapeUtils.area(profile)<0
    for (const indices of THREE.ShapeUtils.triangulateShape(profile,[])) {
      if (winding!==reverse) indices.reverse()
      triangle(...indices.map(index=>row[index]))
    }
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  return ensureOutwardWinding(geometry)
}
export function sweep(points,radius,segments=12,normal=null) {
  const path=points.map(vec)
  const {normals,binormals}=bishopFrames(path,normal ? vec(normal) : null)
  return skin(path.map((point,index) => {
    const profile=typeof radius==='function'?radius(index):circle(radius,segments)
    return profile.map(([across,up]) => point.clone().addScaledVector(normals[index],across).addScaledVector(binormals[index],up).toArray())
  }))
}
export function curve(controls,radius,divisions=24,segments=12,normal=null) {
  return sweep(new THREE.CatmullRomCurve3(controls.map(vec)).getPoints(divisions).map(point=>point.toArray()),radius,segments,normal)
}
export function route(start,end,guides,radius,leadLength,bendRadius=radius*4) {
  const first = {pos:start[0],dir:start[1]},last = {pos:end[0],dir:end[1]}
  const shape=pipeRoute({start:first,end:last,guides,radius,bendRadius,leadLength,radialSegments:16,arcSegments:10,...units})
  if (shape.userData.pipeDiagnostics.bendViolation) throw Error(`Tight bend: ${JSON.stringify(shape.userData.pipeDiagnostics)}`)
  return shape
}
export function aeroSection(chord) {
  return naca4Airfoil('0030',14,chord).map(([along,up]) => [along-.25*chord,up])
}
export function beam(start,end,radius,segments=16) {
  const delta=vec(end).sub(vec(start))
  const quat=new THREE.Quaternion().setFromUnitVectors(vec([0,1,0]),delta.clone().normalize())
  return cylinder(radius,delta.length(),'y',segments).applyQuaternion(quat).translate(...vec(start).lerp(vec(end),.5).toArray())
}
