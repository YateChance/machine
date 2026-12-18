import * as THREE from 'three'
import { createClayMaterial, createMatCapMaterial, createZebraMaterial } from '../templates/kit/diag/shaders.js'

export function batchModel(model) {
  const pools = [], inverse = new THREE.Matrix4(), local = new THREE.Matrix4()
  for (const prop of model.props.values()) {
    const groups = new Map()
    prop.root.traverse(mesh => {
      if (!mesh.isMesh || mesh.material.transparent) return
      const key = `${mesh.geometry.id}.${mesh.material.name}`
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(mesh)
    })
    for (const group of groups.values()) {
      if (group.length < 2) continue
      const first = group[0], batch = new THREE.InstancedMesh(first.geometry, first.material, group.length)
      batch.userData = { propId: prop.id, instances: group.map(mesh => mesh.name), material: first.material.name, displayBatch: true }
      batch.name = `${first.name} × ${group.length}`
      batch.castShadow = batch.receiveShadow = true
      batch.frustumCulled = false
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      prop.root.add(batch)
      for (const mesh of group) mesh.layers.set(1)
      pools.push({ prop, group, batch })
    }
  }
  model.syncBatches = (changed = true) => {
    for (const { group, batch, prop } of pools) {
      if (!prop.root.visible) continue
      if (!changed && group.every(mesh => mesh.userData.batchedVisible === (mesh.visible && mesh.parent.visible && mesh.parent.parent.visible))) continue
      inverse.copy(prop.root.matrixWorld).invert()
      for (let index = 0; index < group.length; index++) {
        const mesh = group[index]
        mesh.userData.batchedVisible = mesh.visible && mesh.parent.visible && mesh.parent.parent.visible
        if (mesh.userData.batchedVisible) local.multiplyMatrices(inverse, mesh.matrixWorld)
        else local.makeScale(0, 0, 0)
        batch.setMatrixAt(index, local)
      }
      batch.instanceMatrix.needsUpdate = true
      batch.boundingSphere = null
    }
  }
  model.syncBatches()
}

