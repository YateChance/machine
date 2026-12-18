import { BY_ID, BOM, SUBASSEMBLIES } from '../spec/hand-bom.js'
import { icon, logo } from './icons.js'
import { button, cameras, modes, styles, options, treeRows, propertyPanel } from './panels.js'
import { drawOverlays } from './drawing.js'

const get = id => document.getElementById(id)
const text = (id, value) => { const node = get(id); if (node && node.textContent !== value) node.textContent = value }

export function createShell() {
  get('app').innerHTML = `<header>
    <div class="brand">${logo}<b>DEX-HAND</b><span>MK-IV</span></div>
    <div class="document">${icon('file', 16)}<span>灵巧手总装配体</span><small>DH-04-000.ASM</small></div>
    <div class="tail"><span class="health"><i class="dot in"></i> 本地工作台</span>${button('export', 'export', '导出 BOM 清单', '导出 BOM')}${button('help', 'help', '操作帮助')}${button('fullscreen', 'expand', '全屏显示')}</div>
  </header>
  <nav>${Object.entries(modes).map(([key, [name, symbol]]) => button(`mode:${key}`, symbol, name, name, 'mode')).join('')}
    <i class="divider"></i>${button('quad', 'quad', '工程四视图', '工程四视图', 'mode')}
    <div class="tail"><div class="style-select">${icon('cube')}<select data-field="style" aria-label="渲染风格">${options(styles, 'pbr_edges')}</select></div>${button('reset', 'reset', '重置视图', '重置视图')}</div>
  </nav>
  <main>
    <aside id="left"><div class="panel-title">${icon('tree', 19)}<b>装配特征树</b><small>FEATURES</small>${button('collapse-tree', 'collapse', '折叠全部')}</div>
      <div class="filter">${icon('search', 16)}<input id="search" placeholder="搜索零件、料号…" autocomplete="off"><kbd>/</kbd></div>
      <div class="root-row" data-act="root">${icon('down', 15)}${icon('assembly', 19)}<b>DEX-HAND MK-IV</b><small>${BOM.length}</small></div>
      <div id="tree"></div><div class="tree-foot"><span><i class="dot in"></i> 在位</span><span><i class="dot out"></i> 托盘</span>${button('show-all', 'eye', '显示全部', '全部显示')}</div>
    </aside>
    <div id="viewport">
      <div id="drawing"></div>
      <div class="view-name"><span class="view-square"></span><b id="view-label"></b><i>/</i><span id="orientation"></span></div>
      <div id="views"><button data-act="camera-menu" title="切换视角"><svg viewBox="0 0 90 82" width="80" height="74"><path d="M45 4 81 22 45 41 9 22Z" fill="#fbfdff"/><path d="M9 22 45 41V79L9 59Z" fill="#d7e3ee"/><path d="M45 41 81 22V59L45 79Z" fill="#adc1d5"/><text x="45" y="25">TOP</text><text transform="translate(27 55) skewY(27)">BACK</text><text transform="translate(64 55) skewY(-27)">R</text></svg></button>
        <button data-act="camera-menu" class="angle">视角 ${icon('down', 13)}</button>
        <div class="pop" id="camera-menu" hidden>${Object.entries(cameras).map(([key, name]) => button(`camera:${key}`, 'cube', name, name)).join('')}</div>
      </div>
      <div id="triad"></div><div id="scale"></div>
      <div class="view-tools">${button('camera:iso', 'home', '等轴测视图')}${button('fit', 'fit', '适合窗口 F')}${button('zoom-in', 'zoomIn', '放大')}${button('zoom-out', 'zoomOut', '缩小')}<i class="divider"></i>${button('grid', 'grid', '切换网格')}${button('labels', 'label', '总成标注')}${button('focus-mode', 'expand', '隐藏或显示面板 Tab')}</div>
      <div id="hint" hidden></div>
    </div>
    <aside id="right"><div class="panel-title">${icon('sliders', 19)}<b>属性管理器</b><small>PROPERTIES</small>${button('right-panel', 'arrow', '收起属性栏')}</div><div id="properties"></div>
      <div class="help-strip">${icon('mouse', 16)} 左键旋转　右键平移　滚轮缩放</div>
    </aside>
    ${button('right-panel', 'back', '展开属性栏', '', 'reopen')}
  </main>
  <footer><div id="health"><i class="dot in"></i> 约束正常</div><span>${icon('cube', 15)}在位 <b id="installed"></b></span><span>${icon('axis', 15)}自由度 <b id="dof"></b></span><span>${icon('link', 15)}配合残差 <b id="error"></b></span><span>${icon('layers', 15)}三角面 <b id="triangles"></b></span><div class="tail"><span id="hover-info"></span><span>MMGS</span><span>1 单位 = 1 mm</span></div></footer>
  <dialog id="help"><div class="panel-title">${icon('help')} 操作帮助${button('help', 'close', '关闭帮助')}</div>
    ${[['左键拖动 / 右键拖动', '旋转 / 平移'], ['滚轮 / F', '缩放 / 适合窗口'], ['点击模型 / 双击树节点', '检视规格 / 独显'], ['Tab / Esc', '隐藏面板 / 清除选择'], ['1 · 2 · 3 · 4 · 5', '切换工作模式'], ['Q', '切换工程四视图']].map(([key, label]) => `<p class="pair"><span>${key}</span>${label}</p>`).join('')}
    <p>拆卸时点击零件检查前置锁紧件；拼装时点击青色虚影或托盘中的可装零件。运动面板的接触力由指垫表面止挡和执行器剩余行程估算。</p></dialog>`
  return get('viewport')
}

