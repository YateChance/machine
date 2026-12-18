import * as THREE from 'three'
import { createClayMaterial, createMatCapMaterial, createZebraMaterial } from '../templates/kit/diag/shaders.js'
import { lighting } from './space.js'
import { vec } from './geometry.js'
import { clamp, radians } from './kin.js'
import { makeDrawPool } from './batching.js'
import { createExhaust, createOptics } from './optics.js'
import { prepareSurfaces } from './materials.js'

export const views = {
  hero: { name: '全舰', azimuth: -42, elevation: 21, fov: 29 },
  rear_thrusters: { name: '推进器', azimuth: 73, elevation: 19, fov: 30, target: [84, 0, 0], height: 43 },
  turret_macro: { name: '主炮塔', azimuth: -47, elevation: 18, fov: 38, target: [-41, 9.7, 0], height: 13 },
  trench_macro: { name: '机械沟槽', azimuth: -23, elevation: 3, fov: 38, target: [-47.7, -.16, 11], height: 10.6 },
  reactor: { name: '反应堆', azimuth: 15, elevation: 42, fov: 35, target: [35.5, 9, 0], height: 22 },
  top: { name: '俯视', azimuth: 0, elevation: 89.99, fov: 12 },
  side: { name: '侧视', azimuth: 0, elevation: 0, fov: 12 },
  front: { name: '正视', azimuth: -89.99, elevation: 0, fov: 20 }
}

function diagnostic(shader) {
  shader.vertexShader = shader.vertexShader.replace('void main() {', `
    #include <batching_pars_vertex>
    void main() {
    vec3 originalPosition = position;
    vec3 originalNormal = normal;
    #include <batching_vertex>
    #ifdef USE_BATCHING
      originalPosition = (batchingMatrix * vec4(position, 1.)).xyz;
      originalNormal = mat3(batchingMatrix) * normal;
    #endif
    #ifdef USE_INSTANCING
      originalPosition = (instanceMatrix * vec4(position, 1.)).xyz;
      originalNormal = mat3(instanceMatrix) * normal;
    #endif
    #define position originalPosition
    #define normal originalNormal\n`)
  return shader
}

