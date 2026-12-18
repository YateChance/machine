import { sliderCrank, turn, rad } from './kin.js'
import { icon } from './icons.js'

function pathBetween(points) { return points.map((point, index) => `${index ? 'L' : 'M'}${point[0].toFixed(2)},${point[1].toFixed(2)}`).join(' ') }
function chart(thermal) {
  const coord = ([enthalpy, pressure]) => [27 + (enthalpy - 184) * .373, 118 - 90 * (Math.log(pressure) + 1) / 3.22]
  const vertices = thermal.points.map(coord), hot = '#eba172', cool = '#60c7e8'
  const grid = [0, 1, 2, 3, 4].map(index => `<path d="M27 ${23 + 24 * index}H253 M${27 + index * 56.5} 23V119"/>`).join('')
  const routes = vertices.slice(0, 4).map((point, index) => {
    const next = vertices[index + 1], center = [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2]
    const angle = Math.atan2(next[1] - point[1], next[0] - point[0]) / rad
    const arrow = thermal.massFlow ? `<path transform="translate(${center}) rotate(${angle})" d="m-3 -3 4 3-4 3"/>` : ''
    return `<g stroke="${index < 2 ? hot : cool}" stroke-width="1.9" fill="none"><path d="${pathBetween([point, next])}"/>${arrow}</g>`
  }).join('')
  return `<svg viewBox="0 0 265 145" role="img" aria-label="R600a 压焓循环示意">
    <g stroke="currentColor" opacity=".14" stroke-width=".8" stroke-dasharray="2 3">${grid}</g>
    <g class="labels"><text x="2" y="12">P / bar</text><text x="198" y="139">h / kJ·kg⁻¹</text><text x="4" y="28">9.0</text><text x="4" y="74">2.0</text><text x="4" y="121">0.4</text><text x="25" y="136">180</text><text x="126" y="136">480</text></g>
    <path d="M27 20V119H254" fill="none" stroke="currentColor" opacity=".38"/>
    <path d="M42 118C57 82 77 33 111 27S163 61 171 118" stroke="currentColor" stroke-width="1.2" stroke-dasharray="4 4" opacity=".36" fill="none"/>
    <g opacity="${thermal.capacityW ? 1 : .3}">${routes}${vertices.slice(0, 4).map(([across, level], index) => `<circle cx="${across}" cy="${level}" r="3.1" fill="var(--panel)" stroke="${index === 1 || index === 2 ? hot : cool}" stroke-width="1.7"/><text x="${across + (index < 2 ? 6 : -12)}" y="${level + (index === 0 || index === 3 ? -4 : -6)}" class="point">${index + 1}</text>`).join('')}</g>
    </svg>`
}

