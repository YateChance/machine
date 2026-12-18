import { createModel } from './model.js'
import { clamp, defaults, limits, turntable } from './kin.js'
import { textureLoads } from './materials.js'
import { createStudio, views } from './studio.js'
import { bindUI, get, thumbnails } from './ui.js'

const model = createModel({ fleetMode: 'flagship_only' })
const studio = createStudio(get('#model'), model)
const { scene, camera, renderer } = studio
const state = { input: { ...defaults }, explode: 0, standalone: null, theme: 'dark_lab', style: 'pbr_clean',
  preset: 'hero', clean: false, selected: null, section: null, playing: false, orbiting: false,
  armorOpacity: 1, fleetMode: 'flagship_only', plume: false }
const hidden = new Set()
let refresh = () => {}, frame, snapshot
function draw(reframe = false) {
  snapshot = model.pose(state)
  for (const part of model.parts) if (hidden.has(part.subassemblyId)) part.object.visible = false
  studio.effects(state.standalone === 'quiet_armor_plates' ? 1 : state.armorOpacity, state.plume && !state.explode && !state.section)
  if (reframe) studio.fit()
  studio.draw(true)
  refresh()
}
function play(enabled = true) {
  cancelAnimationFrame(frame)
  state.orbiting = false
  state.playing = !!enabled
  if (enabled) {
    const start = performance.now(), initial = state.explode, end = initial > .999 ? 0 : 1
    function tick(time) {
      const progress = clamp((time - start) / (6800 * Math.abs(end - initial)))
      setExplode(initial + (end - initial) * progress)
      if (progress < 1) frame = requestAnimationFrame(tick)
      else play(false)
    }
    frame = requestAnimationFrame(tick)
  }
  refresh()
  return state.playing
}
function setFleetMode(mode) {
  if (!['fleet', 'flagship_only'].includes(mode)) return false
  play(false)
  state.fleetMode = mode
  state.standalone = null
  state.preset = 'hero'
  hidden.clear()
  select(null)
  studio.setPreset('hero')
  draw(true)
  return true
}
function setArmorOpacity(value) {
  if (!Number.isFinite(value) || value < 0 || value > 1) return false
  state.armorOpacity = value
  hidden.delete('quiet_armor_plates')
  if (state.standalone === 'quiet_armor_plates') state.standalone = null
  if (!value && model.registry.get(state.selected)?.subassemblyId === 'quiet_armor_plates') select(null)
  draw()
  return true
}
function setPlume(enabled) {
  if (typeof enabled !== 'boolean') return false
  state.plume = enabled
  draw()
  return true
}
function renderOrbit(progress) {
  const { input, azimuth, elevation, explode } = turntable(progress)
  state.input = input
  state.explode = explode
  state.preset = 'hero'
  Object.assign(studio.view, { azimuth, elevation, roll: 0 })
  camera.fov = views.hero.fov
  draw(true)
}
function orbit(enabled) {
  play(false)
  if (!enabled) return true
  setStandaloneExplode(null, 0)
  state.orbiting = true
  const start = performance.now()
  const tick = now => {
    renderOrbit(((now - start) / 24000) % 1)
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return true
}
function setExplode(factor, scope = 'ALL') {
  if (!Number.isFinite(factor) || factor < 0 || factor > 1 || scope !== 'ALL') return false
  if (factor && state.preset !== 'hero') {
    state.preset = 'hero'
    studio.setPreset('hero')
  }
  state.explode = factor
  draw(true)
  return true
}
function setStandaloneExplode(id, factor = 0) {
  if (id !== null && !model.systems.some(system => system.id === id)) return false
  if (!Number.isFinite(factor) || factor < 0 || factor > 1) return false
  play(false)
  hidden.clear()
  state.standalone = id
  state.selected = null
  studio.highlight(null)
  state.preset = id ? null : 'hero'
  if (!state.clean) studio.setPreset('hero')
  state.explode = factor
  draw(true)
  return true
}
function setKinematics(input) {
  if (state.explode || Object.entries(input).some(([key, value]) => !Object.hasOwn(limits, key) || !Number.isFinite(value) || value < limits[key][0] || value > limits[key][1])) return false
  Object.assign(state.input, input)
  draw()
  return true
}
function setRenderStyle(style) {
  if (state.section && ['matcap', 'zebra'].includes(style)) setSection({ enabled: false })
  if (!studio.setStyle(style)) return false
  state.style = style
  refresh()
  return true
}
function setTheme(theme) {
  if (!['light_study', 'dark_lab'].includes(theme)) return false
  state.theme = theme
  document.documentElement.classList.toggle('light', theme === 'light_study')
  studio.theme(theme)
  studio.draw()
  refresh()
  return true
}
function setCameraPreset(name) {
  if (!Object.hasOwn(views, name)) return false
  play(false)
  if (state.standalone || hidden.size || state.explode && views[name].height) setStandaloneExplode(null, 0)
  state.preset = name
  studio.setPreset(name)
  studio.draw()
  refresh()
  return true
}
function setSection(options) {
  if (options.enabled && ['matcap', 'zebra'].includes(state.style)) setRenderStyle('clay')
  if (!studio.section(options)) return false
  state.section = options.enabled === false ? null : options
  draw()
  refresh()
  return true
}
function select(id) {
  if (id && !model.registry.has(id)) return false
  state.selected = id
  studio.highlight(id)
  refresh()
  return true
}
function tree(open) {
  get('#systems').hidden = !open
  get('#tree').setAttribute('aria-expanded', open)
  refresh()
  return true
}
function toggleSystem(id) {
  if (!model.systems.some(item => item.id === id)) return false
  if (id === 'escort_fleet' && state.fleetMode === 'flagship_only' && !state.standalone) return setFleetMode('fleet')
  if (id === 'quiet_armor_plates' && !state.armorOpacity) return setArmorOpacity(1)
  if (state.standalone) {
    for (const system of model.systems) if (system.id !== state.standalone) hidden.add(system.id)
    state.standalone = null
  }
  if (hidden.has(id)) hidden.delete(id)
  else if (hidden.size < model.systems.length - 1) hidden.add(id)
  else return false
  if (state.selected && hidden.has(model.registry.get(state.selected).subassemblyId)) select(null)
  draw(true)
  return true
}
function reset() {
  play(false)
  Object.assign(state, { armorOpacity: 1, fleetMode: 'flagship_only', plume: false })
  state.input = { ...defaults }
  if (state.section) setSection({ enabled: false })
  setStandaloneExplode(null, 0)
  if (state.clean) { studio.setPreset('hero'); studio.draw() }
  tree(false)
  return true
}
function setLabView(enabled, clean = false) {
  state.clean = clean
  document.body.classList.toggle('clean', clean)
  studio.setClean(clean)
  tree(!enabled && !clean)
  if (state.preset && !state.standalone) studio.setPreset(state.preset)
  studio.draw()
  return true
}
function preview(view, input = {}) {
  if (Object.keys(input).length && !setKinematics(input)) return false
  for (const key of ['azimuth', 'elevation', 'height', 'zoom']) if (Number.isFinite(view[key])) studio.view[key] = view[key]
  if (view.target) studio.view.target.set(...view.target)
  studio.draw()
  return true
}
function runDiagnostics() {
  const { stats } = model
  const valid = model.registry.size === stats.partCount && stats.flatFaces > 0 && stats.maxFlatPanelDistortionDeg < 1 &&
    stats.pipes.every(pipe => !pipe.bendViolation) && snapshot.hydraulic.overlap > 0 && snapshot.hydraulic.residual < 1e-8 && model.parts.every(part => part.volumeM3 > 0)
  return { ...stats, hydraulic: snapshot.hydraulic, ok: valid }
}
const app = {
  ready: false, scene, renderer, camera, studio, model, setExplode, setStandaloneExplode, setKinematics,
  setTheme, setRenderStyle, setCameraPreset, setSection, setLabView, play, preview, reset, runDiagnostics, select, toggleSystem, tree,
  setFleetMode, setArmorOpacity, setArmorVisible: visible => typeof visible === 'boolean' && setArmorOpacity(visible ? 1 : 0), setPlume, orbit,
  setCamera: (position, target, fov) => studio.cameraAt(position, target, fov),
  getState: () => structuredClone({ ...state, kin: snapshot, hidden: [...hidden] }),
  getBOM: () => model.parts.map(({ object, frame, ...properties }) => properties),
  getBOMSummary: () => model.systems.map(system => ({ ...system, count: model.parts.filter(part => part.subassemblyId === system.id).length })),
  setActuatorValue: (key, value) => setKinematics({ [key]: value }),
  setMode: mode => ['lab', 'cad'].includes(mode) && setLabView(mode === 'lab'),
  seek(progress) {
    if (!Number.isFinite(progress) || progress < 0 || progress > 1) return false
    play(false)
    renderOrbit(progress)
    return true
  }
}
window.__CAD_DEBUG__ = window.__CAD_APP__ = app
refresh = bindUI(app, state)
async function start() {
  await Promise.all([document.fonts.ready, ...textureLoads])
  await renderer.compileAsync(scene, camera)
  draw()
  thumbnails(studio)
  await Promise.all([...document.images].map(image => image.decode()))
  await new Promise(resolve => requestAnimationFrame(resolve))
  app.ready = true
}
window.addEventListener('resize', () => {
  studio.resize()
  studio.theme(state.theme)
  if (state.preset && !state.standalone) studio.setPreset(state.preset)
  else studio.fit()
  studio.draw()
})
start()
