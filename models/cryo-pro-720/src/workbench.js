import * as THREE from 'three'
import { systems } from './model.js'
import { icon, emblem } from './icons.js'
import { readout } from './instruments.js'
import { rad, turn } from './kin.js'
import { boundsFor } from './studio.js'

const tabs = [['overview', 'cube', '整机总览'], ['thermal', 'cycle', '制冷循环'], ['doors', 'door', '门体机构'], ['explode', 'explode', '爆炸拆解']]
const fields = {
  rpm: ['压缩机转速', 1200, 4500, 50, 'RPM'], ambientTempC: ['环境温度', 16, 43, 1, '°C'], leftDoor: ['左门开角', 0, 105, .1, '°'],
  rightDoor: ['右门开角', 0, 105, .1, '°'], freezerDrawer: ['冷冻抽屉', 0, 380, 1, 'mm'], crisperDrawer: ['果蔬抽屉', 0, 170, 1, 'mm'],
  shelf: ['折叠搁板', 0, 145, 1, 'mm'], tray: ['上层滑篮', 0, 100, 1, '%'], damper: ['风门开度', 0, 90, 1, '°'], iceHarvest: ['脱冰拨爪', 0, 360, 1, '°'],
  explode: ['爆炸进度', 0, 100, 1, '%'], crankAngle: ['曲轴角度', 0, 360, 1, '°'], loadKg: ['抽屉载荷', 0, 120, 1, 'kg']
}
const pools = {
  overview: ['leftDoor', 'rightDoor', 'freezerDrawer', 'rpm', 'ambientTempC'],
  thermal: ['rpm', 'ambientTempC', 'damper', 'iceHarvest'], doors: ['leftDoor', 'rightDoor', 'freezerDrawer', 'crisperDrawer', 'loadKg'],
  explode: ['explode'], compressor: ['rpm', 'crankAngle', 'ambientTempC', 'explode']
}
const labels = ['箱体框架', '压缩机舱', '双蒸发器', '法式双门', '冷冻抽屉', '搁板果蔬盒', '制冰净水', '电控线束']
const slides = [['explode'], ['crankAngle', 'rpm', 'explode'], ['damper', 'rpm', 'explode'], ['leftDoor', 'rightDoor', 'explode'], ['freezerDrawer', 'tray', 'explode'], ['shelf', 'crisperDrawer', 'explode'], ['iceHarvest', 'explode'], ['explode']]
const format = num => String(num).padStart(2, '0')
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<','&lt;').replaceAll('"', '&quot;')
const tool = (id, glyph, title, show = false) => `<button class="tool" data-action="${id}" title="${title}" aria-label="${title}">${icon(glyph)}${show ? title : ''}</button>`
const buttons = [ ['fit','fit','适合窗口'], ['window','cube','侧壁观察窗'], ['strip','layers','剥离箱体'], ['glass','glass','玻璃追踪'], ['section','section','工程剖切'], ['quad','quad','四视图'] ]
const html = (element, value) => { if (element._markup !== value) { element.innerHTML = value; element._markup = value } }

