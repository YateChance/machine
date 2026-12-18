import * as THREE from 'three'
import { cycleCurve, chartAngle, slowMotion, radians } from './kin.js'
import { icon, button } from './icons.js'
import { systems } from './model.js'
import { viewNames } from './viewports.js'

export const get = id => document.getElementById(id)
export const modes = { assembly: '装配检视', motion: '运动仿真', exploded: '爆炸视图', disassemble: '逐件拆装', section: '剖面视图', quad: '工程四视图' }
const axisPoints = []
const read = (input, name) => input[name] ?? 0
const parameterSpecs = [
  ['rpm', '发动机转速', 600, 9000, 100, 'rpm'], ['gear', '变速箱挡位', 1, 7, 1, '挡'],
  ['steer', '转向', -1, 1, .01, '°'], ['bump', '悬架跳动', -28, 28, 1, 'mm'],
  ['door', '剪刀门', 0, 1, .01, '°'], ['wing', '主动尾翼', 0, 1, .01, '°']
]
export function formatted(id, value, unit) {
  const factor = { steer: 24, door: 66, wing: 17, explode: 100 }[id] ?? 1
  return `${+(value * factor).toFixed(1)} ${unit}`
}
export function sliderInput(id, value, min, max, step, label) {
  return `<input aria-label="${label}" type="range" data-param="${id}" min="${min}" max="${max}" step="${step}" value="${value}" style="--progress:${(value - min) / (max - min) * 100}%">`
}
export function parameter(id, label, min, max, step, unit, value) {
  return `<label class="parameter"><span class="row">${label}<output data-output="${id}" data-unit="${unit}">${formatted(id, value, unit)}</output></span>${sliderInput(id, value, min, max, step, label)}</label>`
}
export function motionControls(state) {
  return parameterSpecs.map(spec => parameter(...spec, read(state.input, spec[0]))).join('') +
    `<div class="actions">${button('idle', '怠速', 'engine', '怠速')}${button('limit', '极限工况', 'motion', '极限工况')}${button('glass', '单缸透视', 'eye', '单缸透视')}</div>`
}
export function modeControls(state) {
  if (state.mode === 'section') return `<div class="actions">${['X', 'Y', 'Z'].map(axis => `<button class="${axis === state.section.axis ? 'active' : ''}" data-action="axis:${axis}">${axis} 轴</button>`).join('')}</div>` +
    parameter('plane', '剖面偏移', -2250, 2250, 1, 'mm', state.section.offset_mm) +
    `<div class="actions">${button('exclude', '紧固件免剖切', 'section', state.section.excludeFasteners ? '保留紧固件' : '剖切全部')}${button('glass', '单缸透视', 'eye', '透视')}</div>`
  if (state.mode === 'disassemble') return `<p><small>点击实体选择零件，按配合顺序拆装。</small></p><div class="actions">${button('removeStep', '单步拆卸', 'disassemble', '单步拆卸')}${button('restoreStep', '单步装回', 'ghost', '单步装回')}${button('removeAll', '全部拆卸', 'exploded', '全部拆卸')}${button('assembleAll', '全部复原', 'assembly', '全部复原')}</div>`
  if (state.mode === 'exploded') return `<div class="actions">${button('guides', '爆炸引线', 'layers', '引线')}${button('flat', '零件平铺', 'quad', '平铺')}${button('animate', '展开或收拢', 'exploded', state.explode ? '收拢' : '展开')}</div>`
  return ''
}
export function partProperties(item, model, state) {
  if (!item) return ''
  const blocked = model.blockers(item.id, state.standalone), removed = model.removed.has(item.id)
  return `<div class="row"><b>${item.name}</b>${button('deselect', '取消选择', 'close')}</div><small>${item.nameEn}</small>
    <dl class="values"><dt>料号</dt><dd>${item.partNumber}</dd><dt>材质</dt><dd>${item.materialName ?? item.material}</dd>
    <dt>包络 / mm</dt><dd>${item.dimensionsMm.map(value => +value.toFixed(1)).join(' × ')}</dd><dt>估算质量</dt><dd>${item.massG.toLocaleString('en-US')} g</dd>
    <dt>配合</dt><dd>${item.mate}</dd></dl>${blocked.length && !removed ? `<small>需先拆卸：${model.registry.get(blocked[0]).name}${blocked.length > 1 ? ` 等 ${blocked.length} 件` : ''}</small>` : ''}
    <div class="actions">${removed ? button('restoreSelected', '装回零件', 'ghost', '装回') : button('removeSelected', '拆卸零件', 'disassemble', '拆卸')}
    ${blocked.length && !removed ? button('prerequisites', '先拆前置件', 'layers', '拆前置件') : button('focusPart', '聚焦选择', 'fit', '聚焦')}
    ${button('hideSelected', '隐藏零件', 'eyeOff')}</div>`
}