function textureNoise() {
  let seed = 3047
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const size = 512, data = new Uint8Array(size * size * 4)
  for (let index = 0; index < data.length; index += 4) {
    data[index] = random() * 255
    data[index + 1] = random() * 255
    data[index + 2] = 0
    data[index + 3] = 255
  }
  for (let scratch = 0; scratch < 390; scratch++) {
    const theta = random() * Math.PI, left = size * random(), top = size * random()
    const length = 3 + random() ** 7 * 267, brightness = 45 + random() * 185
    for (let step = 0; step < length; step += .3) {
      const across = left + step * Math.cos(theta), down = top + step * Math.sin(theta)
      const gain = Math.sin(Math.PI * step / length) * brightness
      for (const col of [Math.floor(across), Math.ceil(across)]) for (const row of [Math.floor(down), Math.ceil(down)]) {
        const weight = Math.max(0, 1 - Math.hypot(col - across, row - down))
        const offset = ((col & 511) + size * (row & 511)) * 4 + 2
        data[offset] = Math.max(data[offset], gain * weight)
      }
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

const surfaceVertex = `
attribute vec3 edgeSpan;
attribute vec3 edgeHigh;
varying vec3 vEdge;
varying vec3 vHigh;
varying vec3 vRest;
varying vec3 vGrain;
`
const surfaceFragment = `
varying vec3 vEdge;
varying vec3 vHigh;
varying vec3 vRest;
varying vec3 vGrain;
uniform sampler2D pattern;
uniform float weather;
float edgeDistance() {
  vec3 dist = min(vEdge, vHigh);
  return min(max(dist.x,dist.y),min(max(dist.y,dist.z),max(dist.z,dist.x)));
}
float surfaceNoise(vec3 coord, vec3 weight) {
  return dot(weight, vec3(texture2D(pattern,coord.yz).r,texture2D(pattern,coord.xz).r,texture2D(pattern,coord.xy).r));
}
`

const patina = `
vec3 dominant = pow(abs(normalize(vGrain)),vec3(5.0));
dominant /= max(0.0001, dot(dominant,vec3(1.0)));
vec3 p0 = vRest / 342.;
float cloud = surfaceNoise(p0 * .023, dominant) - .5;
float grain = surfaceNoise(p0 * .175, dominant) - .5;
float mottled = cloud * .65 + grain * .6 + (surfaceNoise(p0 * .068, dominant)-.5)*.7;
float streaks = surfaceNoise(p0 * vec3(.28,.017,.28),dominant) - .5;
float chips = surfaceNoise(p0 * .44, dominant) - .5;
float fine = surfaceNoise(p0*5.6,dominant)-.5;
float scratch = dot(dominant,vec3(texture2D(pattern,p0.yz*2.52).b,texture2D(pattern,p0.xz*2.52).b,texture2D(pattern,p0.xy*2.52).b));
float sd = edgeDistance();
float edgeMark = 1.0 - smoothstep(.25,3.4+grain*4.,sd);
float flakes = smoothstep(.39,.58,mottled*.25+chips*.42+fine*.23+edgeMark*.4+streaks*.12);
float oxide = smoothstep(.29,.46,grain*.35+chips*.27-mottled*.46+edgeMark*.21);
vec3 worn = mix(vec3(.087,.045,.024),vec3(.38,.36,.31),clamp(.45+grain+.12*edgeMark,0.,1.));
diffuseColor.rgb *= max(.35,1.+weather*(.25*mottled+.13*streaks+.17*chips+.32*fine));
diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.096,.049,.026),clamp(oxide*.64*weather,0.,.85));
diffuseColor.rgb = mix(diffuseColor.rgb,worn,clamp(weather*(flakes*.76+scratch*.56+edgeMark*.033),0.,.88));
roughnessFactor = clamp(roughnessFactor + (mottled * .15 + chips * .19 - scratch * .42 + oxide * .16 + fine*.25) * weather,.17,.95);
metalnessFactor = mix(metalnessFactor,.81,flakes * weather);
`

export async function finishMaterials(model, images) {
  const maps = {}, loader = new THREE.TextureLoader(), pattern = textureNoise()
  await Promise.all(Object.entries(images).map(async ([name, url]) => {
    const map = await loader.loadAsync(url)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.anisotropy = 4
    if (name.endsWith('basecolor')) map.colorSpace = THREE.SRGBColorSpace
    map.repeat.setScalar(150 / ({ braid:35, oak:520, linen:130, cast:80 }[name.split('.')[0]] ?? 150))
    maps[name] = map
  }))
  const shapes = new Set()
  model.root.traverse(mesh => {
    if (!mesh.isMesh || shapes.has(mesh.geometry)) return
    shapes.add(mesh.geometry)
    const { position } = mesh.geometry.attributes
    const { min, max } = mesh.geometry.boundingBox
    const edge = new Float32Array(position.count * 3), high = new Float32Array(position.count * 3)
    for (let index = 0; index < position.count; index++) {
      edge[3 * index] = position.getX(index) - min.x
      edge[3 * index + 1] = position.getY(index) - min.y
      edge[3 * index + 2] = position.getZ(index) - min.z
      high[3 * index] = max.x - position.getX(index)
      high[3 * index + 1] = max.y - position.getY(index)
      high[3 * index + 2] = max.z - position.getZ(index)
    }
    mesh.geometry.setAttribute('edgeSpan', new THREE.BufferAttribute(edge, 3))
    mesh.geometry.setAttribute('edgeHigh', new THREE.BufferAttribute(high, 3))
  })
  for (const [name, material] of Object.entries(model.palette)) {
    if (name === 'neon') {
      material.onBeforeCompile = shader => {
        shader.vertexShader = 'varying float vTube;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTube = position.x;')
        shader.fragmentShader = 'varying float vTube;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
          float transition = smoothstep(-103.,131.,vTube);
          totalEmissiveRadiance = mix(vec3(.044,2.45,3.25),vec3(3.8,1.64,.47),transition);
          diffuseColor.rgb = totalEmissiveRadiance*.11;
        `)
      }
      continue
    }
    const organic = /^oak/.test(name) ? 'oak' : /^(canvas|lining|velvet)$/.test(name) ? 'linen' : name === 'hemp' ? 'braid' : null
    if (!organic && (material.transparent || material.emissiveIntensity || material.metalness < .29)) continue
    const family = organic ?? (name === 'braid' ? 'braid' : /^(gilt|brass|antique)$/.test(name) ? 'brass' : /^(tin|steel|can|polished|copper|zinc|nail)$/.test(name) ? 'steel' : /^(iron|cast|gunmetal|rim|blackened|forged)/.test(name) ? 'cast' : 'enamel')
    material.map = maps[`${family}.basecolor`]
    material.normalMap = maps[`${family}.normal`]
    material.roughnessMap = material.metalnessMap = material.aoMap = maps[`${family}.orm`]
    material.normalScale.setScalar(({cast:1.45, braid:.92, oak:2.4, linen:.95})[family] ?? 1.55)
    material.color.multiplyScalar(1 / .48)
    material.roughness /= { steel: .38, cast: .53, enamel: .48, braid: .56, oak:.59, linen:.85, brass:.4 }[family]
    material.metalness /= { steel: .82, cast: .7, enamel: .48, braid: .68, brass:.81 }[family] ?? 1
    const wear = /^(polished|can|brass|copper|steel)$/.test(name) ? .24 : /blue|cabinet|olive|cast|rim/.test(name) ? .86 : .59
    material.userData.family = family
    if (organic) {
      const shift = (Object.keys(model.palette).indexOf(name) * .3157) % 1
      material.onBeforeCompile = shader => {
        shader.uniforms.pattern = { value: pattern }
        shader.uniforms.grainShift = { value: shift }
        shader.vertexShader = surfaceVertex + 'uniform float grainShift;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          vRest=position; vEdge=edgeSpan; vHigh=edgeHigh; vGrain=normal;
          vec2 jitter = vec2(grainShift*.37,grainShift);
          #ifdef USE_INSTANCING
            jitter += fract(vec2(.213,.347) * float(gl_InstanceID));
          #endif
          vMapUv += jitter; vNormalMapUv += jitter; vRoughnessMapUv += jitter; vMetalnessMapUv += jitter; vAoMapUv += jitter;`)
        shader.fragmentShader = surfaceFragment + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          vec3 variation = abs(normalize(vGrain));
          variation /= dot(variation,vec3(1.));
          float stain = (surfaceNoise(vRest / 33000.,variation)-.5)*.23 + (surfaceNoise(vRest/7300.,variation)-.5)*.13;
          float tooth = (texture2D(pattern,vMapUv*3.1).r-.5)*.17;
          float wear = edgeDistance();
          diffuseColor.rgb *= 1. + stain + tooth - (1.-smoothstep(.1,6.,wear))*.26;`)
      }
      material.customProgramCacheKey = () => 'grain-weathering'
      continue
    }
    material.onBeforeCompile = shader => {
      shader.uniforms.weather = { value: wear }
      shader.uniforms.pattern = { value: pattern }
      shader.vertexShader = surfaceVertex + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position; vEdge=edgeSpan; vHigh=edgeHigh; vGrain=normal;')
      shader.fragmentShader = surfaceFragment + shader.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + patina)
    }
    material.customProgramCacheKey = () => 'foundry-patina'
  }
  return pattern
}

function withInstances(material) {
  material.vertexShader = material.vertexShader.replace('void main() {', `void main() {
    vec3 partPosition = position;
    vec3 partNormal = normal;
    #ifdef USE_INSTANCING
      partPosition = (instanceMatrix * vec4(position, 1.)).xyz;
      partNormal = mat3(instanceMatrix) * normal;
    #endif
  `).replaceAll('vec4(position, 1.0)', 'vec4(partPosition, 1.0)').replaceAll('* normal)', '* partNormal)')
  return material
}

export function styleLibrary(model) {
  const originals = new Map(), clay = createClayMaterial({ color: 0xa8a6a3, roughness: .65 })
  const styles = { clay, zebra: withInstances(createZebraMaterial({ stripes: 9 })), matcap: withInstances(createMatCapMaterial()) }
  const insert = clay.clone()
  insert.transparent = true
  insert.opacity = .2
  insert.depthWrite = false
  model.root.traverse(mesh => { if (mesh.isMesh) originals.set(mesh, mesh.material) })
  return {
    apply(name) {
      if (name !== 'pbr_clean' && !styles[name]) return false
      for (const [mesh, material] of originals) mesh.material = name === 'pbr_clean' ? material : material.transparent && material.name !== 'bulb' ? insert : styles[name]
      return true
    },
    restored: () => [...originals].every(([mesh, material]) => mesh.material === material)
  }
}
