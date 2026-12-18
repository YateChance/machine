import { BOM, BY_ID, MASS, SUBASSEMBLIES } from '../spec/hand-bom.js'
import { FINGERS } from '../spec/dimensions.js'
import { icon } from './icons.js'

export const modes = { assembly: ['装配检视', 'assembly'], exploded: ['爆炸视图', 'explode'], disassemble: ['拆装引导', 'tools'], motion: ['运动仿真', 'motion'], section: ['剖面视图', 'section'] }
export const cameras = { iso: '等轴测', front: '正视', dorsal: '背视', left: '左视', right: '右视', top: '俯视', knuckle_macro: '关节微距' }
export const styles = { pbr_edges: '带边线着色', pbr_clean: '纯净 PBR', xray: 'X-Ray 透视', clay: '工程灰模' }
export const presets = { open_rest: '自然展开', power_grasp: '强力包络', precision_pinch: '精密对捏', tripod_grip: '三指抓握', finger_wave: '五指轮动', thumb_opposition: '拇指对掌' }
export const button = (action, symbol, title, text = '', extra = '') => `<button data-act="${action}" title="${title}" aria-label="${title}" class="${extra}">${symbol ? icon(symbol) : ''}${text}</button>`
export const options = (entries, value) => Object.entries(entries).map(([key, label]) => `<option value="${key}" ${key === value ? 'selected' : ''}>${label}</option>`).join('')
const block = (name, body, right = '') => `<section class="block"><h3>${name}${right}</h3>${body}</section>`
const toggle = (key, label, active) => `<label class="toggle"><span>${label}</span><input data-field="${key}" type="checkbox" ${active ? 'checked' : ''}><i></i></label>`
const select = (key, entries, value) => `<select aria-label="${key}" data-field="${key}">${options(entries, value)}</select>`
const param = (title, value) => `<div class="pair"><span>${title}</span><b>${value}</b></div>`
const range = (key, value, min = 0, max = 100) => `<input aria-label="${key}" data-field="${key}" type="range" min="${min}" max="${max}" value="${value}" style="--level:${100 * (value - min) / (max - min)}%">`

export function treeRows(state, engine, expanded, term) {
  const lower = term.toLowerCase()
  const tools = (key, hidden) => `<span class="row-tools">${button(`isolate:${key}`, 'focus', '独显')}${button(`ghost:${key}`, 'ghost', '半透明透视')}${button(`eye:${key}`, hidden ? 'hidden' : 'eye', hidden ? '显示' : '隐藏')}</span>`
  return SUBASSEMBLIES.map(sub => {
    const parts = BOM.filter(part => part.subassemblyId === sub.id)
    const shown = parts.filter(part => [sub.name, part.nameZh, part.nameEn, part.partNumber, part.instanceId].join(' ').toLowerCase().includes(lower))
    if (!shown.length) return ''
    const open = lower || expanded.has(sub.id)
    const hidden = parts.every(part => state.hidden.has(part.instanceId))
    const removed = parts.filter(part => !engine.installed(part.instanceId)).length
    const header = `<div class="branch ${hidden ? 'hidden' : ''}" data-act="fold:${sub.id}">${icon(open ? 'down' : 'arrow', 14)}${icon('assembly', 18)}<strong>${sub.name}</strong><small>${removed ? `${parts.length - removed}/` : ''}${parts.length}</small>${tools(sub.id, hidden)}</div>`
    if (!open) return header
    const fasteners = shown.filter(part => ['fastener', 'pin', 'bearing'].includes(part.category))
    const bundle = `${sub.id}_hardware`
    const compress = !lower && fasteners.length >= 6
    const visible = compress ? shown.filter(part => !fasteners.includes(part)) : shown
    const hardware = compress ? `<div class="branch" data-act="fold:${bundle}">${icon(expanded.has(bundle) ? 'down' : 'arrow', 14)}${icon('bolt', 16)}<strong>标准件与紧固件</strong><small>${fasteners.length}</small></div>` : ''
    const leaves = entries => entries.sort((first, second) => {
      const rank = part => ({ chassis: 0, cover: 1, plate: 2, grip: 3, pcb: 4, bone: 1, tip: 2, pad: 3, link: 4 })[part.kind] ?? 10
      return rank(first) - rank(second)
    }).map(part => {
      const key = part.instanceId, hide = state.hidden.has(key), installed = engine.installed(key)
      const symbol = ({ housing: 'plate', frame: 'frame', fastener: 'bolt', pin: 'bolt', drive: 'drive', gear: 'gear', bearing: 'ring', electronics: 'pcb', sensor: 'layers', transmission: 'link' })[part.category] || 'cube'
      return `<div data-act="select:${key}" class="leaf ${state.selected === key ? 'selected' : ''} ${hide ? 'hidden' : ''} ${engine.blocked.includes(key) ? 'blocked' : ''}" title="${part.nameZh} · ${part.partNumber} · ${part.mateType}">${icon(symbol, 15)}<span>${part.nameZh}</span><small>${installed ? ({ Fastened: 'FIX', Revolute: 'REV', FourBarPin: 'PIN', Prismatic: 'SLD', Screw: 'SCR', PulleyWrap: 'WRP' })[part.mateType] || 'CON' : '托盘'}</small><i class="dot ${installed ? 'in' : 'out'}"></i>${tools(key, hide)}</div>`
    }).join('')
    return header + `<div class="leaves">${leaves(visible)}${hardware}${compress && expanded.has(bundle) ? leaves(fasteners) : ''}</div>`
  }).join('') || '<p class="muted">没有匹配的零件</p>'
}

