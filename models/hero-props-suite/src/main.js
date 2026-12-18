import * as THREE from 'three'
import { createModel, systems } from './model.js'
import { displays, limits, rad } from './kin.js'
import { batchModel, finishMaterials } from './finishing.js'
import { createStudio } from './studio.js'
import { filmPose, timeline } from './film.js'

const byId = id => document.getElementById(id)
const all = selector => [...document.querySelectorAll(selector)]
const icons = {
  film: '<rect x="2.25" y="4.6" width="19.5" height="14.8" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>',
  sun: '<circle cx="12" cy="12" r="4.1"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.45 1.45m11.1 11.1L19 19M19 5l-1.45 1.45m-11.1 11.1L5 19"/>',
  moon: '<path d="M20.8 14.1A9.3 9.3 0 0 1 9.9 3.2 9.1 9.1 0 1 0 20.8 14.1Z"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  shrink: '<path d="M9 4v5H4m11-5v5h5M4 15h5v5m11-5h-5v5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2.4-2.5 2.1-2.5 4.3M12 16.7v.1"/>',
  rotate: '<path d="M18.8 8.1c1.9.96 3.2 2.37 3.2 3.9 0 3-4.48 5.5-10 5.5S2 15 2 12c0-2.85 4.1-5.18 9.25-5.48M9 3.7l3.1 2.8L9 9.25"/><path d="M10.7 11.4v9.1m2.6-9.1v9.1" opacity=".48"/>',
  pause: '<path stroke-width="3.6" d="M8 6v12M16 6v12"/>',
  reset: '<path d="M4 4v5h5M4.6 8.4a8.2 8.2 0 1 1-.4 6.5"/>',
  focus: '<path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4"/><circle cx="12" cy="12" r="4"/>',
  handle: '<path d="M3 17v3h18v-3M5 14V8a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v6M8 3h8v3H8z"/><circle cx="5" cy="15" r="1.5"/><circle cx="19" cy="15" r="1.5"/>',
  explode: '<path d="m12 2 9.5 5L12 12 2.5 7zM2.5 12l9.5 5 9.5-5M2.5 17l9.5 5 9.5-5"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
  grid: '<g stroke-width="1.35"><rect x="2.7" y="2.7" width="7.4" height="7.4" rx="1.7"/><rect x="13.9" y="2.7" width="7.4" height="7.4" rx="1.7"/><rect x="2.7" y="13.9" width="7.4" height="7.4" rx="1.7"/><rect x="13.9" y="13.9" width="7.4" height="7.4" rx="1.7"/></g>'
}
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${icons[name]}</svg>`
const listing = [...Object.entries(displays).map(([id,label]) => ({id,label})), ...systems]
const stage = byId('stage'), rack = byId('rack'), guide = byId('guide')
const paintIcons = () => all('[data-icon]').forEach(item => { item.innerHTML = icon(item.dataset.icon) })
paintIcons()
for (const [id,label] of Object.entries(displays)) {
  const choice = document.createElement('button')
  choice.dataset.id = id
  choice.innerHTML = `${id === 'lineup' ? icon('grid') : '<i></i>'}<span>${label}</span>`
  byId('groups').append(choice)
}
for (const [index, prop] of systems.entries()) {
  const card = document.createElement('button')
  card.className = 'card'
  card.dataset.id = prop.id
  card.innerHTML = `<small>${String(index + 1).padStart(2,'0')}</small><img alt=""><span>${prop.label}</span>`
  rack.append(card)
}

async function main() {
  const model = await createModel()
  await finishMaterials(model, MAPS)
  batchModel(model)
  const studio = createStudio(stage, model)
  const { camera, scene, renderer, view } = studio
  const initialInput = () => Object.fromEntries(Object.keys(limits).map(key => [key, 0]))
  let input = initialInput(), explode = 0, active = 'lineup', spinning = false, macro = false, animation = 0, fps = 0
  let filmRequest = 0
  const visibleProp = () => model.props.get(active)
  const pose = () => model.pose({ standalone: active, input, explode })
  const draw = () => studio.draw()
  const dimension = prop => prop.bounds.getSize(new THREE.Vector3()).toArray().map(Math.round)
  const getBOM = () => model.parts.map(({ instanceId, propId, subassemblyId, partNumber, name, material, sizeMm, path, joint, blockedBy }) => ({ instanceId, propId, subassemblyId, partNumber, name, material, sizeMm, path, joint, blockedBy }))
  const getBOMSummary = () => Object.fromEntries([...model.props].map(([id, prop]) => [id, prop.parts.length]))
  const getState = () => ({ activePropId: active, activeProp: active, theme: studio.theme, renderStyle: studio.style, explode, input: { ...input }, spinning, clean: studio.clean, macro, camera: { target: view.target.toArray(), position: camera.position.toArray(), azimuth: view.azimuth, elevation: view.elevation, height: view.height, zoom: view.zoom, distanceMm: camera.position.distanceTo(view.target) } })
  function axisWidget() {
    if (studio.clean || studio.thumbnail) return
    const axes = [['X', '#e2766d'], ['Y', '#82bb8f'], ['Z', '#70a2db']].map(([name, color], index) => {
      const normal = new THREE.Vector3().setComponent(index, 1).applyQuaternion(camera.quaternion.clone().invert())
      return { name, color, right: normal.x * 27, top: -normal.y * 27, depth: normal.z }
    }).sort((first, second) => first.depth - second.depth)
    byId('compass').innerHTML = `<svg viewBox="-45 -45 90 90">${axes.map(({name, color, right, top}) => `<path d="M${-right} ${-top}L${right} ${top}" stroke="${color}" stroke-width="1.3" opacity=".62"/><circle cx="${-right}" cy="${-top}" r="3" fill="${color}" fill-opacity=".45"/>`).join('')}${axes.map(({name, color, right, top}) => `<g data-axis="${name}" transform="translate(${right},${top})"><circle r="8.2" fill="${color}"/><text text-anchor="middle" fill="#191a1c" y="3.3" font-size="10" font-weight="700">${name}</text></g>`).join('')}</svg>`
  }
  function slider(id, value, maximum, output, unit) {
    const element = byId(id)
    element.max = maximum
    element.value = value
    element.style.setProperty('--level', `${100 * value / maximum}%`)
    byId(output).textContent = `${Math.round(value)}${unit}`
  }
  function ui() {
    const prop = visibleProp(), drive = prop?.control
    for (const card of all('footer [data-id]')) card.setAttribute('aria-pressed', card.dataset.id === active)
    for (const button of all('[data-style]')) button.setAttribute('aria-pressed', button.dataset.style === studio.style)
    byId('title').textContent = prop?.label ?? displays[active]
    const group = [...model.props.values()].filter(item => item.root.visible)
    byId('info').innerHTML = prop ? `<span>${prop.parts.length} 个零件</span><i></i><span>${dimension(prop).join(' × ')} mm</span>` : `<span>${group.length} 件道具</span><i></i><span>${group.reduce((sum, item) => sum + item.parts.length, 0)} 个零件</span>`
    byId('macro').hidden = !prop
    byId('handles').hidden = active !== 'ammo_crate'
    byId('handles').setAttribute('aria-pressed', Boolean(input.handleAngle))
    byId('macro').setAttribute('aria-pressed', macro)
    byId('drive').hidden = !drive
    slider('explode', explode * 100, 100, 'amount', '%')
    if (drive) {
      byId('action').textContent = prop.action
      slider('actuator', input[drive], limits[drive], 'angle', '°')
    }
  }
  function resize() {
    studio.resize(Math.max(1,stage.clientWidth), Math.max(1,stage.clientHeight), studio.clean ? 1 : undefined)
    camera.fov = visibleProp() ? 25 : 18
    if (macro) closeup()
    else { studio.fit(active, false); draw() }
  }
  function resetView() {
    macro = false
    camera.fov = visibleProp() ? 25 : 18
    studio.fit(active)
    ui()
    draw()
    return true
  }
  function setActiveProp(id) {
    if (id === null) id = 'lineup'
    if (!Object.hasOwn(displays,id) && !model.props.has(id)) return false
    play(false)
    active = id
    explode = 0
    input = initialInput()
    pose()
    resetView()
    document.querySelector(`[data-id="${active}"]`).scrollIntoView({ behavior: 'instant', inline: 'nearest', block: 'nearest' })
    return true
  }
  function refreshPose() {
    pose()
    if (macro) return resetView()
    studio.fit(active, false)
    ui()
    draw()
    return true
  }
  function setExplode(value) {
    if (!Number.isFinite(value) || value < 0 || value > 1) return false
    explode = value
    if (value) input = initialInput()
    return refreshPose()
  }
  function setKinematics(next) {
    if (!next || typeof next !== 'object' || Object.entries(next).some(([key, value]) => !(key in limits) || !Number.isFinite(value) || value < 0 || value > limits[key])) return false
    explode = 0
    Object.assign(input, next)
    return refreshPose()
  }
  function setTheme(theme) {
    if (!['light_study', 'dark_lab'].includes(theme)) return false
    studio.theme = theme
    const light = theme === 'light_study'
    document.body.classList.toggle('light', light)
    byId('theme').innerHTML = icon(light ? 'moon' : 'sun')
    byId('theme').setAttribute('aria-label', light ? '切换深色摄影棚' : '切换浅色摄影棚')
    draw()
    return true
  }
  function setRenderStyle(style) {
    if (!studio.styles.apply(style)) return false
    studio.style = style
    studio.updateLights()
    ui()
    draw()
    return true
  }
  function setLabView(enabled, clean = false) {
    studio.clean = Boolean(clean)
    document.body.classList.toggle('clean', studio.clean)
    ui()
    resize()
    return true
  }
  function setCamera(settings, target) {
    if (Array.isArray(settings)) settings = { position: settings, target }
    if (!settings || typeof settings !== 'object') return false
    const { position, center, azimuth, elevation, height, zoom, distanceMm, fov } = settings
    if (fov) camera.fov = fov
    if (center || settings.target) view.target.fromArray(center || settings.target)
    for (const [key, value] of Object.entries({ azimuth, elevation, height, zoom })) if (Number.isFinite(value)) view[key] = value
    let distance = distanceMm
    if (position) {
      const eye = new THREE.Vector3().fromArray(position).sub(view.target)
      distance = eye.length()
      view.azimuth = Math.atan2(eye.x, eye.z) / rad
      view.elevation = Math.asin(eye.y / distance) / rad
    }
    if (distance) {
      view.height = 2 * distance * Math.tan(camera.fov * rad / 2)
      view.zoom = 1
    }
    draw()
    return true
  }
  function closeup(distance = 217) {
    const prop = visibleProp()
    if (!prop) return false
    play(false)
    explode = 0
    input = initialInput()
    pose()
    studio.updateLights()
    macro = true
    const lens = { ammo_crate: 49, pipe_manifold: 57, vending_machine: 57, streetlamp: 47, treasure_chest: 62, oak_barrel: 54, camp_tent: 70, tavern_table_set: 63 }
    const offset = new THREE.Vector3().fromArray(prop.id === 'vending_machine' ? [-.72, .2, 1] : prop.macro).setLength(distance)
    studio.shift = studio.clean ? 0 : .042
    ui()
    return setCamera({ position: offset.add(new THREE.Vector3().fromArray(prop.focus)).toArray(), target: prop.focus, fov: lens[prop.id] ?? 37 })
  }
  function setCameraPreset(name) {
    if (['default','hero','home','lineup'].includes(name)) return resetView()
    if (['macro','closeup'].includes(name)) return closeup()
    const directions = { front: [0, 0], back: [180, 0], left: [-90, 0], right: [90, 0], top: [0, 89.99], iso: [36, 27] }
    if (!directions[name]) return false
    macro = false
    camera.fov = 19
    Object.assign(view, { azimuth: directions[name][0], elevation: directions[name][1], zoom: 1 })
    studio.fit(active, false)
    ui()
    draw()
    return true
  }
  function play(state = true) {
    stopFilm()
    cancelAnimationFrame(animation)
    spinning = Boolean(state)
    byId('rotate').setAttribute('aria-pressed', spinning)
    byId('rotate').setAttribute('aria-label', spinning ? '暂停旋转' : '自动旋转')
    byId('rotate').innerHTML = icon(spinning ? 'pause' : 'rotate')
    if (!spinning) return false
    if (macro) resetView()
    const start = performance.now(), angle = view.azimuth
    let last = start
    const spin = now => {
      if (!spinning) return
      view.azimuth = angle + (now - start) * .012
      fps = .92 * fps + .08 * 1000 / Math.max(1, now - last)
      last = now
      draw()
      animation = requestAnimationFrame(spin)
    }
    animation = requestAnimationFrame(spin)
    return true
  }
  function stopFilm() {
    if (!filmRequest) return
    cancelAnimationFrame(filmRequest)
    filmRequest = 0
    byId('film').setAttribute('aria-pressed','false')
  }
  function seek(time, live = false) {
    if (!Number.isFinite(time) || time < 0 || time > 1) return false
    if (!live) play(false)
    const shot = filmPose(time)
    const changed = active !== shot.id || explode || macro || Object.keys(input).some(key => input[key] !== (shot.input[key] ?? 0))
    active = shot.id
    input = {...initialInput(),...shot.input}
    explode = 0
    macro = false
    camera.fov = shot.fov
    studio.active = active
    if (changed) pose()
    if (shot.target) {
      view.target.fromArray(shot.target)
      const safeFrame = active === 'vending_machine' ? 1 : active === 'pipe_manifold' ? 1.15 : 1.19
      view.height = shot.height * Math.max(safeFrame,1.65 / camera.aspect)
      studio.shift = studio.clean ? 0 : .075
      studio.updateLights()
    } else studio.fit('lineup')
    Object.assign(view,{azimuth: shot.azimuth,elevation: shot.elevation,zoom: shot.zoom ?? 1})
    if (!studio.clean) ui()
    draw()
    return true
  }
  function playFilm() {
    if (filmRequest) { stopFilm(); return false }
    play(false)
    const start = performance.now()
    const tick = now => {
      const phase = Math.min(1,(now - start) * timeline.fps / (1000 * (timeline.frames - 1)))
      seek(phase,true)
      if (phase < 1) filmRequest = requestAnimationFrame(tick)
      else stopFilm()
    }
    byId('film').setAttribute('aria-pressed','true')
    filmRequest = requestAnimationFrame(tick)
    return true
  }
  function runDiagnostics() {
    const families = new Set(), panels = new Set()
    let meshes = 0, instances = 0
    model.root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.layers.test(camera.layers)) return
      meshes++
      instances += mesh.count ?? 1
      if (mesh.geometry.userData.panel) panels.add(mesh.geometry.userData.panel)
      const family = model.palette[mesh.userData.material]?.userData.family
      if (family) families.add(family)
    })
    const maxFlatPanelDistortionDeg = Math.max(...[...panels].map(panel => panel.maxPullDeg))
    const ok = panels.size > 0 && maxFlatPanelDistortionDeg < 1 && !model.routes.some(route => route.bendViolation) && (studio.style !== 'pbr_clean' || studio.styles.restored())
    return { ok, ...studio.stats, partCount: model.parts.length, perProp: getBOMSummary(), routes: model.routes, families: [...families], meshes, instances, maxFlatPanelDistortionDeg, renderFps: fps, styleRestored: studio.styles.restored() }
  }
  const app = {
    ready: false, renderer, camera, scene, studio, model, getState, getBOM, getBOMSummary, runDiagnostics, setActiveProp, setRenderStyle, setTheme, setExplode, setKinematics, setCamera, setCameraPreset, setLabView, play, playFilm, seek, closeup,
    setStandaloneExplode: (id, value) => setActiveProp(id) && setExplode(value),
    setActuatorValue: (key, value) => setKinematics({ [key]: value }),
    preview: (settings = {}, inputs = {}) => setKinematics(inputs) && setCamera(settings),
    reset: () => setActiveProp('lineup') && setRenderStyle('pbr_clean') && setTheme('dark_lab')
  }
  window.__CAD_APP__ = window.__CAD_DEBUG__ = app
  await document.fonts.ready
  studio.thumbnail = true
  studio.resize(300, 202, 1)
  camera.fov = 25
  studio.fit()
  await renderer.compileAsync(scene, camera)
  for (const prop of model.props.values()) {
    model.pose({ standalone: prop.id })
    studio.fit(prop.id)
    draw()
    rack.querySelector(`[data-id="${prop.id}"] img`).src = stage.toDataURL('image/png')
  }
  studio.thumbnail = false
  studio.onDraw = axisWidget
  pose()
  resize()
  resetView()
  byId('wait').hidden = true
  byId('home').onclick = () => { play(false); resetView() }
  byId('rotate').onclick = () => play(!spinning)
  byId('film').onclick = playFilm
  document.addEventListener('pointerdown', event => { if (!event.target.closest('#film')) stopFilm() },true)
  byId('macro').onclick = () => macro ? resetView() : closeup()
  byId('handles').onclick = () => setKinematics({ handleAngle: input.handleAngle ? 0 : 90 })
  byId('theme').onclick = () => setTheme(studio.theme === 'dark_lab' ? 'light_study' : 'dark_lab')
  byId('full').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
    else setLabView(true, !studio.clean)
  }
  document.onfullscreenchange = () => { byId('full').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand') }
  byId('help').onclick = () => { play(false); guide.showModal() }
  byId('dismiss').onclick = () => guide.close()
  guide.onclick = event => {
    const bounds = guide.getBoundingClientRect()
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) guide.close()
  }
  byId('explode').oninput = event => setExplode(event.target.valueAsNumber / 100)
  byId('actuator').oninput = event => setKinematics({ [visibleProp().control]: event.target.valueAsNumber })
  byId('compass').onclick = event => {
    const axis = event.target.closest('[data-axis]')?.dataset.axis
    if (axis) { play(false); setCameraPreset({ X: 'right', Y: 'top', Z: 'front' }[axis]) }
  }
  for (const button of all('[data-style]')) button.onclick = () => setRenderStyle(button.dataset.style)
  for (const card of all('footer [data-id]')) card.onclick = () => setActiveProp(card.dataset.id)
  const pointers = new Map()
  const pan = (across, up) => {
    const step = view.height / view.zoom / stage.clientHeight
    view.target.add(new THREE.Vector3(-across * step, up * step, 0).applyQuaternion(camera.quaternion))
  }
  const zoom = scale => { view.zoom = Math.max(.33, Math.min(24, view.zoom * scale)) }
  stage.oncontextmenu = event => event.preventDefault()
  stage.onpointerdown = event => {
    play(false)
    stage.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY))
  }
  stage.onpointermove = event => {
    const previous = pointers.get(event.pointerId)
    if (!previous) return
    const current = new THREE.Vector2(event.clientX, event.clientY), movement = current.clone().sub(previous)
    if (pointers.size > 1) {
      const other = [...pointers.values()].find(point => point !== previous)
      zoom(current.distanceTo(other) / Math.max(1, previous.distanceTo(other)))
      pan(movement.x * .5, movement.y * .5)
    } else if (event.buttons & 6 || event.shiftKey) pan(movement.x, movement.y)
    else {
      view.azimuth -= movement.x * .32
      view.elevation = Math.max(-80, Math.min(89, view.elevation + movement.y * .28))
    }
    pointers.set(event.pointerId, current)
    draw()
  }
  stage.onlostpointercapture = event => pointers.delete(event.pointerId)
  stage.onwheel = event => { event.preventDefault(); play(false); zoom(Math.exp(-event.deltaY * .0013)); draw() }
  stage.ondblclick = event => {
    if (visibleProp()) return resetView()
    const bounds = stage.getBoundingClientRect(), ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(2 * (event.clientX - bounds.left) / bounds.width - 1, 1 - 2 * (event.clientY - bounds.top) / bounds.height), camera)
    const hit = ray.intersectObjects([...model.props.values()].filter(prop => prop.root.visible).map(prop => prop.root), true)[0]
    if (hit) setActiveProp(hit.object.userData.propId)
  }
  window.addEventListener('keydown', event => {
    stopFilm()
    if (guide.open || event.ctrlKey || event.altKey || event.metaKey) return
    if (event.key === 'Escape') return studio.clean ? setLabView(true, false) : setActiveProp('lineup')
    if (event.key.toLowerCase() === 'r') return byId('home').click()
    if (event.key.toLowerCase() === 'h') return setLabView(true, !studio.clean)
    if (event.target.tagName === 'INPUT') return
    if (event.key === ' ') { event.preventDefault(); play(!spinning) }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const index = listing.findIndex(item => item.id === active)
      setActiveProp(listing[(index + (event.key === 'ArrowRight' ? 1 : -1) + listing.length) % listing.length].id)
    }
  })
  window.addEventListener('resize', resize)
  await Promise.all(all('.card img').map(img => img.decode()))
  await document.fonts.ready
  app.ready = true
}
main().catch(error => { byId('wait').textContent = error.message; console.error(error) })
