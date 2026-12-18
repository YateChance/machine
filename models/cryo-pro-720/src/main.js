import * as THREE from 'three'
import { createModel, systems } from './model.js'
import { clamp, defaults, solveKinematics, turn } from './kin.js'
import { applyPath } from './path.js'
import { createStudio, surfaceMaps, boundsFor } from './studio.js'
import { createAppearance } from './section.js'
import { sampleFilm } from './film.js'
import { createInterface } from './workbench.js'

const homeInput = { ...defaults, leftDoor: .99, rightDoor: .08, freezerDrawer: .78 }
const model = createModel()
const initial = () => ({ input: { ...homeInput }, explode: 0, scope: null, standalone: null, lab: true, clean: false, theme: 'dark_lab',
  mode: 'single', style: 'solid', window: true, strip: false, reveal: 0, selected: null, hidden: new Set(), solo: null, blocked: new Set(), removed: new Set(),
  section: { enabled: false, axis: 'X', offset_mm: 0, excludeFasteners: true }, tab: 'overview', playing: false, time: 0, running: false, notice: '' })
const state = initial(), history = []
let kin = solveKinematics(state.input), ui, ready = false
let transfer = null
const studio = createStudio(document.querySelector('#view'), model, selectPart, interrupt)
const { view, scene, camera, renderer, ground } = studio
const appearance = createAppearance(studio, model)
const groups = new Map(systems.map(group => [group.id, group]))
const guides = new THREE.Group(); guides.name = 'Smart explode lines'; scene.add(guides)
const guideMat = new THREE.LineDashedMaterial({ color: 0x67cecc, dashSize: 11, gapSize: 9, transparent: true, opacity: .34, depthWrite: false })
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x5cd6c9, opacity: .18, transparent: true, wireframe: true, depthWrite: false })
const ghost = new THREE.Group(); scene.add(ghost); ghost.userData.isGhost = true
function setCamera(options = {}) {
  const { target, ...changes } = options
  Object.assign(view, changes)
  if (target) Array.isArray(target) ? view.target.fromArray(target) : view.target.copy(target)
}
function homeView() {
  const narrow = camera.aspect < 1
  setCamera({ target: [0, 825, 79], height: narrow ? 1950 / camera.aspect : 2280, zoom: 1, azimuth: -32, elevation: 14 })
}
function interrupt() {
  state.playing = false; state.running = false
  ui?.sync(kin)
}
function refreshGuides() {
  guides.children.forEach(line => line.geometry.dispose()); guides.clear(); ghost.clear()
  if (state.explode > .04 && !state.clean) {
    for (const part of model.parts) {
      if (!part.object.visible || part.fastener || part.object.position.length() < 65) continue
      const tip = new THREE.Vector3(...part.center), path = [tip.clone()]
      for (const step of state.standalone || state.scope ? part.localPath : part.globalPath) {
        if (step.end > state.explode) break
        path.push(tip.add(new THREE.Vector3(...step.vector)).clone())
      }
      path.push(new THREE.Vector3(...part.center).add(part.object.position))
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(path), guideMat)
      line.computeLineDistances(); line.userData.isHelper = true; guides.add(line)
    }
  }
  if (state.removed.has(state.selected)) {
    const record = model.registry.get(state.selected)
    for (const mesh of record.frame.children) {
      const target = mesh.clone(); target.material = ghostMat; target.userData.isGhost = true
      target.applyMatrix4(record.frame.matrix); ghost.add(target)
    }
  }
}
function rememberFans() {
  state.input.fanDatum = { crankAngle: kin.crankAngle, ...kin.fan }
}
function solve() {
  const disabled = [...state.removed].some(id => ['ecu.inverter', 'ecu.control', 'ecu.harness', 'ecu.relay'].includes(id) || id.startsWith('comp.'))
  const broken = state.explode > 0 || [...state.removed].some(id => model.registry.get(id)?.circuit)
  const blocked = [...state.removed].some(id => /\.air\.(rotor|motor)$/.test(id))
  kin = solveKinematics({ ...state.input, power: state.input.power && !disabled, feed: state.input.feed && !broken, airflow: state.input.airflow && !blocked })
  if (!kin.active) state.running = false
  return kin
}
function render({ fit = false, live = false } = {}) {
  transfer = null
  solve()
  model.update(kin, state)
  studio.quad = state.mode === 'quad'
  appearance.refresh(state, kin, !live || state.section.enabled)
  if (!live) refreshGuides()
  if (fit) studio.fit(boundsFor(model), state.lab && !state.clean ? 1.31 : 1.14)
  const level = state.standalone ? boundsFor(model).min.y : 0
  studio.floor(Number.isFinite(level) ? level : 0, !studio.quad && !state.explode && !state.standalone && !state.strip, state.theme === 'dark_lab' ? .95 : .38)
  studio.draw(); ui?.sync(kin)
  return true
}
function reset() {
  const theme = state.theme
  Object.assign(state, initial(), { theme }); history.length = 0
  ui?.layout(); studio.resize(); homeView()
  return render()
}
function getState() {
  return { ...state, input: { ...state.input }, kin, hidden: [...state.hidden], blocked: [...state.blocked], removed: [...state.removed],
    camera: { ...view, target: view.target.toArray() } }
}
function setLabView(enabled = true, clean = false) {
  state.lab = Boolean(enabled); state.clean = Boolean(clean); ui?.layout(); studio.resize()
  if (!state.standalone && !state.explode && !state.strip && view.zoom === 1 && state.tab === 'overview') homeView()
  return render()
}
function setTheme(theme) {
  if (!['light_study', 'dark_lab'].includes(theme)) return false
  state.theme = theme; document.body.classList.toggle('light', theme === 'light_study')
  renderer.toneMappingExposure = theme === 'light_study' ? .91 : .81
  ui?.dirty(); return render()
}
function setMode(mode) {
  if (mode === 'cad' || mode === 'lab') return setLabView(mode === 'lab')
  if (!['quad', 'single', 'perspective', 'assembly', 'exploded'].includes(mode)) return false
  if (mode === 'assembly' || mode === 'exploded') return setExplode(+(mode === 'exploded'))
  state.mode = mode === 'quad' ? 'quad' : 'single'
  ui?.layout(); return render({ fit: true })
}
function setRenderStyle(style) {
  if (!['solid', 'glass', 'wireframe', 'pbr', 'normal'].includes(style)) return false
  state.style = ['pbr', 'normal'].includes(style) ? 'solid' : style
  return render()
}
function setStripShell(enabled) {
  state.reveal = 0
  state.strip = Boolean(enabled)
  if (enabled) state.window = false
  return render()
}
function setInspectionWindow(enabled) {
  state.reveal = 0
  state.window = Boolean(enabled)
  if (enabled) { state.strip = false; state.section.enabled = false }
  return render()
}
function setHidden(id, hidden = true) {
  if (!model.registry.has(id) && !groups.has(id)) return false
  if (hidden) state.hidden.add(id)
  else state.hidden.delete(id)
  return render()
}
function setSection(value, axis = 'X', offset_mm = 0) {
  const options = typeof value === 'object' ? value : { enabled: Boolean(value), axis, offset_mm }
  const merged = { ...state.section, ...options }
  merged.axis = String(merged.axis).toUpperCase()
  if (!['X', 'Y', 'Z'].includes(merged.axis) || !Number.isFinite(merged.offset_mm)) return false
  state.section = merged
  if (merged.enabled) state.window = false
  return render()
}
function park() {
  delete state.input.fanDatum
  Object.assign(state.input, { leftDoor: 0, rightDoor: 0, freezerDrawer: 0, crisperDrawer: 0, shelf: 0, tray: 0, crankAngle: 0, iceHarvest: 0 })
}
function setExplode(factor, scope = 'ALL') {
  if (!Number.isFinite(factor) || factor < 0 || factor > 1 || scope !== 'ALL' && (!scope.startsWith('SUB:') || !groups.has(scope.slice(4)))) return false
  interrupt(); state.reveal = 0; state.scope = scope === 'ALL' ? null : scope.slice(4); state.explode = factor
  if (factor) { park(); state.window = false }
  if (!state.standalone && !state.scope && factor) setCamera({ azimuth: -38, elevation: 21 })
  return render({ fit: true })
}
function setStandaloneExplode(id, factor = 0) {
  if (id != null && !groups.has(id) || !Number.isFinite(factor) || factor < 0 || factor > 1) return false
  interrupt()
  Object.assign(state, { standalone: id, scope: null, explode: factor, solo: null, strip: false, reveal: 0, selected: null, style: 'solid', window: false })
  state.hidden.clear(); state.blocked.clear(); state.section.enabled = false
  if (id || factor) park()
  if (id) setCamera({ azimuth: ['electronics_controls', 'compressor_bay'].includes(id) ? 158 : -34, elevation: id === 'freezer_drawer' ? 29 : 16 })
  else homeView()
  return render({ fit: Boolean(id || factor) })
}
function setActuatorValue(key, value) {
  if (!(key in defaults) || typeof value !== typeof defaults[key] || typeof value === 'number' && !Number.isFinite(value)) return false
  if ((state.explode > 0 && !['ambientTempC', 'rpm', 'loadKg'].includes(key)) || (key === 'crankAngle' && !kin.active)) return reject('机构已脱开，请先复装或恢复供电')
  if (key === 'crisperDrawer' && value && !kin.armsClear) return reject('请先将双门开启至 98° 以上')
  const input = { ...state.input, [key]: value }
  if (['branch', 'damper', 'feed', 'defrost', 'power', 'airflow'].includes(key)) input.fanDatum = { crankAngle: kin.crankAngle, ...kin.fan }
  try { state.input = solveKinematics(input).input } catch { return false }
  state.notice = ''; state.playing = false
  return render()
}
function preview(options = {}, input = {}) {
  if (state.removed.size && Object.keys(input).length) return reject('请先完成复装')
  interrupt(); setCamera(options)
  try { state.input = solveKinematics({ ...state.input, ...input }).input } catch { return false }
  return render()
}
function seek(time) {
  if (!Number.isFinite(time)) return false
  if (state.removed.size) return reject('请先完成复装')
  const shot = sampleFilm(clamp(time))
  state.time = clamp(time); state.window = true; state.strip = false; state.reveal = shot.reveal
  state.explode = 0; state.standalone = null; state.scope = null; state.mode = 'single'
  state.input = { ...homeInput, ...shot.input }
  setCamera({ ...shot.view, zoom: 1 }); return render()
}
let lastTime = 0
function tick(now) {
  if (!state.running && !state.playing) return
  const elapsed = Math.min(.08, Math.max(0, (now - lastTime) / 1000)); lastTime = now
  if (state.playing) seek((state.time + elapsed / 6) % 1)
  else if (kin.active) {
    state.input.crankAngle += elapsed * turn * kin.rpm / (60 * 45)
    render({ live: true })
  } else { state.running = false; ui.sync(kin); return }
  requestAnimationFrame(tick)
}
function play(enabled = true, mode = 'film') {
  if (enabled && (state.removed.size || state.explode)) return reject('请先完成复装')
  if (enabled && mode !== 'film' && !kin.active) return reject(kin.thermal.state)
  const started = state.playing || state.running
  state.playing = Boolean(enabled) && mode === 'film'; state.running = Boolean(enabled) && mode !== 'film'
  lastTime = performance.now()
  if (enabled && !started) requestAnimationFrame(tick)
  ui.sync(kin); return true
}
function reject(message) { state.notice = message; ui?.sync(kin); return false }
function selectPart(id) {
  if (id && !model.registry.has(id)) return false
  state.selected = id; state.blocked.clear(); state.notice = ''
  if (id && state.lab && /^(comp\.|fresh\.|frozen\.)/.test(id)) state.style = 'glass'
  ui?.selection(); return render()
}
function animateTransfer(part, reverse) {
  if (state.clean || state.explode || state.section.enabled) return
  const token = {}, start = performance.now()
  transfer = token
  function advance(now) {
    if (token !== transfer) return
    const fraction = clamp((now - start) / 640)
    if (fraction >= 1) { render(); return }
    part.object.visible = true
    applyPath(part, reverse ? 1 - fraction : fraction, true)
    studio.draw(); requestAnimationFrame(advance)
  }
  advance(start)
}
function disassemblePart(id) {
  const part = model.registry.get(id)
  if (!part || state.removed.has(id)) return false
  const unmet = part.blockedBy.filter(before => !state.removed.has(before))
  state.selected = id; state.blocked = new Set(unmet); interrupt()
  if (unmet.length) { render(); return reject('先拆除：' + unmet.map(key => model.registry.get(key).name).join('、')) }
  rememberFans(); state.removed.add(id); history.push(id); state.notice = '已入托盘 · ' + part.name
  ui?.selection(); render(); animateTransfer(part, false); return true
}
function reassemblePart(id) {
  if (!state.removed.has(id)) return false
  if (history.at(-1) !== id) return reject('须按拆卸逆序复装：' + model.registry.get(history.at(-1)).name)
  rememberFans(); state.removed.delete(id); history.pop(); state.blocked.clear(); state.notice = ''; state.selected = id
  ui?.selection(); render(); animateTransfer(model.registry.get(id), true); return true
}
function stepAssembly(direction = 1, all = false) {
  if (direction < 0) {
    if (!history.length) return false
    if (all) { state.removed.clear(); history.length = 0; state.selected = null; state.blocked.clear(); state.notice = ''; return render() }
    return reassemblePart(history.at(-1))
  }
  const next = model.order.filter(id => !state.removed.has(id) && (!state.standalone || model.registry.get(id).subassemblyId === state.standalone))
  if (!next.length) return false
  if (all) {
    interrupt(); park()
    for (const id of next) { state.removed.add(id); history.push(id) }
    state.selected = history.at(-1); state.notice = '拆卸完成'; return render()
  }
  return disassemblePart(next[0])
}
function getBOMSummary() {
  return systems.map(group => ({ ...group, count: model.parts.filter(part => part.subassemblyId === group.id).length }))
}
function runDiagnostics() {
  const valid = model.parts.every(part => part.frame.matrixWorld.elements.every(Number.isFinite))
  return { ok: valid && kin.piston.residual < 1e-7, pistonResidualMm: kin.piston.residual, parts: model.parts.length, meshCount: model.parts.reduce((sum, part) => sum + part.frame.children.length, 0), drawCalls: renderer.info.render.calls }
}
const app = { get ready() { return ready }, studio, scene, camera, renderer, model, getState, getBOM: model.bom, getBOMSummary, runDiagnostics,
  setExplode, setStandaloneExplode, setTheme, setActuatorValue, setSection, setRenderStyle, setMode, setStripShell, setInspectionWindow, setHidden, setLabView, selectPart, disassemblePart, reassemblePart, stepAssembly, reset, preview, seek, play }
window.__CAD_APP__ = app
async function start() {
  await surfaceMaps(model.palette, TEXTURE_DATA)
  ui = createInterface(app, state, { render, interrupt, homeView, setCamera, park })
  ui.layout(); studio.resize(); homeView(); render()
  await Promise.all([document.fonts.ready, renderer.compileAsync(scene, camera)])
  ui.thumbnails(); render(); ready = true
  new ResizeObserver(() => { studio.resize(); studio.draw() }).observe(document.querySelector('#stage'))
}
start().catch(error => { console.error(error); document.body.dataset.error = error.message })
