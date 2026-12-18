import {Vector3, Vector4} from 'three'
import {checkFrameBinding, invalid} from './anti_cheat.mjs'
import {corners, finiteWorld, geometryChecks, point, visible} from './geometry_checks.mjs'
import {gearSelection, motionChecks} from './mechanics_checks.mjs'
import {explodeChecks, serviceChecks} from './assembly_checks.mjs'

export function bind() {
  const app = window.__CAD_APP__, canvas = document.querySelector('#view')
  if (!app?.scene?.isScene || !app.root?.isObject3D || !app.camera?.isPerspectiveCamera || !app.renderer?.isWebGLRenderer || app.renderer.domElement !== canvas || app.scene.getObjectById(app.root.id) !== app.root) invalid('Unbound scene, camera, root or canvas')
  const command = (name, ...args) => {
    try {
      const result = app[name](...args)
      return result instanceof Promise ? result.catch(() => invalid(`Command failed: ${name}`)) : result
    } catch { invalid(`Command failed: ${name}`) }
  }
  command('play', false)
  command('setMotionPreset', 'still')
  command('setLabView', true, true)
  command('setCameraPreset', 'hero')
  const parts = new Map(), meshes = []
  app.root.traverse(node => {
    if (!node.isMesh) return
    const id = node.userData.partId
    if (!id || !node.geometry?.isBufferGeometry || !node.material?.isMaterial) invalid('Missing physical part binding')
    if (!parts.has(id)) parts.set(id, [])
    parts.get(id).push(node)
    meshes.push(node)
  })
  const bom = command('getBOM')
  if (!Array.isArray(bom) || !meshes.length || meshes.length > 8000 || bom.length > 2000) invalid('Missing or unbounded physical catalogue')
  const byId = new Map(bom.map(item => [item.instanceId, item]))
  const matrix = id => {
    const mesh = parts.get(id)?.[0]
    if (!mesh) invalid('Missing physical datum: ' + id)
    return mesh.matrixWorld
  }
  for (const key of corners) matrix(key + '-tire')
  const context = {app, canvas, command, parts, byId, meshes, bom, matrix}
  const proof = checkFrameBinding(context)
  const references = new Map(meshes.map(mesh => [mesh, mesh.geometry]))
  function verifyBinding() {
    finiteWorld(app.root)
    const current = new Set()
    app.root.traverse(node => { if (node.isMesh) current.add(node) })
    if (meshes.some(mesh => !current.has(mesh) || references.get(mesh) !== mesh.geometry)) invalid('Changed physical binding during collection')
  }
  function section() {
    const fasteners = meshes.filter(mesh => byId.get(mesh.userData.partId)?.category === 'fastener')
    const cut = mesh => !!mesh.material.clippingPlanes?.length
    const clipped = meshes.filter(cut)
    const plane = clipped[0]?.material.clippingPlanes[0]
    return {enabled: app.renderer.localClippingEnabled, clipped: clipped.length, exempt: fasteners.filter(mesh => !cut(mesh)).length, total: fasteners.length, offset: plane?.constant, structural: parts.get('fender-L')?.every(cut) && parts.get('floor')?.every(cut)}
  }
  function quad() {
    const {renderer, scene} = app, projections = []
    const before = scene.onBeforeRender, after = scene.onAfterRender
    let start
    scene.onBeforeRender = function (...args) {
      const counters = window.__frameReadback(canvas)
      start = counters.arrays + counters.elements
      before.apply(this, args)
    }
    scene.onAfterRender = function (...args) {
      const camera = args[2], view = renderer.getViewport(new Vector4()), counters = window.__frameReadback(canvas)
      const axis = camera.getWorldDirection(new Vector3()).toArray()
      const ortho = !!camera.isOrthographicCamera && Math.abs(camera.projectionMatrix.elements[15] - 1) < 1e-6
      projections.push({axis, ortho, perspective: !!camera.isPerspectiveCamera, view: view.toArray(), draws: counters.arrays + counters.elements - start, scissor: renderer.getScissorTest()})
      after.apply(this, args)
    }
    try { command('render') } finally { scene.onBeforeRender = before; scene.onAfterRender = after }
    const directions = [[0, -1, 0], [0, 0, -1], [1, 0, 0]]
    const orthographic = directions.every(axis => projections.some(item => item.ortho && new Vector3(...axis).dot(new Vector3(...item.axis)) > .999))
    const perspective = projections.some(item => item.perspective && item.axis.every(value => Math.abs(value) > .1))
    const tiled = projections.length === 4 && projections.every(({view, draws, scissor}) => scissor && draws > 100 && Math.abs(view[2] * 2 - canvas.width) < 2 && Math.abs(view[3] * 2 - canvas.height) < 2) && new Set(projections.map(item => item.view.slice(0, 2).join(','))).size === 4
    return {checks: {orthographic, perspective, tiled, singleCanvas: document.querySelectorAll('canvas').length === 1}, values: {projections}}
  }
  return {
    geometry: () => geometryChecks(context),
    proof: () => proof.next().value,
    gearSelection: () => gearSelection(context),
    motion: () => motionChecks(context),
    service: () => serviceChecks(context),
    explode: () => explodeChecks(context),
    cad() {
      command('setMode', 'assembly')
      command('setLabView', true, false)
    },
    offset: () => point(matrix('FL-tire')).x,
    isolated: group => [...parts].every(([id, list]) => list.every(mesh => visible(mesh) === (byId.get(id)?.subassemblyId === group))),
    returnCar: () => command('setStandaloneExplode', null, 0),
    section,
    quad() {
      command('setLabView', true, true)
      verifyBinding()
      return quad()
    },
    render(index) {
      command('setMode', 'assembly')
      command('setStandaloneExplode', null, 0)
      command('setMotionPreset', 'still')
      command('setLabView', true, true)
      if (index === 1) command('setCameraPreset', 'hero')
      if (index === 2) command('setCameraPreset', 'macro')
      if (index === 3) { command('setExplode', 1); command('setCameraPreset', 'iso') }
      if (index === 4) command('setStandaloneExplode', 'powertrain_v12', .76)
      if (index === 5) {
        command('setStandaloneExplode', 'wheels_brakes', 1)
        const centre = point(matrix('FL-bearing')).lerp(point(matrix('FL-lock')), .54)
        app.camera.position.copy(centre).addScaledVector(new Vector3(.68, .38, 1).normalize(), 3500)
        app.camera.lookAt(centre)
        app.camera.updateMatrixWorld(true)
      }
      verifyBinding()
      command('render')
    }
  }
}