export function createInterface(app, state, actions) {
  const { model, studio } = app, root = document.querySelector('#interface')
  const query = selector => root.querySelector(selector), all = selector => [...root.querySelectorAll(selector)]
  const summary = app.getBOMSummary(), quantities = new Map()
  for (const row of model.parts) quantities.set(row.partNumber, (quantities.get(row.partNumber) || 0) + 1)
  const expanded = new Set(['cabinet_shell'])
  const cards = summary.map(({ id, count, name, index }) => `<button class="module" title="${name} · ${count} 件" data-system="${id}"><span class="index">${format(index + 1)}</span><canvas width="220" height="130"></canvas><span class="module-name">${labels[index]}</span></button>`).join('')
  root.innerHTML = `<header><div class="brand">${emblem}<div><strong>CRYO<span>–</span>PRO <b>720</b></strong><small>REFRIGERATION LAB</small></div></div>
    <nav>${tabs.map(([id, glyph, label]) => `<button data-tab="${id}">${icon(glyph, 17)}${label}</button>`).join('')}</nav>
    <div class="rightTools">${tool('theme', 'sun', '切换主题')}${tool('reset', 'reset', '重置装配')}<button class="switch" data-action="workbench">${icon('cad')}<span>CAD 工作台</span><kbd>C</kbd></button></div></header>
    <aside class="lab left-scroll" id="instrument"></aside>
    <aside class="cad" id="treePanel"><h3>${icon('layers', 16)} 装配树 <small>${model.parts.length} 件</small></h3>
      <label class="search">${icon('search', 15)}<input id="search" placeholder="搜索零件、料号或实例" autocomplete="off"></label>
      <div class="treeTools"><button data-action="collapse">收起全部</button><button data-action="showAll">全部显示</button></div><div id="tree"></div></aside>
    <aside id="inspector"><div id="properties" class="cad"></div><div id="module-head"><h3>子总成 <small>08</small></h3>${tool('exit','back','返回整机')}</div><div class="module-grid">${cards}</div></aside>
    <div id="viewport-ui"><div id="viewTitle"></div><div class="camera-tools">${buttons.map(row => tool(...row)).join('')}<span></span>${tool('clean','fullscreen','纯净视图 F')}</div>
    <div id="quadLabels">${['俯视 · TOP','正视 · FRONT','右视 · RIGHT','透视 · ISO'].map(name => `<div>${name}</div>`).join('')}</div>
    <div id="cut-tools">${['X', 'Y', 'Z'].map(axis => `<button data-axis="${axis}">${axis}</button>`).join('')}<input id="cut" type="range" step="1"/><output></output>${tool('flip', 'cycle', '翻转剖切方向')}${tool('section','close','关闭剖切')}</div>
    <div id="projection"><svg></svg><div></div></div><div id="axis"></div><div id="scale"></div><div id="notice"></div><div id="selection"></div></div>
    <footer><div class="transport"><button class="play" data-action="play" title="机构运行 / 暂停">${icon('play', 22)}</button><div><b id="runLabel">运行机构</b><button data-action="film">${icon('film', 14)} 自动导览</button></div></div>
      <div id="controls"></div><div id="secondary"></div></footer>
    <div id="tray"></div><div id="status"><span><i class="status"></i> <span id="readyText">装配就绪</span></span><span class="total">${model.parts.length} 零件 <i></i> ${quantities.size} 料号 <i></i> 8 子总成</span><span class="tips">拖动旋转 · 滚轮缩放 · 右键平移</span><span>MM <i></i> Y-UP</span></div>`
  const instrument = query('#instrument'), tree = query('#tree'), properties = query('#properties'), controls = query('#controls')
  const cut = query('#cut')
  let currentFields = '', lastTree = '', pending = true, lastThumb = '', thumbTimer
  function group() { return systems.find(row => row.id === state.standalone) }
  function layout() {
    document.body.classList.toggle('workbench', !state.lab)
    document.body.classList.toggle('clean', state.clean)
    document.body.classList.toggle('quad', state.mode === 'quad')
    root.hidden = state.clean
    query('.switch span').textContent = state.lab ? 'CAD 工作台' : '实验室'
    studio.resize()
  }
  function dirty() { pending = true; clearTimeout(thumbTimer); thumbTimer = setTimeout(thumbnails, 150) }
  function thumbnails() {
    if (!pending || state.clean || state.playing) return
    pending = false
    for (const [index, canvas] of all('.module canvas').entries()) studio.thumbnail(systems[index], canvas)
  }
  function buildTree(force = false) {
    if (state.lab && !force) return
    const term = query('#search').value.toLowerCase().trim()
    const signature = `${term}:${[...expanded]}:${state.selected}:${[...state.hidden]}:${[...state.blocked]}:${state.standalone}:${state.removed.size}:${state.solo}`
    if (lastTree === signature && !force) return
    lastTree = signature
    const scroll = tree.scrollTop
    tree.innerHTML = summary.map(({ id, name }) => {
      const items = model.parts.filter(item => item.subassemblyId === id && `${item.name} ${item.instanceId} ${item.partNumber}`.toLowerCase().includes(term))
      const open = term || expanded.has(id)
      const eye = key => `<button data-toggle="${key}" title="显隐">${icon(state.hidden.has(key) ? 'off' : 'eye', 14)}</button>`
      if (!items.length) return ''
      return `<div class="folder ${open ? 'opened' : ''}"><div><button data-folder="${id}">${icon('next', 13)}${icon('layers', 15)}<strong>${name}</strong><small>${items.length}</small></button>${eye(id)}</div>
       ${open ? items.map(item => `<div class="leaf ${item.instanceId === state.selected || state.blocked.has(item.instanceId) ? 'active' : ''} ${state.removed.has(item.instanceId) ? 'removed' : ''}"><button data-part="${item.instanceId}" title="${item.name} · ${item.partNumber}">${icon(item.fastener ? 'focus' : 'cube', 13)}<span>${item.name}</span></button>${eye(item.instanceId)}</div>`).join('') : ''}</div>`
    }).join('') || `<p class="note">未找到匹配零件：${escape(term)}</p>`
    tree.scrollTop = scroll
  }
  function selection() {
    const item = model.registry.get(state.selected)
    if (item) expanded.add(item.subassemblyId)
    buildTree()
    if (item && !state.lab) tree.querySelector('.active')?.scrollIntoView({ block: 'nearest' })
  }
  function syncDetails(kin) {
    const item = model.registry.get(state.selected), focus = group()
    const itemButtons = item ? `<div class="actionRow">${tool('focus', 'focus', '聚焦', true)}${tool('solo', 'eye', state.solo ? '退出独显' : '独显', true)}${tool('remove', state.removed.has(item.instanceId) ? 'undo' : 'explode', state.removed.has(item.instanceId) ? '复装' : '拆卸', true)}</div>` : ''
    const pair = (name, value) => `<div class="prop"><small>${name}</small><span>${value}</span></div>`
    const title = item?.name || focus?.name || 'CRYO–PRO 720'
    const summaryText = item ? pair('料号', item.partNumber) + pair('实例', item.instanceId) + pair('材质', item.material) + pair('外包络 / mm', item.dimensions.map(value => +value.toFixed(1)).join(' × ')) + pair('估算质量', `${item.massG.toLocaleString('en-US')} g`) + pair('约束', item.motion === 'fixed' ? item.followId ? '母体随动' : '固定配合' : item.motion) + pair('拆卸前置', item.blockedBy.join(' · ') || '无') :
      pair('装配层级', focus ? focus.code + ' / 独立域' : '整机总成') + pair('零件实例', focus ? summary[focus.index].count : model.parts.length) + pair('标称容积', '720 L') + pair('外形 / mm', '912 × 760 × 1785') + pair('曲柄残差', `${kin.piston.residual.toFixed(6)} mm`)
    html(properties, `<h3>属性与约束 ${icon('ruler', 17)}</h3><h4>${title}</h4>${summaryText}${itemButtons}<div class="divider"></div>`)
    html(query('#selection'), item && state.lab ? `<div><strong>${title}</strong><small>${item.partNumber} · ${item.material}</small></div>${itemButtons}${tool('deselect', 'close', '取消选择')}` : '')
    const active = focus || state.tab !== 'overview'
    const titleKey = focus?.name || tabs.find(tab => tab[0] === state.tab)?.[2] || '压缩机内核'
    html(query('#viewTitle'), active ? `${tool('overview', 'back', '整机总览')}<span>${titleKey}</span>${focus ? `<small>${summary[focus.index].count} 件</small>` : ''}` : '')
    query('#notice').textContent = state.notice
    query('#readyText').textContent = state.removed.size ? `托盘 ${state.removed.size} 件` : state.explode ? `分解 ${Math.round(state.explode * 100)}%` : state.playing ? '导览中' : state.running ? '机构运行 · 1:45' : kin.active ? '装配就绪' : kin.thermal.state
    html(query('#tray'), state.removed.size ? `<span>托盘 · ${state.removed.size}</span>${[...state.removed].slice(-3).map(id => `<button data-part="${id}">${model.registry.get(id).name}</button>`).join('')}${tool('undo','undo','逆序复装',true)}${tool('restore','reset','全部复装',true)}` : '')
  }
  function syncSliders(kin) {
    const focus = group()
    const names = focus ? slides[focus.index] : pools[state.tab] || pools.overview
    const signature = `${names.join('-')}-${state.lab}-${state.tab}`
    if (signature !== currentFields) {
      currentFields = signature
      controls.innerHTML = names.map(key => {
        const [label, min, max, step] = fields[key]
        return `<label class="slider"><span>${label}<output></output></span><input aria-label="${label}" type="range" data-field="${key}" min="${min}" max="${max}" step="${step}"></label>`
      }).join('')
    }
    for (const node of all('[data-field]')) {
      const key = node.dataset.field, [, min, max, , suffix] = fields[key]
      const value = key === 'explode' ? state.explode * 100 : key === 'crankAngle' ? (kin.crankAngle % turn + turn) % turn / rad : ['rpm','ambientTempC','loadKg'].includes(key) ? state.input[key] : state.input[key] * max
      node.value = value; node.style.setProperty('--pct', `${(value - min) / (max - min) * 100}%`)
      node.parentElement.querySelector('output').textContent = `${Math.round(value * 10) / 10}${suffix === '°' || suffix === '%' ? '' : ' '}${suffix}`
    }
    const extras = query('#secondary')
    if (!state.lab || state.tab === 'explode') html(extras, `${tool('step','next','逐件拆卸',true)}${tool('undo','undo','撤销')}${tool('all','explode','全部拆卸')}${tool('restore','reset','复装全部')}`)
    else if (state.tab === 'thermal') html(extras, `${tool('defrost','heat',state.input.defrost ? '取消化霜' : '化霜',true)}<select aria-label="三通阀位" id="branch">${[['both','双路'],['fresh','冷藏'],['frozen','冷冻']].map(([value, name]) => `<option value="${value}" ${state.input.branch === value ? 'selected' : ''}>${name}</option>`).join('')}</select>`)
    else html(extras, `${tool('reset','reset','复位',true)}`)
  }
  function annotations() {
    if (state.clean) return
    const { view, rect, camera } = studio, box = query('#projection')
    const angle = view.azimuth * rad, elevation = view.elevation * rad
    const axes = [[Math.cos(angle), Math.sin(angle) * Math.sin(elevation), 'X', '#ed917d'], [0, -Math.cos(elevation), 'Y', '#80c19d'], [-Math.sin(angle), Math.cos(angle) * Math.sin(elevation), 'Z', '#82b8fa']]
    html(query('#axis'), `<svg viewBox="0 0 76 76">${axes.map(([across, up, letter, color]) => `<path d="M38 38l${across * 24} ${up * 24}" stroke="${color}" stroke-width="1.65"/><text x="${38 + across * 32}" y="${41 + up * 32}" text-anchor="middle" fill="${color}">${letter}</text>`).join('')}<circle cx="38" cy="38" r="2.8" fill="currentColor"/></svg>`)
    const mmPixel = view.height / view.zoom / rect.height * (studio.quad ? 2 : 1)
    const span = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(value => value > mmPixel * 48) || 10000
    html(query('#scale'), `<span style="width:${span / mmPixel}px"></span>${span} mm`)
    const targets = state.lab && !state.standalone && !state.explode && !state.selected && state.mode !== 'quad' && !state.playing && !state.strip && !state.section.enabled && state.tab === 'overview' && rect.width > 950 && view.zoom < 1.5 ? [
      ['R.face', [399, 1490, 410], '法式双门', 1, -30], ['drawer.face', [388, 490, 410], '三节滑轨', 1, 22], ['cond.fins', [-395, 175, -190], '冷凝器', -1, -35]
    ] : []
    let svg = '', labelsHTML = ''
    for (const [id, point, text, sign, offset] of targets) {
      const part = model.registry.get(id)
      if (!part.object.visible) continue
      const location = new THREE.Vector3(...point).applyMatrix4(part.frame.matrixWorld).project(camera)
      const left = (location.x + 1) * rect.width / 2, top = (1 - location.y) * rect.height / 2
      const finish = left + sign * 59, level = top + offset
      if (finish < 330 || finish > rect.width - 298 || level < 30 || level > rect.height - 35) continue
      svg += `<path d="M${left} ${top}l${sign * 23} ${offset}H${finish}"/><circle cx="${left}" cy="${top}" r="3"/>`
      labelsHTML += `<button data-part="${id}" style="left:${finish}px;top:${level}px;transform:translate(${sign > 0 ? '0' : '-100%'},-50%)">${text}</button>`
    }
    html(box.querySelector('svg'), svg); html(box.querySelector('div'), labelsHTML)
  }
  studio.afterDraw = annotations
  function sync(kin) {
    if (state.clean) return
    const focus = group()
    const progress = Math.round(state.explode * 100)
    if (state.tab === 'explode' || focus && focus.index !== 1 && focus.index !== 3) {
      const stages = ['外层让位', '模块退避', '接口分离', '沿轴抽出', '分层停靠']
      html(instrument, `<div class="eyebrow"><i class="status"></i>${focus ? '独立子总成' : '整机分解'}</div><div class="large">${progress}<em>%</em></div><h4>${focus?.name || '五阶段爆炸'}</h4><div class="steps">${stages.map((name, index) => `<button data-progress="${(index + 1) * .2}" class="${progress >= index * 20 ? 'on' : ''}"><small>${format(index + 1)}</small>${name}</button>`).join('')}</div><p class="note">${state.removed.size} 件已移至托盘</p>`)
    } else html(instrument, readout(kin, focus?.index === 1 ? 'compressor' : focus?.index === 3 ? 'doors' : state.tab))
    const active = { window: state.window && !state.standalone, strip: state.strip, glass: state.style === 'glass', section: state.section.enabled, quad: studio.quad, play: state.running, film: state.playing, defrost: state.input.defrost }
    for (const item of all('button[data-action]')) item.classList.toggle('active', Boolean(active[item.dataset.action]))
    all('[data-tab]').forEach(item => item.classList.toggle('active', state.tab === item.dataset.tab))
    all('.module').forEach(item => item.classList.toggle('active', item.dataset.system === state.standalone))
    query('[data-action="exit"]').hidden = !state.standalone
    html(query('[data-action="theme"]'), icon(state.theme === 'light_study' ? 'moon' : 'sun'))
    html(query('.play'), icon(state.running || state.playing ? 'pause' : 'play', 22))
    query('#runLabel').textContent = state.playing ? `导览 ${(state.time * 6).toFixed(1)} s` : state.running ? '暂停运行' : '运行机构'
    query('#cut-tools').hidden = !state.section.enabled
    if (state.section.enabled) {
      const axis = state.section.axis
      cut.min = axis === 'Y' ? -100 : -600; cut.max = axis === 'Y' ? 1880 : 800; cut.value = state.section.offset_mm
      query('#cut-tools output').textContent = `${axis} ${Math.round(+cut.value)} mm`
      all('[data-axis]').forEach(item => item.classList.toggle('active', item.dataset.axis === axis))
    }
    syncSliders(kin); syncDetails(kin); buildTree()
    const hash = [state.theme, state.input.leftDoor, state.input.rightDoor, state.input.freezerDrawer, state.input.iceHarvest, state.input.crisperDrawer, state.explode, state.style, state.section.enabled, studio.rect.width].join(':')
    if (!state.playing && hash !== lastThumb) { lastThumb = hash; dirty() }
  }
  function changeTab(name) {
    const lab = state.lab
    app.reset(); app.setLabView(lab, false); state.tab = name
    if (name === 'thermal') {
      actions.park(); state.window = false; state.strip = true
      actions.setCamera({ azimuth: 144, elevation: 12, height: 2300, target: [0, 835, -70] })
    } else if (name === 'doors') {
      Object.assign(state.input, { leftDoor: 1, rightDoor: 1, freezerDrawer: .83 }); state.window = false
      actions.setCamera({ azimuth: -12, elevation: 16, height: 2460 })
    } else if (name === 'explode') { app.setExplode(.65); return }
    actions.render()
  }
  function doAction(action) {
    const chosen = model.registry.get(state.selected)
    const actionsMap = {
      workbench: () => app.setLabView(!state.lab), theme: () => app.setTheme(state.theme === 'dark_lab' ? 'light_study' : 'dark_lab'),
      reset: () => { const lab = state.lab; app.reset(); app.setLabView(lab) }, overview: () => changeTab('overview'), exit: () => changeTab('overview'),
      fit: () => actions.render({ fit: true }), clean: () => app.setLabView(state.lab, !state.clean),
      window: () => app.setInspectionWindow(!state.window), strip: () => app.setStripShell(!state.strip), glass: () => app.setRenderStyle(state.style === 'glass' ? 'solid' : 'glass'),
      section: () => app.setSection({ enabled: !state.section.enabled }), flip: () => app.setSection({ flip: !state.section.flip }),
      quad: () => app.setMode(studio.quad ? 'single' : 'quad'), deselect: () => app.selectPart(null),
      play: () => app.play(!state.running && !state.playing, 'motor'), film: () => { if (state.playing) app.play(false); else { changeTab('overview'); app.play(true) } },
      collapse: () => { expanded.clear(); buildTree(true) }, showAll: () => { state.hidden.clear(); state.solo = null; actions.render() },
      focus: () => { if (chosen) { studio.fit(boundsFor(model, item => item === chosen), 1.48); studio.draw() } },
      solo: () => { state.solo = state.solo ? null : state.selected; actions.render({ fit: true }) },
      remove: () => { if (chosen) state.removed.has(state.selected) ? app.reassemblePart(state.selected) : app.disassemblePart(state.selected) },
      defrost: () => app.setActuatorValue('defrost', !state.input.defrost),
      step: () => app.stepAssembly(1), undo: () => app.stepAssembly(-1), all: () => app.stepAssembly(1, true), restore: () => app.stepAssembly(-1, true)
    }
    actionsMap[action]?.()
  }
  root.addEventListener('click', event => {
    const node = event.target.closest('button,[data-part]')
    if (!node) return
    const { action, tab, system, part, folder, toggle, axis, progress } = node.dataset
    if (action) doAction(action)
    else if (tab) changeTab(tab)
    else if (system) {
      if (state.standalone === system) changeTab('overview')
      else {
        state.tab = 'overview'; app.setStandaloneExplode(system, 0)
        if (system === 'compressor_bay') {
          state.hidden.add('comp.cap'); state.hidden.add('comp.bezel')
          actions.setCamera({ azimuth: 168, elevation: 13, height: 758, target: [0, 175, -188] }); actions.render()
        } else if (system === 'electronics_controls') {
          state.hidden.add('ecu.cover'); actions.setCamera({ azimuth: 152, elevation: 14, height: 320, target: [351, 147, -180] }); actions.render()
        } else if (system === 'ice_water_system') {
          state.hidden.add('ice.face'); actions.setCamera({ azimuth: -23, elevation: 12, height: 480, target: [-185, 496, 57] }); actions.render()
        }
      }
    } else if (part) app.selectPart(part)
    else if (folder) { expanded.has(folder) ? expanded.delete(folder) : expanded.add(folder); buildTree() }
    else if (toggle) { state.hidden.has(toggle) ? state.hidden.delete(toggle) : state.hidden.add(toggle); actions.render() }
    else if (axis) app.setSection({ axis, offset_mm: axis === 'Y' ? 900 : 0 })
    else if (progress) app.setExplode(+progress)
  })
  root.addEventListener('input', event => {
    const node = event.target, key = node.dataset.field
    if (node.id === 'search') return buildTree()
    if (node.id === 'branch') return app.setActuatorValue('branch', node.value)
    if (node.id === 'cut') return app.setSection({ offset_mm: +node.value })
    if (!key) return
    const value = +node.value
    if (key === 'explode') { if (value) for (const id of ['comp.cap', 'comp.bezel', 'ecu.cover', 'ice.face']) state.hidden.delete(id); return app.setExplode(value / 100) }
    if (key === 'crisperDrawer' && state.standalone === 'interior_shelving') Object.assign(state.input, { leftDoor: 1, rightDoor: 1 })
    app.setActuatorValue(key, ['rpm', 'ambientTempC', 'loadKg'].includes(key) ? value : key === 'crankAngle' ? value * rad : value / fields[key][2])
  })
  document.addEventListener('keydown', event => {
    if (event.target.tagName === 'INPUT' && event.target.type === 'text' || event.ctrlKey || event.metaKey || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'c') doAction('workbench')
    if (key === 'f' || key === 'escape' && state.clean) doAction('clean')
    else if (key === 'escape') changeTab('overview')
    if (key === ' ' && !event.target.closest('button')) { event.preventDefault(); doAction('play') }
    if (key === 'r') doAction('reset')
    if (key === 'x') doAction('section')
  })
  return { layout, sync, selection, thumbnails, dirty }
}
