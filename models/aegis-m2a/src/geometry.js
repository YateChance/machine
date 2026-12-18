import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { applyMetricBoxUV0, applyPrincipalAxisUV0 } from '../templates/check-metric-uv.mjs'
import { families } from './finish.js'
import { TAU } from './kin.js'

export const armor = 0, dark = 1, steel = 2, bronze = 3, hot = 4, rubber = 5
export const zeros = [0, 0, 0]
const halfPi = Math.PI / 2
export const axisPoint = (axis, axial, across, up) => axis === 'x' ? [axial, up, across] : axis === 'y' ? [across, axial, up] : [across, up, axial]
export function materials() {
  return families.map((name, index) => {
    const surface = new THREE.MeshPhysicalMaterial({ name, vertexColors: true, color: 0xffffff,
      metalness: 1, roughness: 1, clearcoat: [.13, .12, .52, .31, .2, 0][index],
      clearcoatRoughness: [.62, .5, .4, .36, .4, .7][index], envMapIntensity: 1.1,
      normalScale: new THREE.Vector2(1.1, 1.1), side: THREE.DoubleSide })
    surface.userData.family = index
    surface.color.setScalar([.73,.79,.74,.9,.82,.58][index])
    surface.roughness = [1.25,1.14,1.16,1.07,1.12,1.06][index]
    surface.onBeforeCompile = agedSurface
    return surface
  })
}