export function systemCards(systems, images, state) {
  return systems.map((system, index) => `<div class="system-slot"><button class="system ${state.standalone === system.id ? 'selected' : ''}" data-action="sub:${system.id}" title="独立取出 · ${system.name} · ${system.count} 件"><img alt="" draggable="false" src="${images[index]}"><span class="system-name">${system.name}</span><small>${system.count}</small></button>${button(`extract:${system.id}`, `独立爆炸 · ${system.name}`, 'exploded', '', 'class="extract"')}</div>`).join('')
}

export function createConsole(state, model, images) {
  const summary = model.summary()
  get('modes').innerHTML = Object.entries(modes).map(([mode, label]) => button(`mode:${mode}`, label, mode, label)).join('')
  get('global').innerHTML = button('help', '操作指南', 'help') + button('theme', '浅色研究棚', 'sun') + button('fullscreen', '全屏显示', 'fullscreen') +
    button('cad', '切换 CAD 工作台 (C)', 'cad', '<span>CAD 工作台</span><kbd>C</kbd>')
  get('rail').innerHTML = button('fit', '适合窗口 (F)', 'fit') + button('rotate', '自动旋转', 'rotate') + button('labels', '引线标注', 'labels') +
    '<i class="separator"></i>' + button('glass', '单缸玻璃透视 (G)', 'eye') + button('grid', '地面网格', 'grid') + button('reset', '复位视图 (R)', 'reset')
  get('dock-tools').innerHTML = button('door', '开启或关闭剪刀门 (D)', 'door', '<span>剪刀门</span>') + button('wing', '升起或降下尾翼', 'wing', '<span>尾翼</span>')
  get('controls').innerHTML = button('play', '播放运动 (空格)', 'play', '', 'id="play"') + '<i class="separator"></i>' +
    button('animate', '整车爆炸 (E)', 'exploded', '<span>整车爆炸</span>', 'id="explode-toggle"') + sliderInput('explode', 0, 0, 1, .001, '爆炸进度') +
    '<span id="explode-value">0%</span><i class="separator"></i>' + button('tune', '运动参数', 'tune') + button('tour', '自动导览', 'camera')
  get('telemetry').querySelector('button').innerHTML = icon('tune')
  get('count').textContent = `${systems.length} 组  /  ${summary.total} 个零件`
  get('rev').innerHTML = '<i></i>'.repeat(32)
  get('systems').innerHTML = systemCards(summary.subassemblies, images, state)
  get('bindings').innerHTML = [['左键拖动 / 双指滑动', '旋转 / 平移'], ['滚轮 / 双指缩放', '缩放'], ['单击零件', '工程属性'], ['空格', '播放 / 暂停'], ['C', 'CAD 工作台'], ['D / E', '剪刀门 / 爆炸视图'], ['G', '单缸透视'], ['F / R', '适合窗口 / 复位'], ['H', '隐藏 / 显示界面'], ['Esc', '返回上一级']].map(([key, description]) => `<div class="row"><span>${key}</span>${description}</div>`).join('')
  get('tour-cursor').innerHTML = icon('cursor')
  const bars = [...get('rev').children]
  const canvas = get('curve'), graph = canvas.getContext('2d')
  function telemetry(kin) {
    const cylinder = kin.cylinders[state.glassCylinder]
    const accent = state.theme === 'dark_lab' ? '#c0f557' : '#537e09'
    get('rpm').textContent = Math.round(kin.rpm).toLocaleString('en-US')
    bars.forEach((bar, index) => bar.classList.toggle('lit', index < kin.rpm / 9000 * bars.length))
    get('chart-name').textContent = `${state.glassCylinder + 1} 缸压力`
    get('pressure').textContent = `${cylinder.pressure.toFixed(1)} bar`
    const angles = kin.sides.map(side => Math.abs(side.yaw / radians)).sort((first, second) => second - first)
    get('ackermann').textContent = angles.map(value => `${value.toFixed(1)}°`).join(' / ')
    get('gear-ratio').textContent = `${kin.gear} / ${kin.ratio.toFixed(2)}:1`
    const width = canvas.width, height = canvas.height
    graph.clearRect(0, 0, width, height)
    graph.strokeStyle = '#949eac4a'; graph.lineWidth = 1.5
    graph.beginPath()
    for (let index = 0; index <= 4; index++) {
      graph.moveTo(index * width / 4, 0); graph.lineTo(index * width / 4, height)
      if (index % 2 === 0) { graph.moveTo(0, 3 + index * (height - 7) / 4); graph.lineTo(width, 3 + index * (height - 7) / 4) }
    }
    graph.stroke()
    const level = pressure => height - 8 - (height - 17) * Math.log(1 + pressure / 6) / Math.log(1 + 76 / 6)
    const position = cycle => chartAngle(cycle) / 720 * (width - 2) + 1
    graph.beginPath()
    for (let index = 0; index <= 180; index++) {
      graph.lineTo(index / 180 * width, level(cycleCurve[index].pressure))
    }
    graph.strokeStyle = accent; graph.lineWidth = 3; graph.lineJoin = 'round'; graph.stroke()
    graph.lineTo(width, height); graph.lineTo(0, height); graph.closePath()
    const gradient = graph.createLinearGradient(0, 8, 0, height)
    gradient.addColorStop(0, `${accent}46`); gradient.addColorStop(1, `${accent}03`)
    graph.fillStyle = gradient; graph.fill()
    for (const [key, color] of [['intake', '#68bbdf'], ['exhaust', '#eb9d65']]) {
      graph.beginPath()
      cycleCurve.forEach((sample, index) => graph.lineTo(index / 180 * width, height - 5 - sample[key] * height / 30))
      graph.strokeStyle = color; graph.lineWidth = 2; graph.stroke()
    }
    canvas.title = `进气 ${cylinder.intake.toFixed(1)} mm · 排气 ${cylinder.exhaust.toFixed(1)} mm`
    const pos = position(cylinder.cycle), rise = level(cylinder.pressure)
    graph.setLineDash([5, 5]); graph.beginPath(); graph.moveTo(pos, 0); graph.lineTo(pos, height); graph.strokeStyle = `${accent}99`; graph.lineWidth = 2; graph.stroke(); graph.setLineDash([])
    graph.beginPath(); graph.arc(pos, rise, 6.4, 0, Math.PI * 2); graph.fillStyle = accent; graph.fill()
  }
  function updateUI() {
    document.body.classList.toggle('cad', !state.lab)
    document.body.classList.toggle('light', state.theme === 'light_study')
    document.body.classList.toggle('quad', state.mode === 'quad')
    document.body.classList.toggle('clean', state.clean)
    get('whole').innerHTML = state.standalone ? `${icon('back')}返回整车` : `${icon('assembly')}整车视图`
    get('whole').title = state.standalone ? '返回整车' : '复位整车视图'
    get('strip').innerHTML = `${icon('layers')}${state.stripped ? '恢复车身' : '去壳底盘'}`
    get('preset').innerHTML = `${viewNames[state.preset] || '自由视角'}${icon('arrow')}`
    get('play').innerHTML = icon(state.playing ? 'pause' : 'play')
    get('play').title = `${state.playing ? '暂停运动' : '播放运动'} · 1/${slowMotion}× (空格)`
    get('telemetry-title').textContent = state.playing ? `V12 · 1/${slowMotion}×` : 'V12 发动机'
    get('play').setAttribute('aria-label', get('play').title)
    get('explode-toggle').querySelector('span').textContent = state.standalone ? '部件爆炸' : '整车爆炸'
    const active = { strip: state.stripped, grid: state.grid, labels: state.labels, glass: state.style === 'glass_cutaway', rotate: state.rotate, cad: !state.lab,
      door: state.input.door > 0, wing: state.input.wing > 0, animate: state.explode > 0, tour: state.tour, flat: state.flat, guides: state.guides,
      [`mode:${state.mode}`]: true, [`sub:${state.standalone}`]: true }
    for (const element of document.querySelectorAll('[data-action]')) {
      const key = element.dataset.action
      if (key in active || /^(mode|sub):/.test(key)) {
        element.classList.toggle(element.classList.contains('system') ? 'selected' : 'active', Boolean(active[key]))
        element.setAttribute('aria-pressed', Boolean(active[key]))
      }
    }
    const theme = document.querySelector('[data-action="theme"]')
    theme.innerHTML = icon(state.theme === 'dark_lab' ? 'sun' : 'moon')
    theme.title = state.theme === 'dark_lab' ? '浅色研究棚' : '深色实验室'
    get('selection').innerHTML = partProperties(model.registry.get(state.selected), model, state)
    const close = button('closePop', '关闭', 'close')
    get('motion-panel').innerHTML = state.pop === 'motion' ? `<div class="row"><b>运动参数</b>${close}</div>${motionControls(state)}` : ''
    get('view-menu').innerHTML = state.pop === 'camera' ? Object.entries(viewNames).filter(([key]) => key !== 'custom').map(([key, name]) => button(`camera:${key}`, name, key === 'iso' ? 'assembly' : 'camera', name)).join('') : ''
    get('mode-panel').innerHTML = state.pop === 'mode' ? `<div class="row"><b>${modes[state.mode]}</b>${close}</div>${modeControls(state)}` : ''
    get('tray').innerHTML = model.history.length ? `<span>托盘 · ${model.history.length}</span>${model.history.slice(-2).map(id => button(`socket:${id}`, '查看装配位置', 'ghost', model.registry.get(id).name)).join('')}${button('restoreStep', '装回上一个零件', 'back')}` : ''
    get('quad').innerHTML = state.mode === 'quad' ? ['俯视图', '正视图', '左视图', '等轴测'].map((label, index) => `<div><b>${label}</b>${index < 3 ? '<span></span>' : ''}</div>`).join('') : ''
    updateSliders()
  }
  function updateSliders() {
    get('explode-value').textContent = `${Math.round(state.explode * 100)}%`
    for (const input of document.querySelectorAll('input[data-param]')) {
      const id = input.dataset.param
      const value = id === 'plane' ? state.section.offset_mm : id === 'explode' ? state.explode : state.input[id]
      input.value = value
      input.style.setProperty('--progress', `${100 * (value - Number(input.min)) / (Number(input.max) - Number(input.min))}%`)
    }
    for (const output of document.querySelectorAll('[data-output]')) {
      const id = output.dataset.output
      output.value = formatted(id, id === 'plane' ? state.section.offset_mm : id === 'explode' ? state.explode : state.input[id], output.dataset.unit)
    }
  }
  return { updateUI, telemetry, updateSliders }
}

