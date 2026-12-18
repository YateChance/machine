import sharp from 'sharp'

export function compose(shot) {
  const app = window.__CAD_APP__, { studio, model, scene, camera } = app
  const { azimuth = 45, elevation = 24, explode = 0, system = null, excludeSubassemblies = [], excludeInstances = [] } = shot
  if (app.setStandaloneExplode(system, explode) === false) throw Error(`Unknown subassembly ${system}`)
  if (!system) app.setExplode(explode)
  if (shot.input) app.preview({}, shot.input)
  scene.updateMatrixWorld(true)
  const guides = scene.getObjectByName('Smart explode lines')
  const angle = azimuth * Math.PI / 180, pitch = elevation * Math.PI / 180
  const right = [Math.cos(angle), 0, -Math.sin(angle)]
  const up = [-Math.sin(angle) * Math.sin(pitch), Math.cos(pitch), -Math.cos(angle) * Math.sin(pitch)]
  const normal = [Math.sin(angle) * Math.cos(pitch), Math.sin(pitch), Math.cos(angle) * Math.cos(pitch)]
  const slope = Math.tan(camera.fov * Math.PI / 360) * .90, across = slope * camera.aspect
  const point = camera.position.clone(), dot = axis => point.x * axis[0] + point.y * axis[1] + point.z * axis[2]
  let left = Infinity, edge = -Infinity, low = Infinity, high = -Infinity, near = -Infinity, far = Infinity
  let triangles = 0, floor = Infinity, surfaceTarget
  const ids = []
  for (const [index, item] of model.parts.entries()) {
    const id = item.instanceId ?? item.id
    const include = item.object.visible && !excludeSubassemblies.includes(item.subassemblyId) && !excludeInstances.includes(id) &&
      (!shot.systems || shot.systems.includes(item.subassemblyId)) && (!shot.instances || shot.instances.includes(id))
    item.object.visible = include
    const guide = guides?.children[index]
    if (guide) guide.visible &&= include
    if (!include) continue
    ids.push(id)
    item.object.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.userData.isHelper) return
      const vertices = mesh.geometry.attributes.position, transform = mesh.matrixWorld.clone()
      const instances = mesh.isInstancedMesh ? mesh.count : 1
      triangles += instances * (mesh.geometry.index?.count ?? vertices.count) / 3
      for (let instance = 0; instance < instances; instance++) {
        if (mesh.isInstancedMesh) { mesh.getMatrixAt(instance, transform); transform.premultiply(mesh.matrixWorld) }
        for (let vertex = 0; vertex < vertices.count; vertex++) {
          point.fromBufferAttribute(vertices, vertex).applyMatrix4(transform)
          const horizontal = dot(right), vertical = dot(up), depth = dot(normal)
          left = Math.min(left, horizontal - across * depth)
          edge = Math.max(edge, horizontal + across * depth)
          low = Math.min(low, vertical - slope * depth)
          high = Math.max(high, vertical + slope * depth)
          if (depth > near && shot.distanceMm != null) surfaceTarget = point.toArray()
          near = Math.max(near, depth); far = Math.min(far, depth); floor = Math.min(floor, point.y)
        }
      }
    })
  }
  if (!triangles || !Number.isFinite(slope)) throw Error('Cannot frame empty selection or non-perspective camera')
  const middle = (near + far) / 2
  const center = right.map((value, axis) => value * (left + edge) / 2 + up[axis] * (low + high) / 2 + normal[axis] * middle)
  const distance = Math.max((edge - left) / (2 * across), (high - low) / (2 * slope)) - middle
  const closeup = shot.distanceMm != null
  const cameraDistance = closeup ? shot.distanceMm / shot.unitToMm : distance
  const height = (!closeup && shot.span != null) ? shot.span : 2 * cameraDistance * Math.tan(camera.fov * Math.PI / 360)
  Object.assign(studio.view, { azimuth, elevation, height, width: height * camera.aspect, zoom: 1 })
  studio.view.target.set(...(shot.center ?? surfaceTarget ?? center))
  studio.floor?.(floor, shot.ground ? 1 : 0, 1)
  if (studio.ground) studio.ground.visible = Boolean(shot.ground)
  if (studio.shadow) studio.shadow.visible = !explode
  studio.draw()
  const distanceMm = closeup ? camera.position.distanceTo(studio.view.target) * shot.unitToMm : undefined
  if (closeup && !(Math.abs(distanceMm - shot.distanceMm) < 0.1 && camera.near < cameraDistance && camera.far > cameraDistance)) {
    throw Error(`Closeup target outside frustum or incorrect distance: ${distanceMm} mm`)
  }
  return { ids, visible: ids.length, triangles, center: studio.view.target.toArray(), height, distanceMm }
}

export async function composePanels(page, shot, width, height, measurements = []) {
  const layers = []
  for (const panel of shot.panels ?? [shot]) {
    const [left, top, panelWidth, panelHeight] = panel.rect ?? [0, 0, width, height]
    if (left < 0 || top < 0 || left + panelWidth > width || top + panelHeight > height) throw Error('Panel outside image')
    await page.setViewportSize({ width: panelWidth, height: panelHeight })
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    const measured = await page.evaluate(compose, { ...shot, ...panel, panels: undefined })
    if (measured.distanceMm != null) measurements.push({ center: measured.center, distanceMm: measured.distanceMm })
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    const ids = await page.evaluate(() => window.__CAD_APP__.model.parts.filter(item => item.object.visible).map(item => item.instanceId ?? item.id))
    if (JSON.stringify(ids) !== JSON.stringify(measured.ids)) throw Error('UI redraw changed shot visibility')
    layers.push({ input: await page.screenshot({ animations: 'disabled' }), left, top })
  }
  await page.setViewportSize({ width, height })
  return sharp({ create: { width, height, channels: 3, background: '#111419' } }).composite(layers).removeAlpha().png().toBuffer()
}