function assemblyPanel(state, engine) {
  const installed = BOM.length - engine.removed.size
  return block('装配概览', `<div class="overview"><div class="model-icon">${icon('assembly', 31)}</div><div><strong>DEX-HAND MK-IV</strong><small>DH-04-000  /  REV. 04</small></div></div>
    <div class="numbers"><div><b>${BOM.length}</b><span>零件总数</span></div><div><b>8</b><span>子总成</span></div><div><b>6</b><span>主动轴</span></div></div>
    <div class="progress"><div style="width:${installed / BOM.length * 100}%"></div></div>
    <div class="row muted"><span><i class="dot in"></i> 在位 ${installed}</span><span><i class="dot out"></i> 托盘 ${engine.removed.size}</span></div>`) +
    block('工程参数', `<div class="pairs">${param('装配质量', `${MASS.toFixed(2)} <em>g</em>`)}${param('掌骨宽度', '84.00 <em>mm</em>')}${param('丝杠导程', '2.00 <em>mm/rev</em>')}${param('闭环连杆', '15 <em>组</em>')}${param('传动方式', '滚柱丝杠 + 四连杆')}</div>`) +
    block('显示设置', `${toggle('grid', '工程网格', state.grid)}${toggle('shadows', '接触阴影', state.shadows)}${toggle('labels', '总成标注', state.labels)}`)
}

function explodedPanel(state) {
  const factor = Math.round(state.explode * 100)
  const stages = ['护盖与紧固件', '指骨与触觉传感器', '销轴、卡簧与轴承', '连杆与肌腱滑轮', '执行器与腕部法兰']
  return block('爆炸设置', `<label>爆炸范围</label>${select('scope', { ALL: '整手全局爆炸', ...Object.fromEntries(SUBASSEMBLIES.map(sub => [`SUB:${sub.id}`, sub.name])) }, state.scope)}
    <label>装配基准</label>${select('freeze', { zero: '回零位后爆炸', hold: '保持当前定格姿态' }, state.freeze)}
    <div class="row range-title">爆炸进度 <output id="amount">${factor}%</output></div>${range('explode', factor)}
    <div class="row ticks"><span>0%</span><span>50%</span><span>100%</span></div>
    ${toggle('lines', '智能爆炸轨迹线', state.lines)}${button('flat', 'grid', 'BOM 零件阵列平铺台', state.flat ? '返回轴向爆炸' : 'BOM 零件平铺台', `wide ${state.flat ? 'primary' : ''}`)}`) +
    block('拆卸阶段', `<div class="stages">${stages.map((label, index) => `<button data-act="phase:${index}"><i>0${index + 1}</i>${label}<small>${[22,45,66,84,100][index]}%</small></button>`).join('')}</div>`)
}

function disassemblyPanel(engine) {
  const installed = BOM.length - engine.removed.size
  const candidate = engine.nextInstall
  return block('拆装控制', `<div class="segment">${button('remove-mode', 'tools', '逐件拆卸', '逐件拆卸', engine.guide ? '' : 'chosen')}${button('guide', 'link', '拼装引导', '拼装引导', engine.guide ? 'chosen' : '')}</div>
    <div class="row range-title">装配进度 <output>${installed} / ${BOM.length}</output></div><div class="progress"><div style="width:${100 * installed / BOM.length}%"></div></div>
    <div class="steps">${button('step-remove', 'minus', '单步拆下一件', '单步拆卸')}${button('step-install', 'plus', '单步引导拼装', '单步拼装')}${button('all-remove', 'explode', '全部拆至托盘', '全部拆卸')}${button('all-install', 'reset', '一键完整复原拼装', '完整复原')}</div>`) +
    (engine.blocked.length ? block('锁止中', `<div class="warning">${icon('lock')} 需先拆下以下零件</div>${engine.blocked.map(id => `<div class="pair">${BY_ID.get(id).nameZh}</div>`).join('')}${button('unlock', 'tools', '一键按序拆解前置件并拆下此件', '按序解锁并拆下此件', 'primary wide')}`) :
      block(`检修零件托盘 · ${engine.removed.size}`, `${engine.guide && candidate ? `<div class="notice">下一件 · ${BY_ID.get(candidate).nameZh}</div>` : ''}<div class="tray-list">${[...engine.removed].reverse().map(id => `<button data-act="install:${id}" ${engine.ready(id) ? '' : 'disabled'}>${icon('cube', 14)}${BY_ID.get(id).nameZh}<small>${engine.ready(id) ? '可拼装' : '等待'}</small></button>`).join('') || '<p class="muted">托盘为空 · 点击模型或树节点拆卸</p>'}</div>`))
}

