import * as THREE from 'three'
import { limits, clamp, radians } from './kin.js'
import { views } from './studio.js'

const icons = {
  fleet: '<path d="m12 2 4 11-4-2-4 2zm-7 9 3 10-3-2-3 2zm14 0 3 10-3-2-3 2z"/>',
  shield: '<path d="m12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5zM12 2v20"/>',
  plume: '<path d="M21 5v14h-4l-3-3H8l-6-4 6-4h6l3-3zM14 8v8M9 12h5"/>',
  orbit: '<path d="M18 15c3-1 4-2.5 4-4.1 0-2.7-4.5-4.9-10-4.9S2 8.2 2 11s4.5 5 10 5h2m-3-3 3 3-3 3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  moon: '<path d="M20.7 14.2A9 9 0 0 1 9.8 3.3a9 9 0 1 0 10.9 10.9Z"/>',
  fullscreen: '<path d="M8.5 4H4v4.5M15.5 4H20v4.5M4 15.5V20h4.5M15.5 20H20v-4.5"/>',
  exit: '<path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6"/>',
  cube: '<path d="M12 2 3 7v10l9 5 9-5V7Zm0 10L3 7m9 5 9-5m-9 5v10"/>',
  size: '<path d="m3 16 13-13 5 5L8 21Zm4-4 2 2m1-5 2 2m1-5 2 2"/>',
  stack: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  layers: '<path d="m2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  home: '<path d="M2.8 11 12 3l9.2 8M5 9.3V21h5v-7h4v7h5V9.3"/>',
  fit: '<path d="M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5"/><rect x="8" y="8" width="8" height="8" rx="1.5"/>',
  plus: '<path d="M4.5 12h15M12 4.5v15"/>', minus: '<path d="M4.5 12h15"/>',
  camera: '<path d="M3 6.8h4L9 4h6l2 2.8h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>',
  sliders: '<path d="M3 5h3m4 0h11M3 12h11m4 0h3M3 19h6m4 0h8"/><circle cx="8" cy="5" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="11" cy="19" r="2"/>',
  reset: '<path d="M3 4v6h6M4 9a8.5 8.5 0 1 1 .3 7"/>', up: '<path d="m5 15 7-7 7 7"/>',
  play: '<path d="M7 4.9v14.2L19 12Z" fill="currentColor"/>', pause: '<path d="M8 5v14m8-14v14" stroke-width="3"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>', search: '<circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 5.5 5.5"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  hidden: '<path d="M3 3l18 18M9.5 5.5A10 10 0 0 1 12 5c6 0 10 7 10 7a21 21 0 0 1-3 3.7M6 7.1a19 19 0 0 0-4 4.9s4 7 10 7a9.8 9.8 0 0 0 4.6-1.3"/>',
  cut: '<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10L3 7m9 5 9-5m-9 5v10M1 15l22-6"/>',
  'mouse-left': '<rect x="5" y="1.5" width="14" height="21" rx="7"/><path d="M5 10h14m-7-8v8M5 10V8a7 7 0 0 1 7-6.5V10Z" fill="currentColor"/>',
  'mouse-right': '<rect x="5" y="1.5" width="14" height="21" rx="7"/><path d="M5 10h14m-7-8v8m7 0V8a7 7 0 0 0-7-6.5V10Z" fill="currentColor"/>',
  'mouse-wheel': '<rect x="5" y="1.5" width="14" height="21" rx="7"/><path d="M12 6v5" stroke-width="2.7"/>'
}
const icon = key => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[key]}</svg>`
export const get = selector => document.querySelector(selector)
const all = selector => [...document.querySelectorAll(selector)]
const labels = ['龙骨与肋框', '多段内壳', '机械沟槽', '聚变反应堆', '主推进集群', '磁轨炮塔', '舰桥与桅杆', '机库舱', '静谧装甲', '上层建筑与点防', '护航编队']
const controls = [
  ['explode', '分解', '%'], ['armorOpacity', '装甲不透明度', '%'], ['turretYaw', '炮塔偏航', '°'], ['turretPitch', '炮塔俯仰', '°'],
  ['recoil', '驻退行程', '%'], ['hangarDoor', '机库滑门', '%'], ['radarAngle', '雷达方位', '°'], ['radarTilt', '雷达俯仰', '°']
]

export function thumbnails(studio) {
  const { renderer, scene, camera, view } = studio
  const width = 360, height = 244
  const saved = { ...view, target: view.target.clone(), fov: camera.fov, aspect: camera.aspect }
  const target = new THREE.WebGLRenderTarget(width, height, { samples: 4, colorSpace: THREE.SRGBColorSpace })
  const buffer = new Uint8Array(width * height * 4)
  const scratch = document.createElement('canvas')
  scratch.width = width
  scratch.height = height
  const context = scratch.getContext('2d')
  const capture = context.createImageData(width, height)
  const original = renderer.getRenderTarget()
  try {
    camera.aspect = width / height
    for (const button of all('#presets button')) {
      renderer.setRenderTarget(target)
      studio.setPreset(button.dataset.preset)
      view.zoom = button.dataset.preset === 'hero' ? 1.08 : 1.19
      view.target.y -= view.height * .06
      studio.draw()
      renderer.readRenderTargetPixels(target, 0, 0, width, height, buffer)
      for (let row = 0; row < height; row++) capture.data.set(buffer.subarray(row * width * 4, (row + 1) * width * 4), (height - 1 - row) * width * 4)
      context.putImageData(capture, 0, 0)
      button.querySelector('img').src = scratch.toDataURL('image/webp', .91)
    }
  } finally {
    renderer.setRenderTarget(original)
    target.dispose()
    camera.fov = saved.fov
    camera.aspect = saved.aspect
    Object.assign(view, saved)
    studio.draw(true)
  }
}

function pointerInput(app, state) {
  const canvas = get('#model'), pointers = new Map(), { studio, camera } = app
  const { view } = studio
  const ray = new THREE.Raycaster()
  ray.layers.enableAll()
  let travel = 0
  canvas.oncontextmenu = event => event.preventDefault()
  canvas.onpointerdown = event => {
    app.play(false)
    canvas.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY))
    travel = 0
  }
  canvas.onpointermove = event => {
    const last = pointers.get(event.pointerId)
    if (!last) return
    const dx = event.clientX - last.x, dy = event.clientY - last.y
    travel += Math.abs(dx) + Math.abs(dy)
    const touch = pointers.size > 1
    if (touch || event.buttons !== 1 || event.shiftKey) {
      let scale = view.height / (canvas.clientHeight * view.zoom)
      if (touch) {
        const other = [...pointers.values()].find(point => point !== last)
        const before = Math.max(1, other.distanceTo(last))
        view.zoom = clamp(view.zoom * Math.hypot(other.x - event.clientX, other.y - event.clientY) / before, .27, 180)
        scale *= .5
      }
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
      view.target.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale)
    } else {
      view.azimuth -= dx * .26
      view.elevation = clamp(view.elevation + dy * .26, -89.99, 89.99)
    }
    last.set(event.clientX, event.clientY)
    studio.draw()
  }
  canvas.onpointercancel = event => pointers.delete(event.pointerId)
  canvas.onpointerup = event => {
    pointers.delete(event.pointerId)
    if (travel > 4 || pointers.size || event.button !== 0) return
    if (!get('#systems').hidden) return app.tree(false)
    const ndc = new THREE.Vector2(event.clientX / canvas.clientWidth * 2 - 1, 1 - event.clientY / canvas.clientHeight * 2)
    ray.setFromCamera(ndc, camera)
    const hits = ray.intersectObjects(app.model.parts.filter(item => item.object.visible).map(item => item.object), true)
    const hit = hits.find(({ object, point }) => !object.material.clippingPlanes?.some(plane => plane.distanceToPoint(point) < 0))
    app.select(hit?.object.userData.instanceId ?? null)
  }
  canvas.addEventListener('wheel', event => {
    event.preventDefault()
    app.play(false)
    studio.zoom(Math.exp(-clamp(event.deltaY, -240, 240) * .0016))
  }, { passive: false })
}

function compass(studio) {
  const { camera, view } = studio
  const inverse = camera.quaternion.clone().invert()
  const axes = ['X', 'Y', 'Z'].map((name, index) => {
    const direction = new THREE.Vector3().setComponent(index, 1).applyQuaternion(inverse)
    const horizontal = 44 + direction.x * 37, vertical = 44 - direction.y * 37
    const color = ['#f28369', '#7bd5a0', '#71b1ff'][index]
    return { depth: direction.z, svg: `<g data-axis="${['front', 'top', 'side'][index]}"><path d="M44 44 L${horizontal} ${vertical}" stroke="${color}" stroke-width="1.4"/><circle cx="${horizontal}" cy="${vertical}" r="9" stroke="${color}" fill="var(--glass)"/><text text-anchor="middle" x="${horizontal}" y="${vertical + 3.5}" fill="${color}">${name}</text></g>` }
  })
  get('#compass').innerHTML = `<svg viewBox="0 0 88 88">${axes.sort((first, second) => first.depth - second.depth).map(item => item.svg).join('')}<circle cx="44" cy="44" r="3" fill="var(--soft)"/></svg>`
  const unit = view.height / view.zoom / innerHeight
  const ref = unit * (innerWidth < 640 ? 43 : 72)
  const size = 10 ** Math.floor(Math.log10(ref))
  const length = [1, 2, 5, 10].map(value => value * size).sort((first, second) => Math.abs(first - ref) - Math.abs(second - ref))[0]
  get('#scale').textContent = `${Number(length.toPrecision(2))} m`
  get('#scaleRule').style.width = `${length / unit}px`
}

export function bindUI(app, state) {
  const { model, studio } = app
  for (const item of all('[data-icon]')) item.innerHTML = icon(item.dataset.icon)
  get('#count').textContent = `${model.parts.length} 零件`
  get('#groups').textContent = `${model.systems.length} 总成`
  const bounds = new THREE.Box3()
  for (const item of model.parts) if (item.subassemblyId !== 'escort_fleet') bounds.expandByObject(item.object, true)
  const extent = bounds.getSize(new THREE.Vector3())
  get('#dimensions').textContent = `${[extent.x, extent.z, extent.y].map(Math.round).join(' × ')} m`
  const buttons = Object.keys(views).slice(0, 5)
  get('#presets').innerHTML = buttons.map((name, index) => `<button data-preset="${name}" title="${views[name].name} (${index + 1})"><img alt=""/><span>${views[name].name}</span></button>`).join('')
  get('#ranges').innerHTML = controls.map(([key, label, unit]) => {
    const [min, max] = unit === '°' ? limits[key] : [0, 100]
    return `<div class="slider"><label for="${key}">${label}${key === 'explode' ? `<button id="play" title="播放或暂停爆炸分解" aria-label="播放或暂停爆炸分解">${icon('play')}</button>` : ''}</label><input type="range" min="${min}" max="${max}" id="${key}"/><output for="${key}"></output></div>`
  }).join('')
  for (const [key, , unit] of controls) get(`#${key}`).oninput = event => {
    const value = Number(event.target.value) / (unit === '%' ? 100 : 1)
    app.play(false)
    if (key === 'explode') app.setExplode(value)
    else if (key === 'armorOpacity') app.setArmorOpacity(value)
    else app.setKinematics({ [key]: value })
  }
  get('#fleet').onclick = () => app.setFleetMode(state.fleetMode === 'fleet' ? 'flagship_only' : 'fleet')
  get('#armor').onclick = () => app.setArmorOpacity(state.armorOpacity === 1 ? .25 : state.armorOpacity ? 0 : 1)
  get('#plume').onclick = () => app.setPlume(!state.plume)
  get('#orbit').onclick = () => app.orbit(!state.orbiting)
  get('#play').onclick = event => { event.preventDefault(); app.play(!state.playing) }
  get('#more').onclick = () => get('#more').setAttribute('aria-expanded', get('#controls').classList.toggle('expanded'))
  for (const item of all('[data-style]')) item.onclick = () => app.setRenderStyle(item.dataset.style)
  for (const item of all('[data-preset]')) item.onclick = () => app.setCameraPreset(item.dataset.preset)
  get('#theme').onclick = () => app.setTheme(state.theme === 'dark_lab' ? 'light_study' : 'dark_lab')
  get('#fullscreen').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
    else app.setLabView(true, true)
  }
  document.onfullscreenchange = () => { get('#fullscreen').innerHTML = icon(document.fullscreenElement ? 'exit' : 'fullscreen') }
  get('#home').onclick = () => app.setCameraPreset('hero')
  get('#fit').onclick = () => { studio.fit(); studio.draw() }
  get('#plus').onclick = () => studio.zoom(1.23)
  get('#minus').onclick = () => studio.zoom(1 / 1.23)
  get('#reset').onclick = app.reset
  get('#selection button').onclick = () => app.select(null)
  get('#compass').onclick = event => {
    const axis = event.target.closest('g')?.dataset.axis
    if (axis) app.setCameraPreset(axis)
  }
  get('#tree').onclick = () => app.tree(get('#systems').hidden)
  get('#closeTree').onclick = () => app.tree(false)
  get('#reveal').onclick = () => app.setStandaloneExplode(null, state.explode)
  get('#section').onclick = () => app.setSection({ enabled: !state.section, axis: get('#slice select').value })
  function slice() {
    const axis = get('#slice select').value, slider = get('#slice input')
    const span = { X: 90, Y: 26, Z: state.fleetMode === 'fleet' ? 80 : 35 }[axis]
    slider.style.setProperty('--progress', `${(Number(slider.value) + 100) / 2}%`)
    app.setSection({ enabled: true, axis, offset_mm: span * Number(slider.value) * 10 })
  }
  get('#slice select').onchange = slice
  get('#slice input').oninput = slice
  document.onkeydown = event => {
    if (event.target.tagName === 'INPUT' && event.target.type === 'text') return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'escape') { app.tree(false); app.select(null); app.setLabView(true, false) }
    if (key === 'c') get('#tree').click()
    if (key === 'f') get('#fullscreen').click()
    if (key === 'h') get('#home').click()
    if (key === 'r') app.reset()
    if (key === ' ' && event.target === document.body) { event.preventDefault(); get('#play').click() }
    if (buttons[Number(key) - 1]) app.setCameraPreset(buttons[Number(key) - 1])
  }
  function treeRows() {
    const query = get('#filter').value.trim().toLowerCase()
    const list = get('#systemRows')
    list.replaceChildren()
    for (const [index, system] of model.systems.entries()) {
      const members = model.parts.filter(item => item.subassemblyId === system.id)
      const match = `${labels[index]} ${system.id} ${system.name}`.toLowerCase().includes(query)
      const matches = members.filter(item => `${item.name} ${item.instanceId}`.toLowerCase().includes(query))
      if (!match && !matches.length) continue
      const row = document.createElement('div')
      row.className = 'system-row'
      const visible = members.some(item => item.object.visible)
      row.innerHTML = `<button title="独立查看" aria-pressed="${state.standalone === system.id}">${icon('cube')}${labels[index]}<small>${members.length}</small></button><button title="切换显隐">${icon(visible ? 'eye' : 'hidden')}</button>`
      row.firstChild.onclick = () => app.setStandaloneExplode(state.standalone === system.id ? null : system.id, state.explode)
      row.lastChild.onclick = () => app.toggleSystem(system.id)
      list.append(row)
      if (!match) for (const item of matches) {
        const result = document.createElement('button')
        result.className = 'part-result'
        result.textContent = item.instanceId
        result.onclick = () => { app.setStandaloneExplode(system.id, 0); app.select(item.instanceId); app.tree(false) }
        list.append(result)
      }
    }
    if (!list.children.length) list.textContent = '未找到匹配零件'
  }
  get('#filter').oninput = treeRows
  function update() {
    for (const [key, , unit] of controls) {
      const slider = get(`#${key}`)
      const value = Math.round((state[key] ?? state.input[key]) * (unit === '%' ? 100 : 1))
      slider.value = value
      slider.disabled = key === 'armorOpacity' ? !!state.standalone : key !== 'explode' && (state.explode > 0 || !!state.standalone && state.standalone !== (key === 'hangarDoor' ? 'hangar_bay' : key.startsWith('radar') ? 'bridge_mast' : 'railgun_turrets'))
      slider.style.setProperty('--progress', `${100 * (value - slider.min) / (slider.max - slider.min)}%`)
      slider.nextElementSibling.textContent = `${value}${unit}`
    }
    for (const button of all('[data-style]')) button.setAttribute('aria-pressed', button.dataset.style === state.style)
    get('#fleet').setAttribute('aria-pressed', state.fleetMode === 'fleet')
    get('#armor').setAttribute('aria-pressed', state.armorOpacity < 1)
    get('#armor span').textContent = !state.armorOpacity ? '隐藏' : state.armorOpacity < 1 ? '半透' : '装甲'
    get('#orbit').setAttribute('aria-pressed', state.orbiting)
    get('#plume').setAttribute('aria-pressed', state.plume)
    get('#plume').disabled = !!state.explode || !!state.section || state.style !== 'pbr_clean'
    for (const button of all('[data-preset]')) button.classList.toggle('selected', button.dataset.preset === state.preset)
    document.body.classList.toggle('detail', !!views[state.preset]?.height || !!state.standalone)
    get('#theme').innerHTML = icon(state.theme === 'dark_lab' ? 'sun' : 'moon')
    get('#play').innerHTML = icon(state.playing ? 'pause' : 'play')
    get('#status').textContent = state.explode ? `分解阶段 ${Math.ceil(state.explode * 5)} / 5` : state.standalone ? labels[model.systems.findIndex(system => system.id === state.standalone)] : '已装配'
    get('#selection').hidden = !state.selected
    if (state.selected) {
      const item = model.registry.get(state.selected)
      get('#selection strong').textContent = item.name
      get('#selection small').textContent = `${item.instanceId}  ·  ${item.material}`
    }
    get('#section').setAttribute('aria-pressed', !!state.section)
    get('#slice').hidden = !state.section
    if (!get('#systems').hidden) treeRows()
  }
  pointerInput(app, state)
  studio.onDraw(() => { if (!state.clean) compass(studio) })
  update()
  return update
}
