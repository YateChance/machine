import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { BOM, BY_ID } from '../spec/hand-bom.js'
import { createPart, updateTendon } from '../cad/parts-geometry.js'
import { materialOf, edgeOf, cutPlane, cuttable } from '../cad/materials.js'
import { explodeOffset, transferPose, removalOrder } from '../assembly/assembly-engine.js'
import { socketOf, measureLinkages } from '../assembly/sockets.js'
import { studio, calibration } from './studio.js'
import { localBounds, makeTray } from './tray.js'

const directions = {
  iso: [0.58, 0.32, -1], front: [0, 0, 1], dorsal: [0, 0, -1], palmar: [0, 0, 1], back: [0, 0, -1],
  top: [0, 1, 0.00001], left: [-1, 0, 0], right: [1, 0, 0], knuckle_macro: [1, 0.28, -0.85]
}
const corners = box => {
  const points = []
  for (const horizontal of [box.min.x, box.max.x]) for (const height of [box.min.y, box.max.y]) for (const depth of [box.min.z, box.max.z]) points.push(new THREE.Vector3(horizontal, height, depth))
  return points
}
const clearGroup = (group, dispose = false) => {
  if (dispose) for (const object of group.children) {
    object.geometry?.dispose()
    object.material?.map?.dispose()
    object.material?.dispose()
  }
  group.clear()
}