export function compass(camera, state) {
  const canvas = get('axes'), context = canvas.getContext('2d'), light = state.theme === 'light_study'
  context.clearRect(0, 0, 228, 208)
  const basis = new THREE.Quaternion().copy(camera.quaternion).invert()
  const axes = [[1, 0, 0, 'X', '#f7776a', 'side'], [0, 1, 0, 'Y', '#9dda73', 'top'], [0, 0, 1, 'Z', '#72aaff', 'front']]
  axisPoints.length = 0
  for (const [across, rise, depth, label, color, preset] of axes) {
    const projected = new THREE.Vector3(across, rise, depth).applyQuaternion(basis)
    for (const side of [-1, 1]) axisPoints.push({ across: 114 + projected.x * 74 * side, rise: 104 - projected.y * 74 * side, depth: projected.z * side, label: side > 0 ? label : '', color: side > 0 ? color : '#87919c', preset: side > 0 ? preset : label === 'X' ? 'right' : label === 'Z' ? 'rear' : 'iso' })
  }
  axisPoints.sort((first, second) => first.depth - second.depth)
  for (const point of axisPoints) {
    const { across, rise, label, color } = point
    context.beginPath(); context.moveTo(114, 104); context.lineTo(across, rise); context.strokeStyle = color; context.lineWidth = label ? 4 : 2.2; context.stroke()
    context.beginPath(); context.arc(across, rise, label ? 16 : 6.5, 0, Math.PI * 2); context.fillStyle = color; context.fill()
    if (label) { context.fillStyle = '#17212b'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.font = 'bold 21px inter'; context.fillText(label, across, rise + 1) }
  }
  context.beginPath(); context.arc(114, 104, 8.4, 0, Math.PI * 2); context.fillStyle = light ? '#5c6672' : '#e9eef3'; context.fill()
}

