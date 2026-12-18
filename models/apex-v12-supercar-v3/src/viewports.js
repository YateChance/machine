import * as THREE from 'three'
import { radians, smooth } from './kin.js'
import { systems } from './model.js'

export const viewNames = { hero: '前左视角', rear: '后左视角', side: '左视图', front: '正视图', top: '俯视图', right: '右视图',
  iso: '等轴测', bay: '发动机舱', wheel: '轮组特写', custom: '自由视角' }
export const cameraPresets = { hero: [53, 16], rear: [122, 24], side: [90, 3], front: [0, 5], top: [0, 89.95],
  right: [-90, 4], iso: [45, 35.264], bay: [133, 38], wheel: [78, 9] }
const isolated = [[52, 22], [54, 25], [24, 20], [30, 25], [66, 19], [58, 24], [42, 30], [46, 23], [64, 29], [33, 27], [63, 30]]

export function boundsOf(parts, visible = true) {
  const bounds = new THREE.Box3(), scratch = new THREE.Box3()
  for (const item of parts) {
    if (visible && !item.object.visible) continue
    for (const mesh of item.frame.children) {
      if (!mesh.isMesh) continue
      scratch.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
      bounds.union(scratch)
    }
  }
  return bounds
}

export function setOrientation(view, system, preset) {
  const [azimuth, elevation] = cameraPresets[preset] || isolated[system] || cameraPresets.hero
  Object.assign(view, { azimuth, elevation, zoom: 1 })
  view.pan.setScalar(0)
}

export function frameScene(studio, model, state) {
  const { view, renderer } = studio, canvas = renderer.domElement
  const ratio = canvas.clientWidth / Math.max(1, canvas.clientHeight)
  const normal = !state.flat && !state.standalone && !state.explode
  const bounds = boundsOf(model.parts)
  if (bounds.isEmpty()) return
  const center = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3())
  const full = !state.lab || state.clean, factor = state.explode
  if (normal) {
    view.target.set(0, (full ? 525 : 351) + 240 * state.input.door, 0)
    view.width = full ? 6080 : ratio < 1.15 ? 5450 : 6340
    view.height = (full ? 2410 : 2970) + state.input.door * 735
    if (state.preset === 'bay' || state.preset === 'wheel') {
      const bay = state.preset === 'bay'
      view.target.set(...(bay ? [115, 754, -872] : [828, 376, 1350]))
      view.width = bay ? 3580 : 1660
      view.height = bay ? 1940 : 1090
    } else if (state.preset === 'top') { view.width = 3300; view.height = 5410 }
    else if (state.preset === 'front') { view.width = 3880; view.height = 2060 }
    else if (state.preset === 'iso') view.height = 4710
    if (ratio < .92 && !full) view.target.y -= 230
    studio.floor(0, 1, 1)
    return
  }
  const azimuth = view.azimuth * radians, elevation = view.elevation * radians
  const axis = new THREE.Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation))
  const matrix = new THREE.Matrix4().lookAt(axis, new THREE.Vector3(), new THREE.Vector3(0, 1, 0))
  const inverse = matrix.clone().invert(), point = new THREE.Vector3()
  const projected = new THREE.Box3(), scratch = new THREE.Box3(), basis = new THREE.Matrix4()
  const halfFov = Math.tan(studio.camera.fov * radians / 2), margin = state.clean ? 1.12 : 1.21
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity
  for (const item of model.parts) if (item.object.visible) for (const mesh of item.frame.children) {
    basis.multiplyMatrices(inverse, mesh.matrixWorld)
    projected.union(scratch.copy(mesh.geometry.boundingBox).applyMatrix4(basis))
    const depth = scratch.max.z * halfFov
    left = Math.min(left, scratch.min.x * margin - depth * ratio)
    right = Math.max(right, scratch.max.x * margin + depth * ratio)
    bottom = Math.min(bottom, scratch.min.y * margin - depth)
    top = Math.max(top, scratch.max.y * margin + depth)
  }
  const extent = projected.getSize(point)
  const padding = state.clean ? 1.19 : 1.34
  projected.getCenter(center)
  const horizontal = Math.max(extent.x * padding, 2 * (Math.max(right - center.x * margin, center.x * margin - left) - center.z * halfFov * ratio))
  const vertical = Math.max(extent.y * padding, 2 * (Math.max(top - center.y * margin, center.y * margin - bottom) - center.z * halfFov))
  const mix = state.standalone || state.flat ? 1 : smooth(factor, 0, .1)
  view.width = THREE.MathUtils.lerp(full ? 6080 : 6340, Math.max(260, horizontal), mix)
  view.height = THREE.MathUtils.lerp(full ? 2410 : 2970, Math.max(180, vertical), mix)
  if (!state.clean) center.y -= Math.max(view.height, view.width / ratio) * .049
  center.applyMatrix4(matrix)
  view.target.set(0, full ? 525 : 351, 0).lerp(center, mix)
  studio.floor(bounds.min.y, 0, Math.max(.6, size.length() / 4700))
}