export class CadStage {
  constructor(element, state, engine, hand) {
    this.element = element
    this.state = state
    this.engine = engine
    this.hand = hand
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })
    this.renderer = renderer
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.1
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.localClippingEnabled = true
    renderer.info.autoReset = false
    const canvas = renderer.domElement
    canvas.id = 'cad-canvas'
    element.prepend(canvas)
    this.scene = new THREE.Scene()
    this.lighting = studio(renderer, this.scene)
    this.camera = new THREE.PerspectiveCamera(32, 1, 1, 5000)
    this.camera.position.set(160, 173, -305)
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.minDistance = 20
    this.controls.maxDistance = 2200
    this.controls.zoomToCursor = true
    this.controls.addEventListener('change', () => { this.dirty = true })
    this.ortho = Object.fromEntries(['top', 'front', 'right'].map(name => [name, new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 5000)]))
    this.orthoZoom = { top: 1, front: 1, right: 1 }
    this.ray = new THREE.Raycaster()
    this.nodes = new Map()
    this.solids = []
    this.guides = new THREE.Group()
    this.smartLines = new THREE.Group()
    this.targets = { cylinder: calibration('cylinder'), sphere: calibration('sphere') }
    this.scene.add(this.guides, this.smartLines, ...Object.values(this.targets))
    const dash = new THREE.LineDashedMaterial({ color: 0x317da3, dashSize: 2.4, gapSize: 1.45, opacity: 0.68, transparent: true, depthWrite: false })
    for (const part of BOM) {
      const group = createPart(part, hand)
      group.name = part.instanceId
      for (const child of group.children) {
        child.userData.id = part.instanceId
        if (child.isMesh) this.solids.push(child)
      }
      this.scene.add(group)
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), dash)
      line.frustumCulled = false
      this.smartLines.add(line)
      this.nodes.set(part.instanceId, { part, group, line, bounds: localBounds(group), socket: socketOf(part, hand) })
    }
    this.applyPose(hand)
    this.events(canvas)
    this.resize()
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(element)
  }

  resize() {
    this.width = this.element.clientWidth
    this.height = this.element.clientHeight
    if (!this.height || !this.width) return
    this.renderer.setSize(this.width, this.height, false)
    this.camera.aspect = this.width / this.height
    this.camera.updateProjectionMatrix()
    this.fit()
  }

  applyPose(hand) {
    this.hand = hand
    for (const node of this.nodes.values()) {
      node.socket = socketOf(node.part, hand)
      if (node.part.kind === 'tendon') {
        updateTendon(node.group.children[0], hand.fingers[node.part.key])
        node.bounds = localBounds(node.group)
      }
    }
    this.layout()
  }

  layout() {
    const { state, engine } = this
    const exploded = state.mode === 'exploded' && !state.flat
    const showTray = state.mode === 'disassemble' || state.flat
    const trayIds = state.flat ? BOM.map(part => part.instanceId) : showTray ? [...new Set([...engine.removed, ...engine.flights.keys(), ...(!engine.guide ? engine.queue : [])])] : []
    const trayKey = `${state.flat}:${trayIds.join(',')}`
    if (this.trayKey !== trayKey) {
      if (this.tray) {
        this.scene.remove(this.tray.group)
        clearGroup(this.tray.group, true)
      }
      this.tray = makeTray(trayIds.map(id => this.nodes.get(id)), state.flat)
      this.scene.add(this.tray.group)
      this.trayKey = trayKey
    }
    this.lighting.ground.visible = !state.flat && !trayIds.length && !(exploded && state.explode > 0.06) && state.layout === 'single' && state.grid
    for (const [type, target] of Object.entries(this.targets)) target.visible = state.mode === 'motion' && state.target === type
    for (const [id, node] of this.nodes) {
      const { group, part, socket, line } = node
      const slot = this.tray.slots.get(id)
      group.visible = (engine.installed(id) || !!slot) && !state.hidden.has(id) && (!state.isolate || state.isolate === id || part.subassemblyId === state.isolate)
      const flight = engine.flights.get(id)
      const pose = slot && flight ? transferPose(part, socket, slot, flight) : slot && (state.flat || !engine.installed(id)) ? slot : socket
      group.position.copy(pose.position)
      group.quaternion.copy(pose.quaternion)
      if (exploded) group.position.add(explodeOffset(part, socket, state.explode, state.scope))
      line.visible = group.visible && exploded && state.lines && group.position.distanceTo(socket.position) > 1
      if (line.visible) {
        const start = socket.position.clone()
        const end = group.position.clone()
        if (part.socket.startsWith('finger:') && part.kind !== 'saddle') {
          const bone = ['bone', 'tip'].includes(part.kind)
          const parentId = bone ? part.parentInstanceId : `${part.key}_${['pp', 'mp', 'dp'][part.station]}_body`
          const parent = this.nodes.get(parentId)
          start.add(explodeOffset(parent.part, parent.socket, state.explode, state.scope))
        } else if (['cover', 'plate', 'grip', 'chassis', 'pcb'].includes(part.kind)) {
          const reference = new THREE.Vector3(0, 53, 0)
          start.add(reference)
          end.add(reference)
        } else if (part.socket.startsWith('drive:') && part.kind !== 'motor') {
          const motor = this.nodes.get(`${part.key}_act_motor`)
          start.add(explodeOffset(motor.part, motor.socket, state.explode, state.scope))
        }
        line.geometry.attributes.position.setXYZ(0, ...start.toArray()).setXYZ(1, ...end.toArray())
        line.geometry.attributes.position.needsUpdate = true
        line.computeLineDistances()
      }
      group.updateMatrixWorld(true)
    }
    this.updateGhosts()
    this.paint()
  }

  updateGhosts() {
    const { state, engine } = this
    clearGroup(this.guides)
    this.ghostMeshes = []
    if (state.mode !== 'disassemble' || !engine.guide || engine.busy) return
    for (const id of engine.removed) {
      if (!engine.ready(id)) continue
      const { group, socket, part, bounds } = this.nodes.get(id)
      const ghost = group.clone()
      ghost.position.copy(socket.position)
      ghost.quaternion.copy(socket.quaternion)
      for (const mesh of ghost.children) {
        mesh.visible = true
        mesh.material = mesh.isMesh ? materialOf('sky', 'socket') : edgeOf('socket', false)
        mesh.renderOrder = 8
        mesh.castShadow = false
        mesh.userData.ghost = true
        if (mesh.isMesh) this.ghostMeshes.push(mesh)
      }
      this.guides.add(ghost)
      const outward = new THREE.Vector3(...part.disassemblyAxisLocal).transformDirection(socket.axisFrame)
      const start = bounds.getCenter(new THREE.Vector3()).applyMatrix4(socket.matrix).addScaledVector(outward, 22)
      const arrow = new THREE.ArrowHelper(outward.negate(), start, 18, 0x00b9e0, 4.2, 2.8)
      arrow.children.forEach(child => { child.material.depthTest = false; child.renderOrder = 12 })
      this.guides.add(arrow)
    }
  }

  paint() {
    const { state, engine } = this
    const section = state.section
    cutPlane.normal.set(0, 0, 0)[section.axis] = section.axis === 'z' ? 1 : -1
    cutPlane.constant = -section.offset_mm * cutPlane.normal[section.axis]
    this.renderer.shadowMap.enabled = state.shadows && state.layout !== 'quad' && !state.flat
    for (const [id, { group, part }] of this.nodes) {
      const cut = cuttable(part, state)
      const ghost = state.ghost.has(id) || (state.style === 'xray' && ['housing', 'frame', 'sensor', 'electronics'].includes(part.category))
      let mode = ghost ? 'ghost' : state.style === 'clay' ? 'clay' : 'solid'
      if (state.mode === 'motion' && state.target && part.kind === 'pad' && this.hand.fingers[part.key].pressure > 0) mode = 'hot'
      if (id === state.selected) mode = 'selected'
      if (state.mode === 'disassemble') {
        if (engine.guide && engine.ready(id)) mode = 'ready'
        if (engine.blocked.includes(id)) mode = 'blocked'
      }
      for (const child of group.children) {
        if (child.isMesh) {
          child.material = materialOf(child.userData.finish, mode, cut)
          child.castShadow = !ghost && !cut
        } else {
          const highlight = this.hovered === id ? 'hover' : mode
          child.visible = (state.style === 'pbr_edges' && !ghost) || ['hover', 'selected', 'ready', 'blocked'].includes(highlight)
          child.material = edgeOf(highlight, cut)
        }
      }
    }
    this.dirty = true
  }

  fit(preset = this.state.preset) {
    const { state, camera } = this
    if (!this.width || !this.height) return
    const view = new THREE.Vector3(...(directions[preset] || directions.iso))
    if (preset === 'iso') {
      if (state.mode === 'exploded') view.set(0.65, 0.39, -1)
      if (state.mode === 'motion') view.set(0.81, 0.41, 1)
      if (state.mode === 'disassemble' && this.engine.removed.size) view.set(0.16, 0.1, -1)
      if (state.flat || this.engine.removed.size > 60 && state.mode === 'disassemble') view.set(0, 0, -1)
    }
    view.normalize()
    const points = []
    for (const node of this.nodes.values()) {
      if (!node.group.visible) continue
      if (preset === 'knuckle_macro' && !['idx', 'mid'].includes(node.part.key)) continue
      const matrix = node.group.matrixWorld
      for (const point of corners(node.bounds)) points.push(point.applyMatrix4(matrix))
    }
    for (const target of [...Object.values(this.targets), this.tray.group]) {
      if (target.visible && target.children.length) points.push(...corners(new THREE.Box3().setFromObject(target)))
    }
    if (!points.length) return
    const box = new THREE.Box3().setFromPoints(points)
    let center = box.getCenter(new THREE.Vector3())
    camera.position.copy(center).addScaledVector(view, 400)
    camera.lookAt(center)
    const inverse = camera.quaternion.clone().invert()
    const projected = points.map(point => point.clone().sub(center).applyQuaternion(inverse))
    const offset = new THREE.Box3().setFromPoints(projected).getCenter(new THREE.Vector3())
    center.add(offset.clone().applyQuaternion(camera.quaternion))
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    let distance = 0
    const margin = state.layout === 'quad' ? 1.16 : state.flat ? 1.08 : 1.13
    for (const point of projected) {
      point.sub(offset)
      distance = Math.max(distance, point.z + margin * Math.max(Math.abs(point.y), Math.abs(point.x) / camera.aspect) / tangent)
    }
    if (preset === 'knuckle_macro') {
      center = this.hand.fingers.idx.world(this.hand.fingers.idx.joints[1])
      distance = 111
    }
    this.controls.target.copy(center)
    camera.position.copy(center).addScaledVector(view, Math.max(34, distance))
    camera.lookAt(center)
    this.controls.update()
    this.bounds = box
    this.dirty = true
  }

  setupOrthographic(name) {
    const camera = this.ortho[name]
    const center = this.bounds.getCenter(new THREE.Vector3())
    const size = this.bounds.getSize(new THREE.Vector3())
    const aspect = this.width / this.height
    const span = Math.max(name === 'top' ? Math.max(103, size.z) : size.y, (name === 'right' ? size.z : size.x) / aspect) * 1.22 / this.orthoZoom[name]
    camera.position.copy(center).addScaledVector(new THREE.Vector3(...directions[name]), 1450)
    camera.up.set(0, name === 'top' ? 0 : 1, name === 'top' ? -1 : 0)
    camera.lookAt(center)
    Object.assign(camera, { left: -span * aspect / 2, right: span * aspect / 2, top: span / 2, bottom: -span / 2 })
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return camera
  }

  draw() {
    if (!this.dirty) return
    const { renderer, scene, camera, width, height, state } = this
    this.dirty = false
    renderer.info.reset()
    const quad = state.layout === 'quad'
    renderer.setScissorTest(quad)
    const cameras = {}
    if (quad) {
      for (const [name, column, row] of [['top', 0, 1], ['iso', 1, 1], ['front', 0, 0], ['right', 1, 0]]) {
        renderer.setViewport(column * width / 2, row * height / 2, width / 2, height / 2)
        renderer.setScissor(column * width / 2, row * height / 2, width / 2, height / 2)
        cameras[name] = name === 'iso' ? camera : this.setupOrthographic(name)
        renderer.render(scene, cameras[name])
      }
      renderer.setScissorTest(false)
    } else {
      renderer.setViewport(0, 0, width, height)
      renderer.render(scene, camera)
    }
    this.onDraw?.(cameras)
  }

  viewAt(event) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    let horizontal = (event.clientX - rect.left) / rect.width
    let vertical = (event.clientY - rect.top) / rect.height
    let name = 'iso'
    if (this.state.layout === 'quad') {
      name = vertical < 0.5 ? horizontal < 0.5 ? 'top' : 'iso' : horizontal < 0.5 ? 'front' : 'right'
      horizontal = (2 * horizontal) % 1
      vertical = (2 * vertical) % 1
    }
    return { name, camera: this.ortho[name] || this.camera, mouse: new THREE.Vector2(horizontal * 2 - 1, 1 - vertical * 2) }
  }

  pick(event) {
    const { mouse, camera } = this.viewAt(event)
    this.ray.setFromCamera(mouse, camera)
    const ghost = this.ray.intersectObjects(this.ghostMeshes, false)[0]
    if (ghost) return ghost.object.userData
    const hits = this.ray.intersectObjects(this.solids.filter(mesh => mesh.parent.visible), false)
    const hit = hits.find(({ object, point }) => !object.material.clippingPlanes || cutPlane.distanceToPoint(point) >= 0)
    return hit?.object.userData
  }

  events(canvas) {
    let start, last = 0
    canvas.addEventListener('pointerdown', event => {
      this.controls.enabled = this.viewAt(event).name === 'iso'
      start = [event.clientX, event.clientY]
    }, true)
    canvas.addEventListener('pointerup', event => {
      if (event.button !== 0 || !start || Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 4) return
      const hit = this.pick(event)
      this.onPick?.(hit?.id, hit?.ghost)
    })
    canvas.addEventListener('wheel', event => {
      const { name } = this.viewAt(event)
      this.controls.enabled = name === 'iso'
      if (name === 'iso') return
      event.preventDefault()
      this.orthoZoom[name] = THREE.MathUtils.clamp(this.orthoZoom[name] * Math.exp(-event.deltaY * 0.001), 0.4, 6)
      this.dirty = true
    }, { capture: true, passive: false })
    canvas.addEventListener('pointermove', event => {
      if (event.buttons || performance.now() - last < 38 || this.engine.busy) return
      last = performance.now()
      const id = this.pick(event)?.id
      if (id !== this.hovered) {
        this.hovered = id
        canvas.style.cursor = id ? 'pointer' : 'grab'
        this.paint()
        this.onHover?.(id)
      }
    })
    canvas.addEventListener('pointerleave', () => {
      this.hovered = null
      this.onHover?.(null)
      this.paint()
    })
  }

  diagnostics() {
    this.draw()
    this.scene.updateMatrixWorld(true)
    let hasNaNMatrix = false
    this.scene.traverse(object => { if (!object.matrixWorld.elements.every(Number.isFinite)) hasNaNMatrix = true })
    const info = this.renderer.info.render
    return { hasNaNMatrix, maxLinkagePinError_mm: measureLinkages(this.nodes, this.hand, this.engine.installed),
      dagIsAcyclic: removalOrder().length === BOM.length, brokenChains: [...this.hand.brokenChains], clamped: this.hand.clamped,
      triangleCount: info.triangles, drawCalls: info.calls, pressure_N: Object.values(this.hand.fingers).map(solution => solution.pressure),
      viewportCount: this.state.layout === 'quad' ? 4 : 1, ghostSockets: this.guides.children.length / 2 }
  }
}
