import * as THREE from 'three'
import { materials } from './geometry.js'
import { rad, clamp } from './kin.js'
import { createOcclusion } from './occlusion.js'

export async function surfaceMaps(palette, assets) {
  const loader = new THREE.TextureLoader()
  await Promise.all(Object.entries(materials).map(async ([key, recipe]) => {
    const family = recipe[4]
    if (family == null) return
    const surface = palette[key]
    const channels = { basecolor: 'map', roughness: 'roughnessMap', metallic: 'metalnessMap', normal: 'normalMap', height: 'bumpMap', ao: 'aoMap' }
    await Promise.all(Object.entries(channels).map(async ([file, property]) => {
      const texture = await loader.loadAsync(assets[family][file])
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      texture.anisotropy = 8
      if (file === 'basecolor') texture.colorSpace = THREE.SRGBColorSpace
      surface[property] = texture
    }))
    surface.normalScale.setScalar(key === 'steel' ? .53 : .37)
    surface.metalness = 1; surface.roughness = key === 'steel' ? .84 : 1
    surface.bumpScale = .001; surface.aoMapIntensity = .45; surface.needsUpdate = true
  }))
}

function lightbox(renderer) {
  const width = 1024, height = 512, pixels = new Float32Array(width * height * 4)
  const lights = [
    [.05, .64, .046, .24, 2.8], [.185, .67, .043, .23, 3.6], [.29, .61, .018, .31, 1.6],
    [.395, .7, .071, .24, 4.7], [.56, .78, .11, .084, 2.2], [.708, .64, .032, .195, 5.9],
    [.805, .57, .088, .26, 1.4], [.952, .67, .018, .28, 3.6], [.51, .93, .48, .048, 2.9],
    [.29, .34, .12, .039, .38], [.874, .32, .17, .054, .25]
  ]
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    const horizontal = col / width, vertical = row / height, offset = (row * width + col) * 4
    let intensity = .034 + .15 * vertical + .09 * Math.cos(vertical * 11) ** 2
    for (const [across, level, span, rise, strength] of lights) {
      const delta = Math.abs(horizontal - across), dist = Math.min(delta, 1 - delta) / span
      const falloff = (vertical - level) / rise
      intensity += strength * Math.exp(-(dist ** 4 + falloff ** 4) * 1.6)
    }
    pixels.set([intensity * .98, intensity, intensity * 1.045, 1], offset)
  }
  const source = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.FloatType)
  source.mapping = THREE.EquirectangularReflectionMapping; source.needsUpdate = true
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromEquirectangular(source)
  source.dispose(); generator.dispose()
  return target.texture
}

function contactShadow() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512
  const context = canvas.getContext('2d')
  for (const [width, height, blur, alpha] of [[286, 250, 62, .46], [254, 194, 29, .64], [219, 165, 9, .58]]) {
    context.fillStyle = `rgba(0,0,0,${alpha})`; context.filter = `blur(${blur}px)`
    context.fillRect((512 - width) / 2, (512 - height) / 2, width, height)
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1950, 1950), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, side: THREE.DoubleSide }))
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = -1; mesh.renderOrder = -1; mesh.userData.isHelper = true
  return mesh
}

export function boundsFor(model, predicate = () => true) {
  const bounds = new THREE.Box3()
  for (const part of model.parts) if (part.object.visible && predicate(part)) bounds.expandByObject(part.object)
  return bounds
}