export function agedSurface(shader) {
  shader.vertexShader='varying vec3 processPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    processPoint=position;`)
  shader.fragmentShader=`varying vec3 processPoint;
    float steelHash(vec3 pos){
      pos=fract(pos*vec3(.1031,.1030,.0973));
      pos+=dot(pos,pos.zyx+33.33);
      return fract((pos.x+pos.y)*pos.z);
    }
    float steelNoise(vec3 pos){
      vec3 cell=floor(pos), part=fract(pos);
      part=part*part*(3.-2.*part);
      return mix(mix(mix(steelHash(cell),steelHash(cell+vec3(1,0,0)),part.x),
        mix(steelHash(cell+vec3(0,1,0)),steelHash(cell+vec3(1,1,0)),part.x),part.y),
        mix(mix(steelHash(cell+vec3(0,0,1)),steelHash(cell+vec3(1,0,1)),part.x),
        mix(steelHash(cell+vec3(0,1,1)),steelHash(cell+vec3(1,1,1)),part.x),part.y),part.z);
    }
  `+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    float patchTone=steelNoise(processPoint*.006)*.52+steelNoise(processPoint*.023)*.3+steelNoise(processPoint*.094)*.18;
    float pore=steelNoise(processPoint*.58);
    float abrasion=steelNoise(processPoint*vec3(.073,.102,.005));
    diffuseColor.rgb*=.62+.55*patchTone+.15*pore;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.32,1.13,.98),smoothstep(.55,.76,patchTone));
    diffuseColor.rgb*=.86+.27*abrasion;
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.24*(patchTone-.45)+.16*(pore-.42),.16,.94);`)
}

export function rect(width, height, cut = 0, centerX = 0, centerY = 0) {
  const right = width / 2, top = height / 2, chamfer = Math.min(cut, right * .98, top * .98)
  const polygon = !cut ? [[-right,-top],[right,-top],[right,top],[-right,top]] :
    [[-right+chamfer,-top],[right-chamfer,-top],[right,-top+chamfer],[right,top-chamfer],
      [right-chamfer,top],[-right+chamfer,top],[-right,top-chamfer],[-right,-top+chamfer]]
  return polygon.map(([across, up]) => [across + centerX, up + centerY])
}
export const circle = (across, up, radius, count = 48) => Array.from({ length: count }, (_, index) => [
  across + radius * Math.cos(TAU * index / count), up + radius * Math.sin(TAU * index / count)])
export function teeth(count, root, tip, phase = 0, width = .22) {
  return Array.from({ length: count }, (_, index) => [[-.5,root],[-width,root],[-width*.52,tip],[width*.52,tip],[width,root]].map(([shift, radius]) => {
    const angle = TAU * (index + shift) / count + phase
    return [radius * Math.cos(angle), radius * Math.sin(angle)]
  })).flat()
}

function contour(points, hole = false) {
  const outline = hole ? new THREE.Path() : new THREE.Shape()
  outline.moveTo(...points[0])
  for (let index = 1; index < points.length; index++) outline.lineTo(...points[index])
  outline.closePath()
  return outline
}
function extrude(axis, points, depth, holes, bevel) {
  const outline = contour(points)
  for (const hole of holes) outline.holes.push(contour(hole, true))
  const solid = new THREE.ExtrudeGeometry(outline, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0,
    bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 1 })
  solid.translate(0, 0, bevel - depth / 2)
  if (axis === 'x') solid.rotateY(-halfPi)
  if (axis === 'y') solid.rotateX(halfPi)
  return solid
}
function lathe(axis, profile, segments) {
  const shape = profile.map(([radius, axial]) => new THREE.Vector2(radius, axial))
  shape.push(shape[0].clone())
  const solid = new THREE.LatheGeometry(shape, segments).toNonIndexed()
  solid.computeVertexNormals()
  const {position,normal}=solid.attributes
  for (let index=0;index<position.count;index++) {
    const pointX=position.getX(index), pointZ=position.getZ(index), distance=Math.hypot(pointX,pointZ)
    if (!distance) continue
    const radial=Math.sign(pointX*normal.getX(index)+pointZ*normal.getZ(index))*Math.hypot(normal.getX(index),normal.getZ(index))
    normal.setXYZ(index,pointX*radial/distance,normal.getY(index),pointZ*radial/distance)
  }
  if (axis === 'x') solid.rotateZ(-halfPi)
  if (axis === 'z') solid.rotateX(halfPi)
  return solid
}
function ringProfile(radius, length, bore, bevel) {
  const half = length / 2, lip = Math.min(half * .9, (radius - bore) * .44, bevel)
  return lip ? [[bore,-half],[radius-lip,-half],[radius,-half+lip],[radius,half-lip],[radius-lip,half],[bore,half]]
    : [[bore,-half],[radius,-half],[radius,half],[bore,half]]
}

function metric(solid, material) {
  const geometry = solid.index ? solid.toNonIndexed() : solid
  if (material === steel || material === bronze) return applyPrincipalAxisUV0(geometry, { tileMm: 256, grainAxis: [0,0,1] })
  const normals = geometry.attributes.normal.clone()
  const result = applyMetricBoxUV0(geometry, 256)
  result.setAttribute('normal', normals)
  return result
}
function tintGeometry(geometry, shade) {
  const count = geometry.attributes.position.count, colors = new Float32Array(count * 3)
  if (Array.isArray(shade)) {
    for (let index = 0; index < count; index++) colors.set(shade, index * 3)
  } else colors.fill(shade)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

export function sculpt(part, surfaces) {
  const piles = new Map()
  function add(solid, material, position = zeros, shade = 1, rotation, turning) {
    const family = material ?? part.family
    if (rotation) solid.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)))
    const geometry = tintGeometry(metric(solid, family), shade)
    if (turning || part.separateSolids) {
      const mesh = new THREE.Mesh(geometry, surfaces[family])
      if (turning) mesh.userData.turning = turning
      mesh.position.set(...position)
      part.frame.add(mesh)
      return mesh
    }
    geometry.translate(...position)
    if (!piles.has(family)) piles.set(family, [])
    piles.get(family).push(geometry)
  }
  const body = {
    part,
    box(size, at = zeros, material, cut = 0, bevel = 0, shade = 1, rotation) {
      const solid = cut || bevel ? extrude('y', rect(size[0], size[2], cut), size[1], [], bevel) : new THREE.BoxGeometry(...size)
      add(solid, material, at, shade, rotation)
    },
    plate(axis, polygon, depth, at = zeros, material, holes = [], bevel = 0, shade = 1, rotation) {
      add(extrude(axis, polygon, depth, holes, bevel), material, at, shade, rotation)
    },
    sweptPlate(section, width, sweep, at = zeros, material, bevel = 0, shade = 1) {
      const blank = extrude('x', section, width, [], bevel)
      blank.applyMatrix4(new THREE.Matrix4().makeShear(0,sweep,0,0,0,0))
      add(blank,material,at,shade)
    },
    turn(axis, profile, at, material, segments = 48, shade = 1) {
      add(lathe(axis, profile, segments), material, at, shade)
    },
    cyl(axis, radius, length, at = zeros, material, bore = 0, bevel = 0, segments = 40, shade = 1, rotation) {
      add(lathe(axis, ringProfile(radius, length, bore, bevel), segments), material, at, shade, rotation)
    },
    journal(axis, radius, length, at = zeros, material, segments = 48) {
      return add(lathe(axis, ringProfile(radius, length, 0, .6), segments), material, at, 1, null, { axis, outer: radius })
    },
    ball(radius, at = zeros, material) {
      add(new THREE.SphereGeometry(radius, 20, 14), material, at)
    },
    hose(points, radius, material, shade = 1, segments = 24) {
      const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)))
      const shape = contour(circle(0, 0, radius, 10))
      add(new THREE.ExtrudeGeometry(shape, { steps: segments, bevelEnabled: false, extrudePath: curve }), material, zeros, shade)
    },
    bolts(axis, count, radius, boltRadius, depth, at, material = steel, offset = 0, shade = .86) {
      for (let index = 0; index < count; index++) {
        const angle = offset + TAU * index / count
        const center = axisPoint(axis, 0, radius * Math.cos(angle), radius * Math.sin(angle)).map((value, coord) => value + at[coord])
        body.cyl(axis, boltRadius, depth, center, material, 0, Math.min(1.5, depth / 4), 6, shade)
      }
    },
    finish() {
      for (const [family, geometries] of piles) {
        const geometry = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries)
        part.frame.add(new THREE.Mesh(geometry, surfaces[family]))
      }
      const size = new THREE.Box3()
      let volume = 0
      const first = new THREE.Vector3(), second = new THREE.Vector3(), third = new THREE.Vector3()
      for (const mesh of part.frame.children) {
        mesh.name = `${part.instanceId} · ${mesh.material.name}`
        mesh.userData.instanceId = part.instanceId
        mesh.castShadow = mesh.receiveShadow = true
        mesh.geometry.computeBoundingBox()
        size.union(mesh.geometry.boundingBox.clone().translate(mesh.position))
        const position = mesh.geometry.attributes.position
        for (let index = 0; index < position.count; index += 3) {
          first.fromBufferAttribute(position, index)
          second.fromBufferAttribute(position, index + 1)
          third.fromBufferAttribute(position, index + 2)
          volume += first.dot(second.cross(third)) / 6
        }
      }
      part.dimensions = size.getSize(new THREE.Vector3()).toArray().map(value => Math.round(value * 100) / 100)
      part.massKg = Math.round(Math.abs(volume) * [6.2, 7.8, 7.85, 8.35, 7.6, 1.2][part.family] / 10000) / 100
      piles.clear()
    }
  }
  return body
}