export function compassPick(event) {
  const rect = get('axes').getBoundingClientRect()
  const across = (event.clientX - rect.left) * 228 / rect.width, rise = (event.clientY - rect.top) * 208 / rect.height
  return axisPoints.toReversed().find(point => Math.hypot(point.across - across, point.rise - rise) < 28)?.preset || 'iso'
}

export function drawLabels(state, studio, model) {
  const { camera, renderer, ortho } = studio
  const width = renderer.domElement.clientWidth, height = renderer.domElement.clientHeight
  if (state.mode === 'quad') {
    get('quad').querySelectorAll('span').forEach((scale, index) => {
      const perMm = width / 2 / (ortho[index].right - ortho[index].left)
      const mm = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find(size => size * perMm >= 46) ?? 10000
      scale.style.width = `${mm * perMm}px`; scale.textContent = `${mm} mm`
    })
  }
  const visible = state.labels && state.lab && !state.clean && state.mode !== 'quad' && !state.flat && !state.explode && !state.selected && !state.rotate && !state.tour && width >= 900
  if (!visible) { get('leaders').replaceChildren(); get('labels').replaceChildren(); return }
  const data = state.standalone ? {
    powertrain_v12: [['cover_L', '双顶置凸轮轴', 1, -1], ['flywheel', '双质量飞轮', -1, 1]],
    wheels_brakes: [['caliper_FL', '六活塞卡钳', 1, -1]],
    transaxle_drivetrain: [['gearLid', '双离合变速箱', 1, -1]],
    front_suspension: [['rocker_FL', '推杆摇臂', 1, -1]], rear_suspension: [['coil_RL', '绞牙避震器', -1, -1]],
    cockpit_interior: [['steeringWheel', '赛车方向盘', 1, -1]], monocoque_chassis: [['floor', '碳纤维单体壳', -1, -1]],
    aero_bodywork: [['wing', '主动式尾翼', 1, -1]],
    cooling_thermal: [['radiator', '主散热器', 1, -1]], fuel_system: [['fuelCell', '中置油箱', -1, -1]],
    hydraulics_electronics: [['absPump', 'ABS 液压泵', 1, -1]]
  }[state.standalone] : [['lock_RL', '碳陶制动', 1, 1, 4], ['engineGlass', '65° V12 发动机', 1, -1, 0]]
  let paths = '', labels = ''
  for (const [id, label, side, direction, system] of data) {
    const part = model.registry.get(id)
    if (!part?.object.visible) continue
    const position = part.center.clone().project(camera)
    const across = (1 + position.x) * width / 2, rise = (1 - position.y) * height / 2
    const length = Math.min(width * .051, height * .111), offset = direction < 0 ? height * .139 : height * .142
    const endX = across + side * (length + 41), endY = rise + direction * offset
    if (endX < 103 || endX > width - 167 || endY < 25 || endY > height - 51 || side < 0 && endY < 210 && endX < 285) continue
    paths += `<path d="M${across},${rise}l${side * length},${direction * offset}h${side * 41}" fill="none" stroke="currentColor" stroke-opacity=".51" stroke-width="1"/><circle cx="${across}" cy="${rise}" r="6.5" stroke="var(--accent)" stroke-width="1.1" fill="#15191dc4"/><circle cx="${across}" cy="${rise}" r="2.6" fill="var(--accent)"/>`
    labels += `<button style="left:${endX + side * 4}px;top:${endY}px;transform:translate(${side > 0 ? 0 : -100}%,-50%)" data-action="${system === undefined ? `select:${id}` : `sub:${systems[system].id}`}">${label}${icon('plus')}</button>`
  }
  get('leaders').innerHTML = paths
  get('labels').innerHTML = labels
}