export function createStudio(canvas, model, onPick, interrupt) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65))
  renderer.localClippingEnabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .81
  renderer.info.autoReset = false
  const shade = createOcclusion(renderer)
  renderer.transmissionResolutionScale = .55
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(25, 1, 5, 25000)
  const ortho = Array.from({ length: 3 }, () => new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 40000))
  const view = { azimuth: -33, elevation: 14, height: 2120, zoom: 1, target: new THREE.Vector3(0, 875, 90) }
  scene.environment = lightbox(renderer); scene.environmentIntensity = .37
  scene.environmentRotation.y = 1.01
  scene.add(model.root, new THREE.HemisphereLight(0xf0f5ff, 0x938e83, .26))
  for (const [color, strength, position] of [[0xfff5e5, .95, [-2, 3, 3]], [0xc3deff, .88, [3, 1, -2]], [0xf1faff, .35, [-1, -.5, -2]]]) {
    const lamp = new THREE.DirectionalLight(color, strength); lamp.position.set(...position); scene.add(lamp)
  }
  const inside = new THREE.PointLight(0xd0e9ff, 41400, 1050, 2)
  inside.position.set(0, 1680, 200); scene.add(inside)
  const ground = contactShadow(); scene.add(ground)
  const state = { scene, camera, renderer, view, ground, shadow: ground, quad: false, viewports: [], rect: null, ortho, controls: true }
  function floor(level, enabled, opacity = 1) {
    ground.visible = Boolean(enabled); ground.position.y = level - 1; ground.material.opacity = opacity
  }
  function positionCamera(cam, azimuth, elevation, target, distance) {
    const angle = azimuth * rad, pitch = elevation * rad
    cam.position.set(Math.sin(angle) * Math.cos(pitch), Math.sin(pitch), Math.cos(angle) * Math.cos(pitch)).multiplyScalar(distance).add(target)
    cam.up.set(0, 1, 0)
    if (elevation === 90) cam.up.set(0, 0, -1)
    cam.lookAt(target); cam.updateMatrixWorld(); cam.updateProjectionMatrix()
  }
  function perspective(cam, aspect, setting = view) {
    cam.aspect = aspect
    const span = setting.height / setting.zoom
    cam.near = Math.max(1, span / 130); cam.far = Math.max(14000, span * 8)
    positionCamera(cam, setting.azimuth, setting.elevation, setting.target, span / (2 * Math.tan(cam.fov * rad / 2)))
  }
  function resize() {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    if (state.rect?.width !== rect.width || state.rect?.height !== rect.height) renderer.setSize(rect.width, rect.height, false)
    state.rect = rect
    camera.aspect = rect.width / rect.height; camera.updateProjectionMatrix()
  }
  function draw() {
    resize()
    renderer.info.reset()
    const { width, height } = state.rect
    const span = view.height / view.zoom
    renderer.setRenderTarget(null); renderer.setScissorTest(false); renderer.setViewport(0, 0, width, height); renderer.clear()
    state.viewports = []
    if (state.quad) {
      renderer.setScissorTest(true)
      const halfWidth = width / 2, halfHeight = height / 2, ratio = width / height
      for (const [index, cam] of [...ortho, camera].entries()) {
        const left = (index % 2) * halfWidth, bottom = index < 2 ? halfHeight : 0
        renderer.setViewport(left, bottom, halfWidth, halfHeight); renderer.setScissor(left, bottom, halfWidth, halfHeight)
        if (index === 3) perspective(cam, ratio)
        else {
          const vertical = span / 2
          Object.assign(cam, { left: -vertical * ratio, right: vertical * ratio, top: vertical, bottom: -vertical })
          positionCamera(cam, index === 2 ? 90 : 0, index === 0 ? 90 : 0, view.target, 10000)
        }
        renderer.render(scene, cam)
        state.viewports.push({ left, top: height - bottom - halfHeight, width: halfWidth, height: halfHeight, cam })
      }
      renderer.setScissorTest(false); renderer.setViewport(0, 0, width, height)
    } else {
      perspective(camera, width / height); shade(scene, camera, span)
      state.viewports.push({ left: 0, top: 0, width, height, cam: camera })
    }
    state.afterDraw?.()
  }
  function fit(bounds = boundsFor(model), extra = 1.19) {
    if (bounds.isEmpty()) return
    resize()
    const size = bounds.getSize(new THREE.Vector3())
    bounds.getCenter(view.target)
    const width = Math.abs(Math.cos(view.azimuth * rad)) * size.x + Math.abs(Math.sin(view.azimuth * rad)) * size.z
    const depth = Math.abs(Math.sin(view.azimuth * rad)) * size.x + Math.abs(Math.cos(view.azimuth * rad)) * size.z
    const vertical = size.y * Math.cos(view.elevation * rad) + depth * Math.abs(Math.sin(view.elevation * rad))
    view.zoom = 1; view.height = Math.max(vertical, width / camera.aspect, 80) * extra
    if (state.quad) view.height = Math.max(size.y, size.z, size.x / camera.aspect, size.z / camera.aspect, view.height / extra) * extra
  }
  function viewportAt(event) {
    const horizontal = event.clientX - state.rect.left, vertical = event.clientY - state.rect.top
    const port = state.viewports.find(rect => horizontal >= rect.left && vertical >= rect.top && horizontal < rect.left + rect.width && vertical < rect.top + rect.height)
    if (!port) return
    return { ...port, point: new THREE.Vector2(2 * (horizontal - port.left) / port.width - 1, 1 - 2 * (vertical - port.top) / port.height) }
  }
  const ray = new THREE.Raycaster()
  let drag
  function pick(event) {
    const port = viewportAt(event)
    if (!port) return
    ray.setFromCamera(port.point, port.cam)
    const surfaces = []
    model.root.traverseVisible(mesh => { if (mesh.isMesh && !mesh.userData.isGhost) surfaces.push(mesh) })
    const hit = ray.intersectObjects(surfaces, false).find(item => !item.object.material.clippingPlanes?.some(plane => plane.distanceToPoint(item.point) < 0))
    onPick(hit?.object.userData.partId ?? null)
  }
  canvas.addEventListener('pointerdown', event => {
    interrupt(); canvas.setPointerCapture(event.pointerId)
    drag = { startX: event.clientX, startY: event.clientY, azimuth: view.azimuth, pitch: view.elevation, target: view.target.clone(), port: viewportAt(event), pan: event.button !== 0 || event.shiftKey }
  })
  canvas.addEventListener('pointermove', event => {
    if (!drag?.port) return
    const horizontal = event.clientX - drag.startX, vertical = event.clientY - drag.startY
    if (drag.pan || drag.port.cam !== camera) {
      const offset = new THREE.Vector3(-horizontal, vertical, 0).multiplyScalar(view.height / drag.port.height / view.zoom).applyQuaternion(drag.port.cam.quaternion)
      view.target.copy(drag.target).add(offset)
    } else {
      view.azimuth = drag.azimuth - horizontal * .39; view.elevation = clamp(drag.pitch + vertical * .34, -88, 88)
    }
    draw()
  })
  canvas.addEventListener('pointerup', event => {
    if (drag && !drag.pan && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) pick(event)
    drag = null
  })
  canvas.addEventListener('pointercancel', () => { drag = null })
  canvas.addEventListener('contextmenu', event => event.preventDefault())
  canvas.addEventListener('wheel', event => { event.preventDefault(); interrupt(); view.zoom = clamp(view.zoom * Math.exp(-event.deltaY * .0012), .28, 25); draw() }, { passive: false })
  canvas.addEventListener('dblclick', () => { fit(); draw() })
  function thumbnail(system, output) {
    const snapshot = model.parts.map(part => part.object.visible), saved = ground.visible, savedTarget = renderer.getRenderTarget()
    const visibility = scene.children.map(child => child.visible)
    const width = output.width, height = output.height
    const target = new THREE.WebGLRenderTarget(width, height, { samples: 4, colorSpace: THREE.SRGBColorSpace })
    const cam = new THREE.PerspectiveCamera(23, width / height, 2, 15000)
    const savedViewport = renderer.getViewport(new THREE.Vector4()), scissor = renderer.getScissor(new THREE.Vector4()), clipped = renderer.getScissorTest()
    try {
      scene.children.forEach(child => { if (child !== model.root && !child.isLight) child.visible = false })
      model.parts.forEach(part => {
        part.object.visible = part.subassemblyId === system.id && (system.index !== 7 || part.zone === 'drive' && !part.skin) &&
          (system.index !== 6 || part.zone === 'ice' || part.zone === 'bucket') && (system.index !== 2 || !part.skin) &&
          (system.index !== 1 || !['comp.cap', 'comp.bezel'].includes(part.instanceId))
      })
      const bounds = boundsFor(model), size = bounds.getSize(new THREE.Vector3())
      const setting = { target: bounds.getCenter(new THREE.Vector3()), azimuth: [1, 7].includes(system.index) ? 159 : -29, elevation: 18, zoom: 1,
        height: Math.max(size.y + size.z * .27, (size.x + size.z * .47) * height / width) * 1.18 }
      perspective(cam, width / height, setting)
      renderer.setScissorTest(false); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam)
      const pixels = new Uint8Array(width * height * 4), context = output.getContext('2d'), image = context.createImageData(width, height)
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
      for (let row = 0; row < height; row++) image.data.set(pixels.subarray(row * width * 4, (row + 1) * width * 4), (height - 1 - row) * width * 4)
      context.putImageData(image, 0, 0)
    } finally {
      renderer.setRenderTarget(savedTarget); target.dispose(); renderer.setViewport(savedViewport); renderer.setScissor(scissor); renderer.setScissorTest(clipped)
      scene.children.forEach((child, index) => { child.visible = visibility[index] }); ground.visible = saved
      model.parts.forEach((part, index) => { part.object.visible = snapshot[index] })
    }
  }
  return Object.assign(state, { resize, draw, fit, floor, thumbnail })
}
