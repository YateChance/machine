import { button, icon } from './icons.js'
import { get, modes, motionControls, modeControls, parameter, partProperties, systemCards } from './console.js'
import { systems } from './model.js'

export function workbench(state, model, images) {
  const summary = model.summary(), expanded = new Set()
  const tree = get('tree'), properties = get('properties')
  tree.innerHTML = `<div class="panel-section"><div class="row"><b>装配树</b><small>${summary.total} 件</small></div>
    <label class="filter">${icon('search')}<input type="search" autocomplete="off" id="filter" aria-label="搜索零件" placeholder="名称或料号"></label></div>
    <div class="tree-block"><div class="tree-item">${button('whole', '返回整车', 'assembly', '<b>APEX V12 GT</b>')}${button('showAll', '显示全部', 'eye')}</div><div id="tree-list"></div></div>`
  function renderTree() {
    const filter = get('filter').value.trim().toLowerCase(), treeList = get('tree-list')
    treeList.innerHTML = systems.map(system => {
      const members = model.parts.filter(item => item.system === system.index && (!filter || [item.name, item.nameEn, item.id, item.partNumber, system.name].join(' ').toLowerCase().includes(filter)))
      if (!members.length) return ''
      const open = filter || expanded.has(system.id), hidden = members.every(item => state.hidden.has(item.id))
      return `<div class="tree-item ${open ? 'open' : 'closed'} ${state.standalone === system.id ? 'selected' : ''}">
        ${button(`expand:${system.id}`, '展开 / 收起', 'arrow', `<span>${system.name}</span><small>${members.length}</small>`)}
        ${button(`visible:${system.id}`, '显示 / 隐藏', hidden ? 'eyeOff' : 'eye')}${button(`xray:${system.id}`, '透视', 'layers', '', state.xray.has(system.id) ? 'class="active"' : '')}
        ${button(`sub:${system.id}`, '独立取出', 'fit')}</div>` + (open ? members.map(item =>
        `<div class="tree-item sub ${state.selected === item.id ? 'selected' : ''} ${model.removed.has(item.id) ? 'removed' : ''}">${button(`select:${item.id}`, `${item.partNumber} · ${item.name}`, item.fastener ? 'disassemble' : 'assembly', `<span>${item.name}</span>`)}${button(`visible:${item.id}`, '显示 / 隐藏', state.hidden.has(item.id) ? 'eyeOff' : 'eye')}</div>`).join('') : '')
    }).join('') || '<div class="panel-section"><small>未找到匹配的零件</small></div>'
  }
  get('filter').addEventListener('input', renderTree)
  function render() {
    if (state.lab) return
    renderTree()
    const selected = model.registry.get(state.selected), top = properties.scrollTop
    const styles = { pbr_clean: '真实材质', pbr_edges: '带边线着色', glass_cutaway: '玻璃透视', xray: 'X-Ray', clay: '研究白模' }
    properties.innerHTML = `<div class="panel-section"><div class="row"><b>${modes[state.mode]}</b>${button('fit', '适合窗口', 'fit')}</div>
      <div class="parameter"><select id="render-style" aria-label="渲染样式">${Object.entries(styles).map(([id, name]) => `<option value="${id}" ${state.style === id ? 'selected' : ''}>${name}</option>`).join('')}</select></div>
      ${parameter('explode', state.standalone ? '部件爆炸' : '整车爆炸', 0, 1, .001, '%', state.explode)}
      ${modeControls(state)}${state.mode === 'motion' ? motionControls(state) : ''}</div>
      ${selected ? `<div class="panel-section">${partProperties(selected, model, state)}</div>` : ''}
      <div class="panel-section catalog"><div class="row"><b>独立取出</b>${state.standalone ? button('whole', '返回整车', 'back') : ''}${button('strip', '切换去壳底盘', 'layers', state.stripped ? '恢复车身' : '去壳底盘')}</div>
      <div class="sub-list">${systemCards(summary.subassemblies, images, state)}</div></div>
      <div class="panel-section"><b>装配信息</b><dl class="values"><dt>零件 / 料号</dt><dd>${summary.total} / ${summary.partNumbers}</dd>
      <dt>拆下</dt><dd>${model.history.length} 件</dd><dt>单位</dt><dd>mm · g · °</dd><dt>传动链</dt><dd>${state.brokenChains.length ? `${state.brokenChains.length} 件停转` : '已连接'}</dd></dl>
      <div class="actions">${button('reset', '视图复位', 'reset', '复位')}${button('export', '导出 BOM', 'layers', '导出 BOM')}</div></div>`
    properties.scrollTop = top
  }
  function toggle(id) { if (expanded.has(id)) expanded.delete(id); else expanded.add(id); renderTree() }
  return { render, toggle, expand(id) { expanded.add(id) } }
}