export function makeThumbnails(studio, model, selection = systems, images = []) {
  const { renderer, scene } = studio
  const ratio = renderer.getPixelRatio(), width = 324, height = 168
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 30000)
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const context = canvas.getContext('2d')
  const previous = model.parts.map(item => item.object.visible)
  const helpers = scene.children.filter(child => child !== model.root && !child.isLight && child.visible)
  const viewport = renderer.getViewport(new THREE.Vector4()), scissor = renderer.getScissor(new THREE.Vector4())
  const clipped = renderer.getScissorTest(), shadows = renderer.shadowMap.autoUpdate
  for (const child of helpers) child.visible = false
  renderer.shadowMap.autoUpdate = false
  const scale = Math.min(1, renderer.domElement.width / width, renderer.domElement.height / height)
  const sourceWidth = Math.floor(width * scale), sourceHeight = Math.floor(height * scale)
  renderer.setViewport(0, 0, sourceWidth / ratio, sourceHeight / ratio)
  renderer.setScissor(0, 0, sourceWidth / ratio, sourceHeight / ratio)
  renderer.setScissorTest(true)
  for (const { index } of selection) {
    for (const item of model.parts) item.object.visible = item.system === index && (index !== 4 || item.corner === 'FL') && !model.removed.has(item.id)
    const bounds = boundsOf(model.parts), center = bounds.getCenter(new THREE.Vector3())
    if (bounds.isEmpty()) { context.clearRect(0, 0, width, height); images[index] = canvas.toDataURL(); continue }
    const [azimuth, elevation] = [[49, 26], [56, 24], [18, 31], [23, 31], [58, 16], [57, 18], [52, 26], [40, 26], [64, 32], [30, 25], [62, 28]][index].map(value => value * radians)
    const direction = new THREE.Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation))
    camera.position.copy(center).addScaledVector(direction, 14000)
    camera.lookAt(center); camera.updateMatrixWorld()
    const projected = new THREE.Box3(), point = new THREE.Vector3(), matrix = new THREE.Matrix4()
    for (const item of model.parts) if (item.object.visible) for (const mesh of item.frame.children) {
      matrix.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
      const position = mesh.geometry.attributes.position
      for (let vertex = 0; vertex < position.count; vertex += 3) projected.expandByPoint(point.fromBufferAttribute(position, vertex).applyMatrix4(matrix))
    }
    const { x: across, y: rise } = projected.getCenter(point), size = projected.getSize(new THREE.Vector3())
    const half = Math.max(size.x * height / width, size.y) * .54
    Object.assign(camera, { left: across - half * width / height, right: across + half * width / height, top: rise + half, bottom: rise - half })
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    context.clearRect(0, 0, width, height)
    context.drawImage(renderer.domElement, 0, renderer.domElement.height - sourceHeight, sourceWidth, sourceHeight, 0, 0, width, height)
    images[index] = canvas.toDataURL()
  }
  model.parts.forEach((item, index) => { item.object.visible = previous[index] })
  for (const child of helpers) child.visible = true
  renderer.shadowMap.autoUpdate = shadows
  renderer.setViewport(viewport); renderer.setScissor(scissor); renderer.setScissorTest(clipped)
  return images
}