export class WorkbenchUI {
  constructor(stage, api) {
    this.stage = stage
    this.state = stage.state
    this.api = api
    this.engine = stage.engine
    this.expanded = new Set(['palm_chassis'])
    stage.onDraw = views => {
      drawOverlays(stage, views)
      text('triangles', stage.renderer.info.render.triangles.toLocaleString('en-US'))
    }
    stage.onPick = (id, ghost) => this.pick(id, ghost)
    stage.onHover = id => text('hover-info', id ? `${BY_ID.get(id).nameZh} · ${BY_ID.get(id).partNumber}` : '')
    document.addEventListener('click', event => {
      const action = event.target.closest('[data-act]')?.dataset.act
      if (action !== 'camera-menu') get('camera-menu').hidden = true
      if (action) this.action(action)
    })
    get('tree').addEventListener('dblclick', event => {
      const id = event.target.closest('.leaf')?.dataset.act.split(':')[1]
      if (id && this.state.mode !== 'disassemble') this.action(`isolate:${id}`)
    })
    get('search').oninput = () => this.tree()
    document.addEventListener('input', event => {
      const control = event.target
      if (control.dataset.field) this.input(control.dataset.field, control.type === 'checkbox' ? control.checked : control.value)
    })
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        get('camera-menu').hidden = true
        this.action('deselect')
      }
      if (event.target.matches('input,select') || get('help').open) return
      const key = event.key.toLowerCase()
      if (key === '/') { event.preventDefault(); get('search').focus() }
      if (key === 'tab') { event.preventDefault(); this.action('focus-mode') }
      if (key === 'f') this.action('fit')
      if (key === 'q') this.action('quad')
      if (/^[1-5]$/.test(key)) api.setMode(Object.keys(modes)[Number(key) - 1])
    })
  }

  tree() {
    get('tree').innerHTML = treeRows(this.state, this.engine, this.expanded, get('search').value.trim())
  }

  refresh() {
    const { state, stage, engine } = this
    this.tree()
    get('properties').innerHTML = propertyPanel(state, engine, stage.hand)
    document.querySelectorAll('nav .mode').forEach(element => {
      const action = element.dataset.act
      element.classList.toggle('active', action === 'quad' ? state.layout === 'quad' : action === `mode:${state.mode}`)
    })
    document.querySelector('[data-field=style]').value = state.style
    get('viewport').classList.toggle('quad', state.layout === 'quad')
    for (const key of ['grid', 'labels']) document.querySelector(`[data-act="${key}"]`).classList.toggle('on', state[key])
    text('view-label', state.flat ? 'BOM 平铺台' : modes[state.mode][0])
    text('installed', `${BOM.length - engine.removed.size} / ${BOM.length}`)
    const reset = state.isolate ? ['show-all', '退出独显'] : engine.busy ? ['', `拆装中 · ${engine.queue.length} 件待处理`] : null
    get('hint').hidden = !reset
    if (reset) get('hint').innerHTML = reset[0] ? button(reset[0], 'close', reset[1], reset[1]) : reset[1]
    this.dynamic()
  }

  dynamic() {
    const { state, stage } = this
    const { hand } = stage
    text('error', `${hand.maxError.toFixed(4)} mm`)
    text('dof', `${6 - hand.brokenChains.length} DOF`)
    const health = get('health')
    const broken = hand.brokenChains.length > 0
    if (health.classList.contains('broken') !== broken) {
      health.classList.toggle('broken', broken)
      health.innerHTML = broken ? `<i class="dot out"></i> 传动链断开` : `<i class="dot in"></i> 约束正常`
    }
    if (state.mode === 'motion') {
      state.values.forEach((value, index) => {
        text(`act-${index}`, index ? `${(value * 100).toFixed(0)} %` : `${(value * 85).toFixed(1)}°`)
        const slider = document.querySelector(`[data-field="act-${index}"]`)
        if (slider) {
          slider.value = value * 100
          slider.style.setProperty('--level', `${value * 100}%`)
        }
      })
      for (const [key, solution] of Object.entries(hand.fingers)) text(`force-${key}`, solution.pressure.toFixed(1))
    }
    if (state.mode === 'exploded') {
      const percent = Math.round(state.explode * 100)
      text('amount', `${percent}%`)
      document.querySelectorAll('.stages button').forEach((element, index) => {
        element.classList.toggle('done', percent >= [22, 45, 66, 84, 100][index])
        element.classList.toggle('current', percent > [0, 22, 45, 66, 84][index] && percent <= [22, 45, 66, 84, 100][index])
      })
    }
  }

  pick(id, ghost = false, inspect = false) {
    if (this.engine.busy) return
    this.state.selected = id || null
    if (id) {
      const part = BY_ID.get(id)
      this.expanded.add(part.subassemblyId)
      if (['fastener', 'pin', 'bearing'].includes(part.category)) this.expanded.add(`${part.subassemblyId}_hardware`)
    }
    if (id && !inspect && this.state.mode === 'disassemble') {
      if (!this.engine.installed(id) || ghost) this.engine.install(id)
      else if (!this.engine.guide) this.api.disassemblePart(id)
    }
    this.stage.paint()
    this.refresh()
    if (id && this.state.mode === 'assembly') get('properties').scrollTop = 0
  }

  input(field, value) {
    const { api, stage, state } = this
    if (field === 'style') return api.setRenderStyle(value)
    if (field === 'motion') return value !== 'custom' && api.setMotionPreset(value)
    if (field === 'target') return api.setGraspTarget(value)
    if (field === 'scope') return api.setExplode(state.explode, value)
    if (field === 'freeze') return api.setExplodeBasis(value)
    if (field === 'explode') return api.setExplode(value / 100, state.scope, true)
    if (field === 'exclude') return api.setSection({ ...state.section, excludeFasteners: value })
    if (field === 'offset') {
      text('secval', `${value} mm`)
      const slider = document.querySelector('[data-field=offset]')
      slider.style.setProperty('--level', `${100 * (value - slider.min) / (slider.max - slider.min)}%`)
      return api.setSection({ ...state.section, offset_mm: Number(value) }, true)
    }
    if (field.startsWith('act-')) {
      document.querySelector('[data-field=motion]').value = 'custom'
      return api.setActuatorValue(`ACT-${Number(field.slice(4)) + 1}`, value / 100)
    }
    state[field] = value
    stage.layout()
    this.refresh()
  }

  action(action) {
    const { stage, state, api, engine } = this
    const [command, key] = action.split(':')
    const toggleSet = (set, id) => set.has(id) ? set.delete(id) : set.add(id)
    switch (command) {
      case 'mode': return api.setMode(key)
      case 'quad': return api.setViewportLayout(state.layout === 'quad' ? 'single' : 'quad')
      case 'camera': return api.setCameraPreset(key)
      case 'camera-menu': get('camera-menu').hidden = !get('camera-menu').hidden; return
      case 'reset': case 'show-all':
        state.hidden.clear(); state.ghost.clear(); state.isolate = null; state.selected = null
        if (command === 'reset') state.preset = 'iso'
        break
      case 'zoom-in': case 'zoom-out': {
        stage.camera.position.sub(stage.controls.target).multiplyScalar(command === 'zoom-in' ? 0.8 : 1.25).add(stage.controls.target)
        stage.controls.update()
        return
      }
      case 'fit': stage.fit(); return
      case 'help': return get('help').open ? get('help').close() : get('help').showModal()
      case 'fullscreen': return document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
      case 'focus-mode': get('app').classList.toggle('focus-mode'); return
      case 'right-panel': get('app').classList.toggle('no-right'); return
      case 'labels': case 'grid': return this.input(command, !state[command])
      case 'fold': toggleSet(this.expanded, key); this.tree(); return
      case 'collapse-tree': case 'root':
        if (this.expanded.size) this.expanded.clear()
        else for (const sub of SUBASSEMBLIES) this.expanded.add(sub.id)
        this.tree(); return
      case 'select': case 'inspect': return this.pick(key, false, command === 'inspect')
      case 'deselect': return this.pick(null)
      case 'isolate': state.isolate = state.isolate === key ? null : key; break
      case 'eye': case 'ghost': {
        const ids = BY_ID.has(key) ? [key] : BOM.filter(part => part.subassemblyId === key).map(part => part.instanceId)
        const set = command === 'eye' ? state.hidden : state.ghost
        const clear = ids.every(id => set.has(id))
        for (const id of ids) clear ? set.delete(id) : set.add(id)
        break
      }
      case 'flat': return api.setFlatLayCatalog(!state.flat)
      case 'phase': return api.setExplode([0.22, 0.45, 0.66, 0.84, 1][key], state.scope)
      case 'remove-mode': case 'guide': if (!engine.busy) api.setAssemblyGuide(command === 'guide'); return
      case 'step-remove': return api.disassembleStep()
      case 'step-install': return api.reassembleStep()
      case 'all-remove': return api.disassembleAll()
      case 'all-install': return api.assembleAll()
      case 'install': return engine.install(key)
      case 'unlock': return api.disassemblePart(engine.focus, { autoPrerequisites: true })
      case 'play': state.playing = !state.playing; this.refresh(); return
      case 'zero': return api.setMotionPreset('open_rest')
      case 'axis': return api.setSection({ ...state.section, axis: key, offset_mm: key === 'y' ? 72 : 0 })
      case 'export': {
        const columns = ['instanceId', 'partNumber', 'nameZh', 'nameEn', 'subassemblyId', 'category', 'material', 'dimensions_mm', 'mass_g', 'mateType', 'parentInstanceId', 'blockedBy']
        const csv = [columns.join(','), ...BOM.map(part => columns.map(column => `"${part[column] ?? ''}"`).join(','))].join('\r\n')
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv' }))
        link.download = 'DH-04-000-BOM.csv'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1500)
        return
      }
      default: return
    }
    stage.layout()
    if (['reset', 'show-all', 'isolate'].includes(command)) stage.fit()
    this.refresh()
  }
}
