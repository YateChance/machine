import * as THREE from 'three'
import { createStudio, createMaterials } from './studio.js'
import { createModel, systems } from './model.js'
import { clamp, smooth, solveKinematics, slowMotion } from './kin.js'
import { render as film } from './film.js'
import { get, modes, createConsole, compass, compassPick, drawLabels } from './console.js'
import { workbench } from './workbench.js'
import { cameraPresets, frameScene, makeThumbnails, setOrientation, visualLayers } from './viewports.js'
import { diagnose } from './diagnostics.js'
import { icon } from './icons.js'

const defaults = () => ({ rpm: 1200, steer: 0, bump: 0, crank: 0, gear: 3, door: 0, wing: 0 })
const initialSection = () => ({ enabled: false, axis: 'X', offset_mm: 0, excludeFasteners: true })
const state = { lab: true, clean: false, mode: 'assembly', style: 'pbr_clean', theme: 'dark_lab', section: initialSection(),
  standalone: null, stripped: false, explode: 0, scope: 'ALL', selected: null, flat: false, input: defaults(), preset: 'hero',
  hidden: new Set(), xray: new Set(), pulse: new Set(), rotate: false, labels: true, guides: true, grid: true, glassCylinder: 0,
  pop: '', brokenChains: [], playing: false, tour: false, auto: false, focus: null }

