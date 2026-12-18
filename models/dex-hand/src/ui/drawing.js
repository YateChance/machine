import { Vector3 } from 'three'
import { cameras } from './panels.js'

function coordinateTriad(camera) {
  const inverse = camera.quaternion.clone().invert()
  const arms = [['X', '#d85044', 1, 0, 0], ['Y', '#299664', 0, 1, 0], ['Z', '#3579c6', 0, 0, 1]]
  return `<svg width="106" height="103" viewBox="-53 -51 106 103">${arms.map(([name, color, ...coords]) => {
    const vector = new Vector3(...coords).applyQuaternion(inverse)
    const horizontal = vector.x * 35, vertical = -vector.y * 35
    return `<path d="M0 0L${horizontal} ${vertical}" stroke="${color}" stroke-width="2.4"/><circle cx="${horizontal}" cy="${vertical}" r="3.4" fill="${color}"/><text x="${horizontal * 1.33}" y="${vertical * 1.33 + 4}" fill="${color}" font-size="12" text-anchor="middle" font-weight="700">${name}</text>`
  }).join('')}<circle r="4.3" fill="#6d8092" stroke="#fff" stroke-width="1.8"/></svg>`
}

function leaders(stage) {
  const { state, camera, width, height, nodes } = stage
  if (!state.labels || state.mode !== 'assembly' || state.isolate || state.preset !== 'iso' || state.selected || width < 630) return ''
  const points = [
    ['idx_dp_body', [0, 10, -5.8], '01', '指尖触觉单元', 'FG-DP-17', -1, -15],
    ['th_sector', [2, 0, -10], '02', '对掌齿轮组', 'TH-Z36', -1, 10],
    ['rng_pip_bearing_L', [0, 1.3, -2], '03', '微型法兰轴承', 'FG-MF83', 1, -25],
    ['palm_dorsal_cover', [-26, 51, -2.3], '04', '掌背检修护盖', 'PM-04', 1, 20]
  ]
  return points.map(([id, local, number, title, code, side, shift]) => {
    const node = nodes.get(id)
    if (!node.group.visible) return ''
    const point = new Vector3(...local).applyMatrix4(node.group.matrixWorld).project(camera)
    const horizontal = (point.x + 1) * width / 2, vertical = (1 - point.y) * height / 2
    const endX = width / 2 + side * Math.min(width * 0.38, height * 0.485)
    const endY = vertical + shift
    if (endY < 75 || endY > height - 105 || (endX - horizontal) * side < 100) return ''
    const start = side < 0 ? endX : endX - 108
    const elbow = horizontal + 30 * side
    return `<g class="leader" data-act="inspect:${id}"><path d="M${horizontal} ${vertical} L${elbow} ${endY} H${endX + (side < 0 ? 0 : 8)}"/><circle cx="${horizontal}" cy="${vertical}" r="4.3"/><circle class="dot-core" cx="${horizontal}" cy="${vertical}" r="1.9"/><text x="${start}" y="${endY - 9}"><tspan>${number}</tspan>　${title}</text><text class="code" x="${start}" y="${endY + 16}">${code}</text></g>`
  }).join('')
}

function orthoDrawing(name, camera, width, height, box) {
  const span = camera.top * 2, scale = height / span, space = 10 * scale
  const project = (horizontal, vertical, depth) => {
    const point = new Vector3(horizontal, vertical, depth).project(camera)
    return [(point.x + 1) * width / 2, (1 - point.y) * height / 2]
  }
  const [originX, originY] = project(0, 0, 0)
  let graphic = `<defs><pattern id="${name}-minor" width="${space}" height="${space}" x="${originX}" y="${originY}" patternUnits="userSpaceOnUse"><path d="M0 ${space}V0H${space}" fill="none" stroke="#92a9bb" stroke-width=".65"/></pattern>
    <pattern id="${name}-major" width="${space * 5}" height="${space * 5}" x="${originX}" y="${originY}" patternUnits="userSpaceOnUse"><path d="M0 ${space * 5}V0H${space * 5}" fill="none" stroke="#6f8ba4" stroke-width="1.15"/></pattern></defs>
    <rect width="100%" height="100%" fill="url(#${name}-minor)" opacity=".4"/><rect width="100%" height="100%" fill="url(#${name}-major)" opacity=".48"/>`
  const top = name === 'top'
  const [left, lower] = project(-42, box.min.y, 26)
  const [right, upper] = project(42, box.max.y, -26)
  const baseline = Math.min(height - 32, lower + (top ? 38 : 15))
  if (name !== 'right') {
    const startY = top ? lower : project(0, 31, 0)[1]
    graphic += `<g class="dimension"><path d="M${left} ${startY} V${baseline + 6} M${right} ${startY}V${baseline + 6} M${left} ${baseline}H${right} m-6 -3 6 3-6 3 M${left + 6} ${baseline - 3}l-6 3 6 3"/><text x="${(left + right) / 2}" y="${baseline - 5}">84.00 mm</text></g>`
  }
  if (!top) {
    const dimensionX = Math.max(40, left - 47)
    graphic += `<g class="dimension"><path d="M${dimensionX + 23} ${upper}h-31m31 ${lower - upper}h-31 M${dimensionX} ${upper}V${lower}m-3 -6 3 6 3-6 M${dimensionX - 3} ${upper + 6}l3-6 3 6"/><text transform="translate(${dimensionX - 7} ${(upper + lower) / 2}) rotate(-90)">${(box.max.y - box.min.y).toFixed(2)} mm</text></g>`
  }
  graphic += `<g class="dimension"><path d="M20 ${height - 24}v6h${space * 2}v-6"/><text x="${20 + space}" y="${height - 28}">20 mm</text></g>`
  return graphic
}

export function drawOverlays(stage, views) {
  const { state, camera, width, height, bounds } = stage
  const quad = state.layout === 'quad'
  const drawing = document.getElementById('drawing')
  document.getElementById('triad').innerHTML = coordinateTriad(camera)
  const scale = height / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(stage.controls.target))
  const length = [1, 2, 5, 10, 20, 50, 100, 200].find(size => size * scale > 55) || 500
  const ruler = document.getElementById('scale')
  ruler.innerHTML = `<i style="width:${length * scale}px"></i>${length} mm`
  document.getElementById('orientation').textContent = cameras[state.preset] || '自由视图'
  if (!quad) {
    drawing.innerHTML = `<svg width="100%" height="100%">${leaders(stage)}</svg>`
    return
  }
  const names = { top: 'TOP · 俯视', iso: 'ISO · 等轴测', front: 'FRONT · 正视', right: 'RIGHT · 右视' }
  drawing.innerHTML = Object.entries(views).map(([name, view]) => `<div class="quadrant"><b>${names[name]}　${name === 'iso' ? '透视' : '正交'}</b><svg width="100%" height="100%">${name === 'iso' ? '' : orthoDrawing(name, view, width / 2, height / 2, bounds)}</svg></div>`).join('')
}