export function createStudio(canvas, model) {
  const scene = new THREE.Scene()
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true })
  const camera = new THREE.PerspectiveCamera(24, 16 / 9, .06, 2400)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = .79
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.localClippingEnabled = true
  scene.add(model.root)
  const theme = lighting(renderer, scene)
  theme('dark_lab')
  const composite = createOptics(renderer)
  renderer.info.autoReset = false
  const styles = { clay: createClayMaterial({ color: 0xaaa297 }), matcap: diagnostic(createMatCapMaterial()), zebra: diagnostic(createZebraMaterial()) }
  const exhaust = createExhaust(scene, model), shellClay = styles.clay.clone()
  const shellMaterials = [...prepareSurfaces(model), shellClay]
  let plumes = false, shellOpacity = 1
  const originals = new Map()
  model.root.traverse(mesh => { if (mesh.isMesh) originals.set(mesh, mesh.material) })
  const syncDrawPool = makeDrawPool(scene, model)
  const view = { azimuth: 32, elevation: 23, height: 100, zoom: 1, target: vec() }
  let style = 'pbr_clean', clean = false, drawEvent, highlighted = null
  const focusMaterial = new THREE.MeshStandardMaterial({ color: 0xff9132, metalness: .35, roughness: .42, emissive: 0x773100 })
  function updateMaterial() {
    for (const [mesh, original] of originals) mesh.material = mesh.userData.instanceId === highlighted ? focusMaterial : styles[style] ?? original
  }
  function draw(shadows = false) {
    const angle = view.azimuth * radians, pitch = view.elevation * radians
    const distance = view.height / (2 * Math.tan(camera.fov * radians / 2) * view.zoom)
    camera.position.set(Math.sin(angle) * Math.cos(pitch), Math.sin(pitch), Math.cos(angle) * Math.cos(pitch)).multiplyScalar(distance).add(view.target)
    camera.near = Math.max(.015, distance / 500)
    camera.far = Math.max(650, distance + 500)
    camera.lookAt(view.target)
    camera.rotateZ((view.roll ?? 0) * radians)
    camera.updateProjectionMatrix()
    if (shadows) renderer.shadowMap.needsUpdate = true
    syncDrawPool(style, highlighted, styles, shellClay)
    exhaust(plumes && style === 'pbr_clean')
    renderer.info.reset()
    composite(scene, camera, style)
    drawEvent?.()
  }
  function fit(margin = clean ? 1.14 : 1.2) {
    model.root.updateMatrixWorld(true)
    const pitch = view.elevation * radians, angle = view.azimuth * radians
    const forward = vec(Math.sin(angle) * Math.cos(pitch), Math.sin(pitch), Math.cos(angle) * Math.cos(pitch))
    const right = vec(Math.cos(angle), 0, -Math.sin(angle)).applyAxisAngle(forward, (view.roll ?? 0) * radians), up = vec().crossVectors(forward, right)
    const across = Math.tan(camera.fov * radians / 2) * camera.aspect / margin
    const portrait = !clean && camera.aspect < .82
    const vertical = Math.tan(camera.fov * radians / 2) / (clean ? margin : portrait ? 2.14 : Math.max(margin, 1.91))
    let left = Infinity, bottom = Infinity, near = -Infinity, top = -Infinity, edge = -Infinity, far = Infinity
    const point = vec(), matrix = new THREE.Matrix4()
    function project(bounds, transform) {
      for (let index = 0; index < 8; index++) {
        point.set(index & 1 ? bounds.max.x : bounds.min.x, index & 2 ? bounds.max.y : bounds.min.y, index & 4 ? bounds.max.z : bounds.min.z).applyMatrix4(transform)
        const horizontal = point.dot(right), height = point.dot(up), depth = point.dot(forward)
        left = Math.min(left, horizontal - across * depth)
        edge = Math.max(edge, horizontal + across * depth)
        bottom = Math.min(bottom, height - vertical * depth)
        top = Math.max(top, height + vertical * depth)
        near = Math.max(near, depth)
        far = Math.min(far, depth)
      }
    }
    model.root.traverseVisible(mesh => {
      if (!mesh.isMesh) return
      if (mesh.isInstancedMesh) {
        for (let index = 0; index < mesh.count; index++) {
          mesh.getMatrixAt(index, matrix)
          project(mesh.geometry.boundingBox, matrix.premultiply(mesh.matrixWorld))
        }
      } else project(mesh.geometry.boundingBox, mesh.matrixWorld)
    })
    if (!Number.isFinite(left)) return false
    const middle = (near + far) / 2
    const distance = Math.max((edge - left) / (2 * across), (top - bottom) / (2 * vertical)) - middle
    view.height = 2 * distance * Math.tan(camera.fov * radians / 2)
    view.target.copy(right).multiplyScalar((edge + left) / 2).addScaledVector(up, (top + bottom) / 2 + (clean ? 0 : portrait ? -.07 * view.height : .013 * view.height)).addScaledVector(forward, middle)
    view.zoom = 1
    return true
  }
  function setPreset(name) {
    const preset = views[name]
    if (!preset) return false
    camera.fov = preset.fov
    view.azimuth = preset.azimuth
    view.elevation = !clean && name === 'hero' && camera.aspect >= .82 ? clamp(19 + (innerHeight - 900) / 54, 14, 22) : preset.elevation
    view.roll = !clean && camera.aspect < .82 && name === 'hero' ? -38 : 0
    view.zoom = 1
    if (preset.height) {
      view.height = preset.height * Math.max(1, 1.52 / camera.aspect)
      view.target.set(...preset.target)
    } else fit()
    return true
  }
  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  function cameraAt(position, target, fov = 30) {
    const offset = vec(...position).sub(vec(...target))
    const distance = offset.length()
    if (!(distance > .001 && fov >= 3 && fov < 125)) return false
    view.azimuth = Math.atan2(offset.x, offset.z) / radians
    view.roll = 0
    view.elevation = Math.asin(offset.y / distance) / radians
    view.height = 2 * distance * Math.tan(fov * radians / 2)
    view.target.set(...target)
    view.zoom = 1
    camera.fov = fov
    draw()
    return true
  }
  function setStyle(next) {
    if (next !== 'pbr_clean' && !Object.hasOwn(styles, next)) return false
    style = next
    updateMaterial()
    draw()
    return true
  }
  function section({ enabled = true, axis = 'X', offset_mm = 0 } = {}) {
    const normal = { X: [-1, 0, 0], Y: [0, -1, 0], Z: [0, 0, -1] }[axis]
    if (!normal) return false
    const plane = enabled ? [new THREE.Plane(vec(...normal), offset_mm / 1000)] : null
    for (const material of new Set([...originals.values(), styles.clay, shellClay, focusMaterial])) {
      material.clippingPlanes = plane
      material.clipShadows = enabled
      material.side = enabled ? THREE.DoubleSide : THREE.FrontSide
      material.needsUpdate = true
    }
    draw(true)
    return true
  }
  function zoom(factor) {
    view.zoom = clamp(view.zoom * factor, .27, 180)
    draw()
  }
  function highlight(id) {
    highlighted = id
    updateMaterial()
    draw()
  }
  function effects(opacity, enabled) {
    plumes = enabled
    if (shellOpacity === opacity) return
    shellOpacity = opacity
    for (const material of shellMaterials) {
      const transparent = opacity < 1
      if (transparent !== material.transparent) material.needsUpdate = true
      material.transparent = transparent
      material.opacity = opacity
      material.depthWrite = !transparent
    }
  }
  resize()
  setPreset('hero')
  return { scene, renderer, camera, view, draw, resize, setPreset, cameraAt, theme, setStyle, section, fit, zoom, highlight, effects,
    setClean(next) { clean = next }, onDraw(callback) { drawEvent = callback } }
}