function motionPanel(state, hand) {
  const labels = ['拇指对掌', '拇指屈曲', '食指', '中指', '无名指', '小指']
  return (hand.brokenChains.length ? `<div class="warning broken">${icon('link')} 传动链断开 · ${hand.brokenChains.map(key => FINGERS.find(finger => finger.id === key)?.name || '拇指 CMC').join(' / ')}</div>` : '') +
    block('运动预设', `<div class="preset-row">${select('motion', { ...presets, custom: '手动调节' }, state.motion)}${button('play', state.playing ? 'pause' : 'motion', state.playing ? '暂停运动' : '循环运动')}</div>
      <label>标定抓握物</label>${select('target', { none: '无标定物', cylinder: '放入标定抓握圆柱', sphere: '放入精密钢球' }, state.target || 'none')}`) +
    block('执行器行程', labels.map((name, index) => `<div class="actuator"><div class="row"><span><em>ACT-${index + 1}</em> ${name}</span><output id="act-${index}"></output></div>${range(`act-${index}`, state.values[index] * 100)}</div>`).join(''), button('zero', 'reset', '全部回零')) +
    block('指垫接触力', `<div class="pressures">${FINGERS.map(finger => `<div><span>${finger.name}</span><b id="force-${finger.key}">0.0</b></div>`).join('')}</div>`, '<em>估算 · N</em>')
}

export const sectionRange = axis => ({ x: [-50, 115], y: [-2, 190], z: [-28, 28] })[axis]
function sectionPanel(state) {
  const { axis, offset_mm, excludeFasteners } = state.section
  return block('剖面控制', `<label>基准轴</label><div class="segment">${['x', 'y', 'z'].map(name => button(`axis:${name}`, '', `${name.toUpperCase()} 轴`, name.toUpperCase(), name === axis ? 'chosen' : '')).join('')}</div>
    <div class="row range-title">剖切偏移<output id="secval">${offset_mm} mm</output></div>${range('offset', offset_mm, ...sectionRange(axis))}
    <div class="row ticks">${sectionRange(axis).map(value => `<span>${value} mm</span>`).join('')}</div>
    ${toggle('exclude', '紧固件与传动件免剖切', excludeFasteners)}<p class="muted">螺钉、销轴、轴承、丝杠及耦合连杆</p>`) +
    block('工程断面', '<div class="row"><span class="hatch"></span><span>45° 斜纹 · 结构件内壁</span></div>')
}

function specCard(part, engine) {
  const installed = engine.installed(part.instanceId)
  return block('零件属性', `<div class="overview"><div class="model-icon">${icon('cube', 28)}</div><div><strong>${part.nameZh}</strong><small>${part.nameEn}</small></div></div>
    <div class="pairs">${param('零件料号', part.partNumber)}${param('装配状态', installed ? '在位' : '检修托盘')}${param('材质', part.material)}${param('尺寸 · mm', part.dimensions_mm.join(' × '))}${param('质量', `${part.mass_g} g`)}${param('配合', part.mateType)}${param('爆炸阶段', `0${part.stage}`)}</div>
    <div class="part-tools">${button(`eye:${part.instanceId}`, 'eye', '切换显隐', '显隐')}${button(`isolate:${part.instanceId}`, 'focus', '独显', '独显')}${button(`ghost:${part.instanceId}`, 'ghost', '透视', '透视')}</div>
    ${part.blockedBy.length ? `<label>前置锁紧件 · ${part.blockedBy.length}</label><div class="dependencies">${part.blockedBy.map(id => `<button data-act="inspect:${id}"><i class="dot ${engine.installed(id) ? 'in' : 'out'}"></i>${BY_ID.get(id).nameZh}</button>`).join('')}</div>` : ''}`, button('deselect', 'close', '取消选择'))
}

export function propertyPanel(state, engine, hand) {
  const card = state.selected ? specCard(BY_ID.get(state.selected), engine) : ''
  const body = { assembly: () => assemblyPanel(state, engine), exploded: () => explodedPanel(state), disassemble: () => disassemblyPanel(engine), motion: () => motionPanel(state, hand), section: () => sectionPanel(state) }[state.mode]()
  return state.mode === 'assembly' && card ? card + body : body + card
}
