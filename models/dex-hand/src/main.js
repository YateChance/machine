import { AssemblyEngine } from './assembly/assembly-engine.js'
import { PRESETS, TARGETS, clamp01, solveHand } from './kinematics/hand-solver.js'
import { BOM } from './spec/hand-bom.js'
import { CadStage } from './viewport/cad-stage.js'
import { WorkbenchUI, createShell } from './ui/workbench-ui.js'

const state = {
  mode: 'assembly', style: 'pbr_edges', layout: 'single', preset: 'iso', selected: null, hidden: new Set(), ghost: new Set(), isolate: null,
  shadows: true, grid: true, labels: true, lines: true, explode: 0, scope: 'ALL', freeze: 'zero', flat: false,
  values: [...PRESETS.open_rest], motion: 'open_rest', playing: false, target: null,
  section: { enabled: false, axis: 'z', offset_mm: 0, excludeFasteners: true }
}
const engine = new AssemblyEngine()
const stage = new CadStage(createShell(), state, engine, solveHand())
let ui, frozen, clock = 0

function pose() {
  const resting = state.mode === 'exploded' && state.freeze === 'zero'
  const hand = resting ? solveHand(PRESETS.open_rest, { installed: engine.installed }) : state.mode === 'exploded' && frozen ? frozen :
    solveHand(state.values, { installed: engine.installed, previous: stage.hand, target: state.mode === 'motion' ? TARGETS[state.target] : null })
  stage.applyPose(hand)
}

function render({ fit = false, dynamic = false } = {}) {
  if (fit) stage.fit()
  if (dynamic) ui.dynamic()
  else ui.refresh()
  stage.draw()
}

function setMode(mode) {
  if (engine.busy) return false
  if (mode === 'exploded' && state.mode !== mode) frozen = stage.hand
  if (state.mode !== mode) {
    state.selected = null
    state.preset = 'iso'
    state.isolate = null
    engine.blocked = []
    document.getElementById('properties').scrollTop = 0
  }
  state.mode = mode
  state.playing = false
  state.section.enabled = mode === 'section'
  state.flat = false
  state.explode = mode === 'exploded' ? state.explode || 0.55 : 0
  pose()
  render({ fit: true })
  return true
}

function inTray(action) {
  if (state.mode !== 'disassemble' && !setMode('disassemble')) return { ok: false, busy: true }
  return action()
}

const api = {
  getBOMSummary: () => engine.summary(),
  getBOM: () => structuredClone(BOM),
  setMode,
  setRenderStyle(style) { state.style = style; stage.paint(); render() },
  setViewportLayout(layout) { state.layout = layout; stage.layout(); render({ fit: true }) },
  setCameraPreset(preset) { state.preset = preset; render({ fit: true }) },
  setExplode(factor, scope = 'ALL', dynamic = false) {
    if (state.mode !== 'exploded') setMode('exploded')
    state.flat = false
    state.explode = clamp01(factor)
    state.scope = scope
    stage.layout()
    if (dynamic) document.querySelector('[data-field=explode]').style.setProperty('--level', `${state.explode * 100}%`)
    render({ fit: true, dynamic })
  },
  setExplodeBasis(basis) { state.freeze = basis; pose(); render({ fit: true }) },
  setFlatLayCatalog(enabled) {
    if (state.mode !== 'exploded') setMode('exploded')
    state.flat = enabled
    stage.layout()
    render({ fit: true })
  },
  setAssemblyGuide(enabled) {
    return inTray(() => {
      if (engine.busy) return
      engine.guide = enabled
      engine.blocked = []
      stage.layout()
      render()
    })
  },
  disassemblePart: (id, options) => inTray(() => engine.remove(id, options)),
  disassembleStep: options => inTray(() => engine.step(false, options)),
  reassembleStep: options => inTray(() => engine.step(true, options)),
  assembleAll: options => inTray(() => engine.all(true, options)),
  disassembleAll: options => inTray(() => engine.all(false, options)),
  setMotionPreset(name) {
    if (!PRESETS[name]) return false
    if (state.mode !== 'motion') setMode('motion')
    state.motion = name
    state.values = [...PRESETS[name]]
    state.playing = name === 'finger_wave'
    clock = 0
    pose()
    render({ fit: true })
    return true
  },
  setActuatorValue(id, normalized) {
    if (state.mode !== 'motion') setMode('motion')
    if (!/^ACT-[1-6]$/.test(id)) return false
    state.motion = 'custom'
    state.playing = false
    state.values[Number(id.slice(4)) - 1] = clamp01(normalized)
    pose()
    render({ dynamic: true })
    return true
  },
  setGraspTarget(name) {
    state.target = TARGETS[name] ? name : null
    pose()
    render({ fit: true })
  },
  stepSimulation(dtSeconds) {
    if (state.mode !== 'motion') return
    clock += Math.max(0, Number(dtSeconds) || 0)
    if (state.playing || state.motion === 'finger_wave') {
      state.values = (PRESETS[state.motion] || PRESETS.power_grasp).map((value, index) => state.motion === 'finger_wave'
        ? (index === 0 ? 0.2 : 0.46 + 0.44 * Math.sin(clock * 2.8 - index * 0.87))
        : (state.motion === 'open_rest' ? 0.85 : value) * (1 + Math.cos(clock * 1.9)) * 0.5)
    }
    pose()
    render({ dynamic: true })
  },
  setSection({ enabled, axis = 'x', offset_mm = 0, excludeFasteners = true }, dynamic = false) {
    state.section = { enabled, axis, offset_mm, excludeFasteners }
    if (enabled && state.mode !== 'section') return setMode('section')
    if (!enabled && state.mode === 'section') return setMode('assembly')
    stage.paint()
    render({ dynamic })
  },
  runDiagnostics: () => stage.diagnostics(),
  getState: () => ({ ...state, hidden: [...state.hidden], ghost: [...state.ghost], removed: [...engine.removed], busy: engine.busy,
    guide: engine.guide, angles: Object.fromEntries(Object.entries(stage.hand.fingers).map(([key, solution]) => [key, solution.relative])),
    spin: Object.fromEntries(Object.entries(stage.hand.fingers).map(([key, solution]) => [key, solution.spin])) })
}

ui = new WorkbenchUI(stage, api)
engine.onChange = () => {
  pose()
  if (!engine.busy || engine.flights.size === 1) stage.fit()
  ui.refresh()
}
let last = performance.now()
function animate(now) {
  const elapsed = Math.min(0.08, (now - last) / 1000)
  last = now
  if (engine.busy) {
    engine.tick(now)
    if (engine.busy) stage.layout()
  } else if (state.playing) api.stepSimulation(elapsed)
  if (engine.blocked.length && state.mode === 'disassemble') {
    for (const id of engine.blocked) {
      const node = stage.nodes.get(id)
      for (const mesh of node.group.children) if (mesh.isMesh) mesh.material.emissiveIntensity = 1.2 + Math.sin(now / 143)
    }
    stage.dirty = true
  }
  stage.draw()
  requestAnimationFrame(animate)
}
render({ fit: true })
window.__CAD_APP__ = api
requestAnimationFrame(animate)