export function visualLayers(studio, model, materials) {
  const sectionPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)
  const clips = new Map(), edgeCache = new WeakMap(), highlight = new THREE.MeshStandardMaterial({ color: 0xb8eb49, emissive: 0x53751a, emissiveIntensity: .45, roughness: .34, metalness: .49, side: THREE.DoubleSide })
  const ghostMaterial = new THREE.MeshBasicMaterial({ color: 0x50e2ff, opacity: .68, transparent: true, wireframe: true, depthWrite: false, depthTest: false })
  const clay = new THREE.MeshStandardMaterial({ color: 0x969fa6, roughness: .69, metalness: .09, side: THREE.DoubleSide })
  const cutaway = new THREE.MeshPhysicalMaterial({ color: 0x93bfd1, roughness: .18, metalness: .08, transparent: true, opacity: .135, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: .35 })
  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x101419, transparent: true, opacity: .64 })
  const guides = new THREE.Group(), sockets = new THREE.Group()
  guides.name = 'Smart explode lines'; sockets.name = 'Ghost sockets'
  studio.scene.add(guides, sockets)
  const lineMaterial = new THREE.LineDashedMaterial({ color: 0xaab8c5, transparent: true, opacity: .33, dashSize: 24, gapSize: 21, depthWrite: false })
  for (const item of model.parts) {
    const geometry = new THREE.BufferGeometry().setFromPoints([item.center, item.center])
    const line = new THREE.Line(geometry, lineMaterial)
    line.frustumCulled = false
    line.userData.isHelper = true
    line.visible = false
    guides.add(line)
  }
  function clipped(source) {
    if (clips.has(source)) return clips.get(source)
    const clone = source.clone()
    clone.clippingPlanes = [sectionPlane]
    clone.side = THREE.DoubleSide
    clone.clipShadows = true
    clone.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        if(!gl_FrontFacing){
          float hatch = step(.5,fract((gl_FragCoord.x+gl_FragCoord.y)/12.));
          outgoingLight=mix(vec3(.05,.065,.075), vec3(.53,.67,.73), hatch);
        }
        #include <opaque_fragment>`)
    }
    clips.set(source, clone)
    return clone
  }
  function appearance(state) {
    const { style, section, selected, glassCylinder } = state
    const axis = section.axis.toLowerCase()
    sectionPlane.normal.setScalar(0)[axis] = -1
    sectionPlane.constant = section.offset_mm
    const xray = style === 'xray', glass = style === 'glass_cutaway'
    for (const item of model.parts) {
      const shell = item.shell || item.system === 5 || item.system === 6 || item.system === 7 || item.id.startsWith('plenum') || item.id.startsWith('rail_')
      const cut = section.enabled && (!section.excludeFasteners || shell && !item.fastener)
      for (const mesh of item.frame.children) {
        const original = item.id === 'engineGlass' ? materials.lidGlass : materials[mesh.userData.materialId]
        let material = style === 'clay' ? clay : original
        if (xray || glass && shell || state.xray.has(item.subassemblyId)) material = cutaway
        if (item.id === selected || state.pulse.has(item.id) || glass && item.id === `piston${glassCylinder}`) material = highlight
        if (cut) material = clipped(material)
        mesh.material = material
        mesh.castShadow = !material.transparent
        let edges = edgeCache.get(mesh)
        if (style === 'pbr_edges' && !edges) {
          edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 26), edgeMaterial)
          edges.userData.isHelper = true
          edgeCache.set(mesh, edges)
          mesh.add(edges)
        }
        if (edges) edges.visible = style === 'pbr_edges' && !cut
      }
    }
  }
  const end = new THREE.Vector3()
  function lines(state) {
    guides.visible = state.guides && state.explode > 0 && !state.flat
    if (!guides.visible) return
    lineMaterial.opacity = state.standalone ? .38 : .24
    lineMaterial.dashSize = state.standalone ? 12 : 28
    lineMaterial.gapSize = lineMaterial.dashSize * .9
    for (const [index, item] of model.parts.entries()) {
      const line = guides.children[index]
      line.visible = item.object.visible && item.object.position.length() > 4
      if (!line.visible) continue
      end.copy(item.center).add(item.object.position)
      line.geometry.attributes.position.setXYZ(1, end.x, end.y, end.z)
      line.geometry.attributes.position.needsUpdate = true
      line.computeLineDistances()
    }
  }
  function ghost(id) {
    for (const item of sockets.children) if (item.isLine) { item.geometry.dispose(); item.material.dispose() }
    sockets.clear()
    const item = model.registry.get(id)
    if (!item) return
    for (const mesh of item.frame.children) {
      const copy = new THREE.Mesh(mesh.geometry, ghostMaterial)
      copy.userData.isGhost = true
      mesh.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale)
      sockets.add(copy)
    }
    const distance = Math.max(120, Math.min(item.localExplodeDistMm, 470))
    const vector = new THREE.Vector3(...item.localExplodeAxis)
    const origin = item.center.clone().add(item.object.position)
    const trail = new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin, origin.clone().addScaledVector(vector, distance)]),
      new THREE.LineDashedMaterial({ color: 0x50e2ff, dashSize: 12, gapSize: 9 }))
    trail.computeLineDistances(); sockets.add(trail)
  }
  return { appearance, lines, ghost, guides, sockets }
}