export function readout(kin, tab) {
  const { thermal, input, rpm } = kin
  const pressureRatio = (thermal.highBar / thermal.lowBar).toFixed(1)
  const row = (label, value, suffix = '', risk = false) => `<div class="metric${risk ? ' risk' : ''}"><span>${label}</span><strong>${value} <small>${suffix}</small></strong></div>`
  if (tab === 'doors') {
    const left = kin.left * rad, right = kin.right * rad
    return `<h4>门体运动学 <small>01 / 03</small></h4><div class="large">${kin.left.toFixed(1)}<em>°</em></div>
      ${row('翻转中梁', kin.mullion.toFixed(1), '°')}${row('右门开角', kin.right.toFixed(1), '°')}
      <div class="divider"></div><h4>俯视扫掠 <small>mm</small></h4>
      <svg class="plan" viewBox="0 0 250 197"><path d="M38 17H212V128H38Z" stroke="currentColor" fill="none" opacity=".4"/><path d="M38 128v-7h174v7" fill="none" stroke="currentColor"/>
      ${[-1, 1].map((side, index) => { const start = 125 + side * 87, angle = index ? right : left; return `<path d="M125 128A87 87 0 0 ${index ? 0 : 1} ${start + side * 19} 213" stroke="currentColor" opacity=".35" fill="none" stroke-dasharray="3 4"/><path data-part="${index ? 'R' : 'L'}.face" d="M${start} 128l${-side * 84 * Math.cos(angle)} ${58 * Math.sin(angle)}" stroke="var(--accent)" stroke-width="6" stroke-linecap="round"/>` }).join('')}
      <path data-part="drawer.face" d="M64 59h122v58H64z" transform="translate(0 ${kin.drawer * .14})" fill="var(--accent)" fill-opacity=".06" stroke="var(--accent)" opacity=".6"/>
      <text x="125" y="43" text-anchor="middle" class="labels">912 mm</text></svg>${row('中轨行程', kin.middle.toFixed(1), 'mm')}${row('动轨行程', kin.drawer.toFixed(1), 'mm')}${row(kin.tippingMargin <= 0 ? '倾覆风险' : '倾覆裕度 · 估算', kin.tippingMargin.toFixed(1), 'mm', kin.tippingMargin <= 0)}`
  }
  if (tab === 'explode') return ''
  if (tab === 'compressor') {
    const points = Array.from({ length: 91 }, (_, index) => [9 + 229 * index / 90, 93 - sliderCrank(index * turn / 90).travel * 3.7])
    const phase = (kin.crankAngle % turn + turn) % turn / turn
    return `<h4>活塞位移 <small>行程 20 mm</small></h4><div class="large">${kin.piston.travel.toFixed(2)} <em>mm</em></div>
      ${row('曲轴相位', (phase * 360).toFixed(1), '°')}${row('连杆倾角', (kin.piston.rodAngle / rad).toFixed(2), '°')}
      <svg viewBox="0 0 250 120" class="plan"><path d="M9 20V94H240M9 57H239M123 20V94" fill="none" stroke="currentColor" opacity=".3"/><path d="${pathBetween(points)}" fill="none" stroke="var(--accent)" stroke-width="2"/><circle cx="${9 + 229 * phase}" cy="${93 - kin.piston.travel * 3.7}" r="4.5" fill="var(--accent)"/><g class="labels"><text x="9" y="110">0°</text><text x="113" y="110">180°</text><text x="214" y="110">360°</text></g></svg>
      ${row('连杆中心距', '46.00', 'mm')}${row('闭合残差', kin.piston.residual.toFixed(7), 'mm')}${row('观察慢放', '1 : 45')}`
  }
  return `<div class="eyebrow"><i class="status ${kin.active ? '' : 'warn'}"></i>${thermal.state} <span>/</span> R600a</div>
    <div class="large">${rpm.toLocaleString('en-US')} <em>RPM</em></div>
    <div class="pair"><span>能效比 COP</span><b>${thermal.cop.toFixed(2)}</b></div>
    <div class="temperature"><div>${icon('snow', 15)}<span>冷藏</span><strong>4.0°</strong></div><div>${icon('snow', 15)}<span>冷冻</span><strong>−18.0°</strong></div></div>
    <div class="divider"></div><h4>压焓循环 <small>P–h</small></h4>
    <div class="plot">${chart(thermal)}</div>
    <div class="legend"><span><i></i>冷凝 ${thermal.highBar.toFixed(2)} bar</span><span><i></i>蒸发 ${thermal.lowBar.toFixed(2)} bar</span></div>
    <div class="divider"></div>
    ${row('制冷量', thermal.capacityW.toFixed(1), 'W')}${row('压缩机功率', thermal.powerW.toFixed(1), 'W')}
    ${tab === 'thermal' ? row('压比', pressureRatio) + row('冷凝温度', thermal.condensingC.toFixed(1), '°C') + row('蒸发温度', thermal.evaporatingC.toFixed(1), '°C') : ''}
    <div class="air-state">${[['冷藏', thermal.fresh], ['冷冻', thermal.frozen], ['冷凝', kin.active]].map(([label, running]) => `<span class="${running ? 'on' : ''}">${icon('fan', 14)}${label}</span>`).join('')}</div>
    <p class="note${input.ambientTempC >= 40 ? ' risk' : ''}">${kin.active ? '设定温度 · 热工估算' : '循环停止 · 压焓为参考值'} / ${input.ambientTempC.toFixed(0)} °C ${input.ambientTempC >= 40 ? '高温环境' : '环境'}</p>`
}
