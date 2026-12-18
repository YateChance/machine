import { Box3, CanvasTexture, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three'
import { SUBASSEMBLIES } from '../spec/hand-bom.js'
import { HALF } from '../cad/features.js'

const axis = new Vector3(0, 1, 0)
export function localBounds(group) {
  const box = new Box3()
  for (const mesh of group.children) {
    if (!mesh.isMesh) continue
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    box.union(mesh.geometry.boundingBox)
  }
  return box
}

function packItems(items, width) {
  const rows = []
  let height = 0
  for (const item of items.sort((first, second) => second.height - first.height)) {
    let row = rows.find(entry => entry.width + item.width + 4 <= width)
    if (!row) {
      row = { items: [], width: 0, height: item.height, top: height }
      rows.push(row)
      height += row.height + 5
    }
    item.left = row.width
    row.items.push(item)
    row.width += item.width + 4
  }
  for (const row of rows) for (const item of row.items) {
    item.left += (width - row.width + 4) / 2 + item.width / 2
    item.top = row.top + row.height / 2
  }
  return height
}

export function makeTray(nodes, flat) {
  const sections = []
  const slots = new Map()
  const group = new Group()
  const count = nodes.length
  if (!count) return { slots, group }
  const full = count > 38
  const width = full ? 145 : 109
  const panelCount = full ? Math.min(4, Math.ceil(count / 46) + 1) : 1
  const levels = Array(panelCount).fill(0)
  const panels = SUBASSEMBLIES.map(sub => {
    const items = nodes.filter(node => node.part.subassemblyId === sub.id).map(node => {
      const { part, bounds } = node
      const angle = ['bone', 'link', 'tip', 'bearing', 'clip', 'screw'].includes(part.kind) ? HALF : ['pad', 'sensor', 'grip', 'plate'].includes(part.kind) ? Math.PI : 0
      const quaternion = new Quaternion().setFromAxisAngle(axis, angle)
      if (['pinion', 'sector', 'flange', 'race', 'seal', 'cmcBearing', 'collar', 'connector'].includes(part.kind)) quaternion.setFromAxisAngle(new Vector3(1, 0, 0), HALF)
      const box = bounds.clone().applyMatrix4(new Matrix4().makeRotationFromQuaternion(quaternion))
      const size = box.getSize(new Vector3())
      return { part, quaternion, box, width: Math.max(6, size.x), height: Math.max(6, size.y) }
    })
    const height = packItems(items, width - 10) + 16
    return { items, height, sub }
  }).filter(panel => panel.items.length).sort((first, second) => second.height - first.height)
  for (const panel of panels) {
    const column = levels.indexOf(Math.min(...levels))
    sections.push({ ...panel, column, top: levels[column] })
    levels[column] += panel.height + 4
  }
  const totalHeight = Math.max(128, ...levels)
  const totalWidth = panelCount * (width + 4) - 4
  const start = flat ? totalWidth / 2 : -68
  const top = 93 + totalHeight / 2
  for (const section of sections) {
    const { column, height, sub, items } = section
    const surface = document.createElement('canvas')
    const scale = full ? 5 : 8
    surface.width = width * scale
    surface.height = height * scale
    const context = surface.getContext('2d')
    context.scale(scale, scale)
    context.fillStyle = '#263649'
    context.fillRect(0, 0, width, height)
    context.strokeStyle = '#3c5268'
    context.lineWidth = 0.12
    for (let horizontal = 0; horizontal < width; horizontal += 5) for (let vertical = 10; vertical < height; vertical += 5) context.strokeRect(horizontal, vertical, 5, 5)
    context.fillStyle = '#172738'
    context.fillRect(0, 0, width, 10)
    context.font = 'bold 4.1px monospace'
    context.fillStyle = '#77d6ff'
    context.fillText(`${sub.code}   /   ${sub.id.toUpperCase().replaceAll('_', ' ')}`, 4, 6.9)
    context.fillStyle = '#d7e3ee'
    context.textAlign = 'right'
    context.fillText(`${items.length} PCS`, width - 4, 6.9)
    const right = start - column * (width + 4), upper = top - section.top
    for (const item of items) {
      const center = item.box.getCenter(new Vector3())
      const horizontal = item.left + 5, vertical = item.top + 14
      const position = new Vector3(right - horizontal - center.x, upper - vertical - center.y, 2 - item.box.max.z)
      slots.set(item.part.instanceId, { position, quaternion: item.quaternion })
      context.strokeStyle = '#758da6'
      context.lineWidth = 0.27
      context.strokeRect(horizontal - item.width / 2 - 1, vertical - item.height / 2 - 1, item.width + 2, item.height + 2)
    }
    const texture = new CanvasTexture(surface)
    texture.colorSpace = SRGBColorSpace
    const panel = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture }))
    panel.rotation.y = Math.PI
    panel.position.set(right - width / 2, upper - height / 2, 2)
    group.add(panel)
  }
  return { slots, group }
}