async function start() {
  const studio = createStudio(get('view')), { renderer, scene, camera, view } = studio
  const materials = await createMaterials(), model = createModel(materials)
  for (const item of model.parts) Object.assign(item, SUPPORT_MAP[item.id])
  scene.add(model.root)
  await Promise.all([studio.warmShaders(), document.fonts.ready])
  const images = makeThumbnails(studio, model), layers = visualLayers(studio, model, materials)
  const hud = createConsole(state, model, images), bench = workbench(state, model, images)
  const canvas = renderer.domElement, raycaster = new THREE.Raycaster(), pointers = new Map()
  let kin, toastTimer, blinkTimer, tween, transfer, ghostId, tourStart = 0, idleSince = performance.now(), lastFrame = 0
  let frameCount = 0, slow = 0, dirty = true, labelsDirty = true
  const now = () => performance.now()
  const system = () => systems.find(entry => state.standalone === entry.id)
  const inScope = item => (!state.standalone || item.subassemblyId === state.standalone) && !(state.stripped && (item.system === 5 || item.doorTrim))
  const thumbnailKeys = new Map(), pendingCards = new Set()
  let nextCard = 0
  function queueCards() {
    const { crank, steer, bump, gear, door, wing } = kin
    const poses = [crank, [crank, gear], [steer, bump], bump, [steer, bump, crank, gear], [door, wing], 0, [steer, door, kin.shiftLights], 0, 0, [steer, bump]]
    const removed = systems.map(() => [])
    for (const id of model.removed) removed[model.registry.get(id).system].push(id)
    for (const system of systems) {
      const { index, id } = system
      const exploded = (!state.standalone || state.standalone === id) && (state.scope === 'ALL' || state.scope === `SUB:${id}`)
      const key = [poses[index], removed[index], exploded ? state.explode : 0, exploded && state.explode ? state.standalone || state.scope : '', state.theme].join('|')
      if (thumbnailKeys.has(id) && thumbnailKeys.get(id) !== key) pendingCards.add(system)
      thumbnailKeys.set(id, key)
    }
  }
  function updateCard() {
    const system = pendingCards.values().next().value
    pendingCards.delete(system)
    makeThumbnails(studio, model, [system], images)
    for (const image of document.querySelectorAll(`.system[data-action="sub:${system.id}"] img`)) image.src = images[system.index]
  }
  function toast(message) {
    clearTimeout(toastTimer); get('toast').textContent = message
    toastTimer = setTimeout(() => { get('toast').textContent = '' }, 2300)
  }
  function draw(reframe = true, refresh = true) {
    kin = solveKinematics(state.input)
    state.brokenChains = model.update(kin, state)
    const bar = model.registry.get('shiftBar')
    for (const diode of bar.frame.children) {
      const { shiftIndex, materialId } = diode.userData
      if (shiftIndex == null || ![materials[materialId], materials.dark].includes(diode.material)) continue
      diode.material = shiftIndex < kin.shiftLights ? materials[materialId] : materials.dark
    }
    if (transfer) {
      const item = model.registry.get(transfer.id)
      const position = transfer.amount
      item.object.visible = true
      item.object.position.addScaledVector(transfer.axis, 290 * smooth(position, 0, .47))
      item.object.position.y += 88 * Math.sin(Math.PI * smooth(position, .47, 1))
      item.object.position.x += 520 * smooth(position, .47, 1)
      item.object.scale.setScalar(1 - .94 * smooth(position, .62, 1))
      item.object.updateMatrixWorld(true)
    }
    if (reframe && !state.focus) frameScene(studio, model, state)
    view.quad = state.mode === 'quad'
    studio.ground.visible = state.grid
    layers.lines(state)
    if (ghostId && refresh) layers.ghost(ghostId)
    if (!state.clean && !state.tour && !transfer && !state.flat) queueCards()
    studio.draw()
    if (!state.clean) {
      if (state.lab && (studio.quality < 3 || frameCount % 2 === 0)) hud.telemetry(kin)
      if (refresh || labelsDirty) {
        compass(camera, state)
        drawLabels(state, studio, model)
        labelsDirty = false
      }
      if (state.playing && state.mode === 'motion' && !state.lab && frameCount % 10 === 0) updateStats()
    }
    dirty = false
  }
  function updateStats() {
    const info = get('live-stats')
    if (info) info.textContent = `${kin.speed.toFixed(1)} km/h · ${kin.rpm} rpm`
  }
  function refresh({ fit = true, appearance = true, resize = false } = {}) {
    if (appearance) layers.appearance(state)
    hud.updateUI()
    if (resize) studio.resize()
    draw(fit)
    bench.render()
  }
  function orient(preset) {
    state.preset = preset || 'custom'
    state.focus = null
    setOrientation(view, system()?.index, preset)
  }
  function takeControl() {
    idleSince = now()
    if (state.tour) {
      state.tour = false
      get('tour-cursor').style.display = 'none'
      canvas.style.opacity = '1'
      refresh()
    }
    tween = null
  }
  function setCameraPreset(preset) {
    const aliases = { clean: 'hero', engine: 'bay', engine_bay: 'bay', rear_macro: 'bay', front_left: 'hero', rear_left: 'rear', isometric: 'iso', left: 'side' }
    const key = aliases[preset] ?? preset
    if (key && !cameraPresets[key]) return false
    state.pop = ''
    orient(key)
    refresh({ appearance: false })
    return true
  }
  function setTheme(theme) {
    if (!['dark_lab', 'light_study'].includes(theme)) return false
    state.theme = theme
    studio.setTheme(theme === 'light_study')
    refresh({ appearance: false })
    return true
  }
  function setLabView(enabled, clean = false) {
    state.lab = Boolean(enabled); state.clean = Boolean(clean); state.pop = ''
    refresh({ resize: true })
  }
  function setRenderStyle(style) {
    if (!['pbr_clean', 'pbr_edges', 'glass_cutaway', 'xray', 'clay'].includes(style)) return false
    state.style = style; refresh(); return true
  }
  function setMode(mode, interactive = false) {
    if (!modes[mode]) return false
    state.mode = mode; state.flat = false; state.focus = null
    state.section.enabled = mode === 'section'
    state.pop = interactive && state.lab ? mode === 'motion' ? 'motion' : ['section', 'disassemble', 'exploded'].includes(mode) ? 'mode' : '' : ''
    if (mode === 'assembly') {
      state.explode = 0; state.scope = 'ALL'; state.playing = false
      state.style = state.lab ? 'pbr_clean' : 'pbr_edges'
    }
    if (mode === 'quad') { orient('iso'); state.rotate = false }
    if (mode === 'motion') state.playing = true
    if (mode === 'exploded' && !state.explode) {
      if (interactive) animate('explode', .65, 1250)
      else state.explode = .65
    }
    if (mode === 'disassemble' && state.playing) state.playing = false
    if (mode !== 'disassemble') { ghostId = null; layers.ghost(null) }
    refresh(); return true
  }
  function setSection(values = {}) {
    const section = { ...state.section, ...values }
    section.axis = section.axis.toUpperCase()
    if (!['X', 'Y', 'Z'].includes(section.axis) || !Number.isFinite(section.offset_mm)) return false
    state.section = section
    if (section.enabled) state.mode = 'section'
    else if (state.mode === 'section') state.mode = 'assembly'
    refresh(); return true
  }
  function setExplode(factor, scope = 'ALL') {
    if (!Number.isFinite(factor) || scope !== 'ALL' && !systems.some(entry => `SUB:${entry.id}` === scope)) return false
    state.explode = clamp(factor); state.scope = scope; state.flat = false; state.focus = null
    if (['assembly', 'exploded'].includes(state.mode)) state.mode = factor ? 'exploded' : 'assembly'
    refresh({ appearance: false }); return true
  }
  function setStandaloneExplode(id, factor = 0) {
    if (id && !systems.some(entry => entry.id === id)) return false
    state.standalone = id || null; state.stripped = false; state.scope = 'ALL'; state.explode = clamp(factor); state.flat = false
    state.selected = null; state.pop = ''; state.rotate = false
    if (state.mode !== 'section' && state.mode !== 'disassemble' && state.mode !== 'motion') state.mode = factor ? 'exploded' : 'assembly'
    if (id) for (const item of model.parts.filter(inScope)) state.hidden.delete(item.id)
    ghostId = null; layers.ghost(null)
    orient(id ? null : 'hero')
    refresh(); return true
  }
  function setChassisStrip(enabled = true) {
    state.stripped = Boolean(enabled); state.standalone = null; state.selected = null; state.pop = ''
    state.scope = 'ALL'; state.flat = false; state.explode = 0; state.mode = 'assembly'; state.section.enabled = false
    state.hidden.clear(); state.xray.clear(); state.style = 'pbr_clean'
    ghostId = null; layers.ghost(null); orient('hero')
    if (state.stripped) view.elevation = 36
    refresh(); return true
  }
  function setFlatLayCatalog(enabled) {
    state.flat = Boolean(enabled); state.explode = 0; state.mode = state.flat ? 'exploded' : 'assembly'
    if (state.flat) { model.catalog(state.standalone); orient('top') }
    else orient(state.standalone ? null : 'hero')
    refresh()
  }
  function setMotionPreset(preset) {
    const values = { idle: defaults(), limit: { rpm: 9000, bump: 28, steer: 1, wing: 1, gear: 7 }, doors: { door: 1, wing: 1 },
      cruise: { rpm: 4200, gear: 5, bump: 0, steer: 0 }, steering: { steer: 1 }, suspension: { bump: 28 } }
    if (!values[preset]) return false
    Object.assign(state.input, values[preset]); refresh({ appearance: false }); return true
  }
  function setActuatorValue(id, value) {
    const keys = { throttle: 'rpm', engine: 'rpm', steering: 'steer', suspension: 'bump', doors: 'door', scissorDoors: 'door', spoiler: 'wing' }
    const key = keys[id] || id, unit = clamp(value)
    if (!Object.hasOwn(state.input, key) || !Number.isFinite(unit)) return false
    state.input[key] = ({ rpm: Math.round(600 + 8400 * unit), steer: 2 * unit - 1, bump: (2 * unit - 1) * 28,
      gear: 1 + Math.round(unit * 6), crank: 4 * Math.PI * unit })[key] ?? unit
    refresh({ appearance: false }); return true
  }
  function play(enabled = true) {
    state.playing = Boolean(enabled); lastFrame = now(); hud.updateUI(); return state.playing
  }
  function animate(key, target, duration = 620) {
    const source = key === 'explode' ? state : state.input
    if (key === 'explode') {
      state.flat = false; state.focus = null
      if (['assembly', 'exploded'].includes(state.mode)) state.mode = target ? 'exploded' : 'assembly'
    }
    tween = { source, key, target, duration, start: now(), from: source[key] }
    hud.updateUI()
  }
  function select(id) {
    if (id && !model.registry.has(id)) return
    state.selected = id || null; state.pop = ''
    if (state.selected) bench.expand(model.registry.get(id).subassemblyId)
    if (model.removed.has(id)) { ghostId = id; layers.ghost(id) }
    else if (id) { ghostId = null; layers.ghost(null) }
    refresh({ fit: false })
  }
  function reset() {
    takeControl()
    state.hidden.clear(); state.xray.clear(); state.pulse.clear()
    Object.assign(state, { standalone: null, stripped: false, selected: null, mode: 'assembly', flat: false, scope: 'ALL', explode: 0,
      section: initialSection(), input: defaults(), playing: false, rotate: false, pop: '', style: state.lab ? 'pbr_clean' : 'pbr_edges' })
    ghostId = null; layers.ghost(null); orient('hero'); refresh()
  }
  function indicate(ids) {
    clearTimeout(blinkTimer); state.pulse = new Set(ids); layers.appearance(state); draw(false)
    blinkTimer = setTimeout(() => { state.pulse.clear(); layers.appearance(state); draw(false) }, 1200)
  }
  function animateTransfer(id, inward) {
    if (transfer) model.registry.get(transfer.id).object.scale.setScalar(1)
    const item = model.registry.get(id)
    transfer = { id, inward, axis: new THREE.Vector3(...item.localExplodeAxis), amount: inward ? 1 : 0, start: now() }
  }
  function disassemblePart(id, opts = {}) {
    const item = model.registry.get(id)
    if (!item || !inScope(item)) return false
    const locked = model.blockers(id, state.standalone)
    if (locked.length && !(opts.cascade || opts.autoResolve || opts.force)) {
      indicate(locked); toast(`请先拆卸 ${model.registry.get(locked[0]).name}${locked.length > 1 ? ` 等 ${locked.length} 件` : ''}`); return false
    }
    if (!model.detach(id, state.standalone, true)) return false
    state.mode = 'disassemble'; state.selected = null; ghostId = id
    if (opts.animate) animateTransfer(id, false)
    refresh({ fit: false }); return true
  }
  function reassemblePart(id, opts = {}) {
    if (!model.attach(id)) { toast('请先装回支撑件'); return false }
    if (opts.animate) animateTransfer(id, true)
    ghostId = model.history.findLast(name => inScope(model.registry.get(name)))
    layers.ghost(ghostId); state.selected = null; refresh({ fit: false }); return true
  }
  function disassembleStep(opts = {}) {
    const order = [5, 4, 10, 8, 2, 3, 7, 9, 0, 1, 6]
    const candidates = model.parts.filter(item => inScope(item) && !model.removed.has(item.id) && !model.blockers(item.id, state.standalone).length)
    candidates.sort((first, second) => order.indexOf(first.system) - order.indexOf(second.system))
    const item = candidates.find(candidate => candidate.id === state.selected) || candidates[0]
    return item ? disassemblePart(item.id, opts) : false
  }
  function reassembleStep(opts = {}) {
    const id = model.history.findLast(name => inScope(model.registry.get(name)))
    return id ? reassemblePart(id, opts) : false
  }
  function disassembleAll() {
    for (const item of model.parts) if (inScope(item)) model.detach(item.id, state.standalone, true)
    state.mode = 'disassemble'; state.selected = null; ghostId = model.history.at(-1); refresh({ fit: false }); return model.removed.size
  }
  function assembleAll() {
    for (const id of model.history.toReversed()) if (inScope(model.registry.get(id))) model.attach(id)
    state.selected = null; ghostId = null; layers.ghost(null); refresh(); return model.removed.size
  }
  function seek(normalized) {
    const shot = film(clamp(normalized))
    Object.assign(state, { input: shot.input, standalone: shot.standalone, stripped: false, explode: shot.explode, mode: shot.explode ? 'exploded' : 'assembly',
      flat: false, scope: 'ALL', selected: null, preset: 'custom', playing: false, rotate: false, focus: null, pop: '' })
    Object.assign(view, { azimuth: shot.azimuth, elevation: shot.elevation, zoom: shot.zoom })
    view.pan.setScalar(0)
    canvas.style.opacity = String(shot.fade)
    if (state.tour) {
      const cursor = get('tour-cursor')
      cursor.style.display = 'block'
      cursor.style.left = `${shot.time < 1.5 ? 88 : shot.time < 3.84 ? 43 + shot.explode * 14 : 13 + 18 * shot.explode}%`
      cursor.style.top = `${shot.time < 3.84 ? 91 : 78}%`
    }
    hud.updateSliders(); draw()
  }
  function getState() {
    return { ...state, hidden: [...state.hidden], xray: [...state.xray], pulse: [...state.pulse], input: { ...state.input },
      removed: [...model.history], kinState: kin, viewportLayout: view.quad ? 'quad' : 'single', quality: studio.quality,
      camera: { azimuth: view.azimuth, elevation: view.elevation, zoom: view.zoom, target: view.target.toArray() } }
  }
  function runDiagnostics() {
    return { ...diagnose(kin, model.parts), ...model.summary(), brokenChains: state.brokenChains,
      renderer: renderer.info.render, removed: model.removed.size, coaxialInsertPairs: model.coaxialInsertPairs.length }
  }
  function exportBOM() {
    const data = new Blob([JSON.stringify(model.getBOM(), null, 2)], { type: 'application/json' })
    const link = document.createElement('a'); link.href = URL.createObjectURL(data); link.download = 'APEX-V12-GT-BOM.json'
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  function toggleTour() {
    if (state.auto) {
      state.auto = false; state.tour = false; get('tour-cursor').style.display = 'none'; toast('自动导览已关闭'); refresh(); return
    }
    reset(); tourStart = now(); state.tour = state.auto = true
    toast('自动导览 · 任意操作接管，静置 25 秒后继续'); hud.updateUI()
  }
  function action(command) {
    const [key, id] = command.split(':')
    switch (key) {
      case 'mode': setMode(id, true); break
      case 'cad': state.style = state.lab ? 'pbr_edges' : 'pbr_clean'; setLabView(!state.lab); break
      case 'theme': setTheme(state.theme === 'dark_lab' ? 'light_study' : 'dark_lab'); break
      case 'fullscreen': (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast('当前窗口不支持全屏')); break
      case 'help': get('help').showModal(); break
      case 'helpClose': get('help').close(); break
      case 'tune': state.pop = state.pop === 'motion' ? '' : 'motion'; hud.updateUI(); break
      case 'preset': state.pop = state.pop === 'camera' ? '' : 'camera'; hud.updateUI(); break
      case 'camera': setCameraPreset(id); break
      case 'closePop': state.pop = ''; hud.updateUI(); break
      case 'whole': if (state.standalone) setStandaloneExplode(null); else reset(); break
      case 'sub': setStandaloneExplode(state.standalone === id ? null : id); break
      case 'extract': setStandaloneExplode(id, 1); break
      case 'strip': setChassisStrip(!state.stripped); break
      case 'play': play(!state.playing); break
      case 'tour': toggleTour(); break
      case 'animate': animate('explode', state.explode > .005 ? 0 : 1, 1700); break
      case 'door': case 'wing': animate(key, state.input[key] > .01 ? 0 : 1, 800); break
      case 'rotate': case 'labels': case 'grid': case 'guides': state[key] = !state[key]; refresh({ fit: false, appearance: false }); break
      case 'reset': reset(); break
      case 'fit': orient(state.standalone || state.flat ? state.flat ? 'top' : null : 'hero'); refresh({ appearance: false }); break
      case 'glass': setRenderStyle(state.style === 'glass_cutaway' ? state.lab ? 'pbr_clean' : 'pbr_edges' : 'glass_cutaway'); break
      case 'idle': case 'limit': setMotionPreset(key); break
      case 'flat': setFlatLayCatalog(!state.flat); break
      case 'axis': setSection({ axis: id }); break
      case 'exclude': setSection({ excludeFasteners: !state.section.excludeFasteners }); break
      case 'removeStep': disassembleStep({ animate: true }); break
      case 'restoreStep': reassembleStep({ animate: true }); break
      case 'removeAll': disassembleAll(); break
      case 'assembleAll': assembleAll(); break
      case 'removeSelected': disassemblePart(state.selected, { animate: true }); break
      case 'restoreSelected': reassemblePart(state.selected, { animate: true }); break
      case 'prerequisites': {
        const locked = model.blockers(state.selected, state.standalone)
        for (const blocker of locked) model.detach(blocker, state.standalone, true)
        ghostId = model.history.at(-1); refresh({ fit: false }); break
      }
      case 'socket': case 'select': select(id); break
      case 'deselect': select(null); break
      case 'focusPart': {
        const part = model.registry.get(state.selected)
        state.focus = part.id; view.zoom = 1; view.pan.setScalar(0)
        view.target.copy(part.center).add(part.object.position)
        view.width = Math.max(450, Math.max(...part.dimensionsMm) * 2.4); view.height = view.width * .66
        draw(false); break
      }
      case 'hideSelected': state.hidden.add(state.selected); select(null); break
      case 'expand': bench.toggle(id); break
      case 'visible': {
        const ids = model.parts.filter(item => item.subassemblyId === id || item.id === id).map(item => item.id)
        const hide = !ids.every(name => state.hidden.has(name))
        for (const name of ids) if (hide) state.hidden.add(name); else state.hidden.delete(name)
        refresh({ fit: false }); break
      }
      case 'showAll': state.hidden.clear(); state.xray.clear(); refresh(); break
      case 'xray': if (state.xray.has(id)) state.xray.delete(id); else state.xray.add(id); refresh({ fit: false }); break
      case 'export': exportBOM(); break
    }
  }
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-action]')
    if (trigger) action(trigger.dataset.action)
  })
  get('axes').addEventListener('click', event => setCameraPreset(compassPick(event)))
  document.addEventListener('fullscreenchange', () => {
    document.querySelector('[data-action="fullscreen"]').innerHTML = icon(document.fullscreenElement ? 'restore' : 'fullscreen')
    studio.resize(); draw()
  })
  document.addEventListener('input', event => {
    const id = event.target.dataset.param, value = Number(event.target.value)
    if (!id) return
    if (id === 'explode') { state.explode = value; state.flat = false; state.focus = null }
    else if (id === 'plane') { state.section.offset_mm = value; layers.appearance(state) }
    else state.input[id] = value
    hud.updateSliders(); draw()
  })
  document.addEventListener('change', event => {
    if (event.target.id === 'render-style') setRenderStyle(event.target.value)
    else if (event.target.dataset.param === 'explode') setExplode(state.explode, state.scope)
    else if (event.target.dataset.param) refresh({ appearance: false })
  })
  document.addEventListener('keydown', event => {
    if (event.target.closest('input,select,textarea') || event.metaKey || event.ctrlKey || event.altKey || get('help').open) return
    if (event.repeat) return
    takeControl()
    const key = event.key.toLowerCase()
    if (key === 'escape') {
      if (state.clean) setLabView(state.lab)
      else if (state.pop) action('closePop')
      else if (state.selected) select(null)
      else if (state.standalone) setStandaloneExplode(null)
      else reset()
    } else if (key === 'h') setLabView(state.lab, !state.clean)
    else {
      const binding = { c: 'cad', e: 'animate', d: 'door', g: 'glass', f: 'fit', r: 'reset', ' ': 'play', '?': 'help' }[key]
      if (binding) { event.preventDefault(); action(binding) }
    }
  })
  for (const type of ['pointerdown', 'wheel', 'touchstart']) document.addEventListener(type, takeControl, { capture: true, passive: true })
  canvas.addEventListener('contextmenu', event => event.preventDefault())
  function pick(event) {
    const box = canvas.getBoundingClientRect()
    let across = (event.clientX - box.left) / box.width, rise = (event.clientY - box.top) / box.height
    let projection = camera
    if (view.quad) {
      const index = Math.floor(across * 2) + 2 * Math.floor(rise * 2)
      projection = studio.ortho[index] || camera; across = across * 2 % 1; rise = rise * 2 % 1
    }
    raycaster.setFromCamera(new THREE.Vector2(across * 2 - 1, 1 - rise * 2), projection)
    const hits = raycaster.intersectObjects(model.parts.filter(item => item.object.visible).map(item => item.frame), true)
    const hit = hits.find(candidate => candidate.object.isMesh && !candidate.object.material.clippingPlanes?.some(plane => plane.distanceToPoint(candidate.point) < 0))
    const id = hit?.object.userData.instanceId
    if (state.style === 'glass_cutaway' && id && model.registry.get(id).cylinder !== undefined) state.glassCylinder = model.registry.get(id).cylinder
    select(state.selected === id ? null : id)
  }
  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, distance: 0, pan: event.button !== 0 || event.shiftKey })
  })
  canvas.addEventListener('pointermove', event => {
    const point = pointers.get(event.pointerId)
    if (!point) return
    const dx = event.clientX - point.x, dy = event.clientY - point.y
    point.distance += Math.hypot(dx, dy); idleSince = now()
    if (pointers.size === 2) {
      const other = [...pointers.values()].find(pointer => pointer !== point)
      const before = Math.hypot(other.x - point.x, other.y - point.y)
      const after = Math.hypot(other.x - event.clientX, other.y - event.clientY)
      if (before > 1) view.zoom = clamp(view.zoom * after / before, .19, 18)
      point.distance = other.distance = 100
    }
    point.x = event.clientX; point.y = event.clientY
    if (point.distance < 3) return
    if (point.pan || pointers.size > 1) {
      const factor = camera.position.distanceTo(view.target) * .46 / canvas.clientHeight / pointers.size
      view.pan.add(new THREE.Vector3(-dx * factor, dy * factor, 0).applyQuaternion(camera.quaternion))
    } else {
      view.azimuth -= dx * .28; view.elevation = clamp(view.elevation + dy * .23, -75, 89.96)
      state.preset = 'custom'; state.rotate = false
    }
    dirty = labelsDirty = true
  })
  canvas.addEventListener('pointerup', event => {
    const point = pointers.get(event.pointerId)
    pointers.delete(event.pointerId)
    if (point && point.distance < 4 && !point.pan) {
      if (state.pop) action('closePop'); else pick(event)
    } else hud.updateUI()
  })
  canvas.addEventListener('pointercancel', event => pointers.delete(event.pointerId))
  canvas.addEventListener('wheel', event => {
    event.preventDefault(); view.zoom = clamp(view.zoom * Math.exp(-event.deltaY * .0012), .19, 18)
    dirty = labelsDirty = true
  }, { passive: false })
  new ResizeObserver(() => { studio.resize(); draw() }).observe(get('stage'))
  function tick(time) {
    const elapsed = Math.min(.08, (time - lastFrame) / 1000)
    lastFrame = time
    if (state.auto && !state.tour && !pointers.size && time - idleSince >= 25000) {
      state.tour = true; tourStart = time; hud.updateUI()
    }
    if (state.tour) { seek(((time - tourStart) / 28000) % 1); requestAnimationFrame(tick); return }
    const active = state.playing || state.rotate || tween || transfer
    if (state.playing) state.input.crank += elapsed * state.input.rpm * Math.PI / 30 / slowMotion
    if (state.rotate) { view.azimuth += elapsed * 11; labelsDirty = true }
    if (tween) {
      const unit = clamp((time - tween.start) / tween.duration)
      tween.source[tween.key] = THREE.MathUtils.lerp(tween.from, tween.target, smooth(unit))
      hud.updateSliders(); labelsDirty = true
      if (unit >= 1) { tween = null; hud.updateUI(); bench.render() }
    }
    if (transfer) {
      const unit = clamp((time - transfer.start) / 620)
      transfer.amount = transfer.inward ? 1 - unit : unit
      if (unit === 1) { model.registry.get(transfer.id).object.scale.setScalar(1); transfer = null }
    }
    if (pendingCards.size && time >= nextCard && !state.clean && !transfer && !state.flat) {
      updateCard(); nextCard = time + (active ? 150 : 32); dirty = true
    }
    if (dirty || active) {
      draw(Boolean(tween) || dirty && pointers.size === 0, false); frameCount++
      if (active && !document.hidden) {
        slow = elapsed > .041 ? slow + 1 : Math.max(0, slow - .5)
        if (slow > 26) { studio.lowerQuality(); slow = 0 }
      }
    }
    requestAnimationFrame(tick)
  }
  const api = { scene, camera, model, renderer, studio, getState, getBOMSummary: model.summary, getBOM: model.getBOM, setLabView, setTheme,
    setMode, setRenderStyle, setViewportLayout: layout => setMode(layout === 'quad' ? 'quad' : 'assembly'), setCameraPreset, setExplode,
    setStandaloneExplode, setChassisStrip, setFlatLayCatalog, disassemblePart, reassemblePart, disassembleStep, reassembleStep, assembleAll,
    disassembleAll, setMotionPreset, setActuatorValue, setSection, play, seek, runDiagnostics, reset,
    setGlassCylinder(index) { state.glassCylinder = clamp(Math.round(index), 0, 11); setRenderStyle('glass_cutaway') },
    preview(options = {}, input = {}) { Object.assign(view, options); Object.assign(state.input, input); draw() } }
  orient('hero'); refresh({ resize: true }); lastFrame = now()
  window.__CAD_APP__ = { ...api, ready: true }
  get('loading').remove()
  requestAnimationFrame(tick)
}
start().catch(error => {
  get('loading').querySelector('small').textContent = `WebGL2 初始化失败 · ${error.message}`
  console.error(error)
})
