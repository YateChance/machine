export function compose(shot) {
  const app = window.__CAD_APP__, { studio, model, scene, camera } = app
  if (shot.chassis && app.setChassisStrip) app.setChassisStrip(true)
  if (shot.system) app.setStandaloneExplode(shot.system, shot.explode || 0)
  else app.setExplode(shot.explode || 0)
  const guides = scene.getObjectByName('Smart explode lines')
  const angle = shot.azimuth * Math.PI / 180, pitch = shot.elevation * Math.PI / 180
  const right = [Math.cos(angle), 0, -Math.sin(angle)]
  const up = [-Math.sin(angle) * Math.sin(pitch), Math.cos(pitch), -Math.cos(angle) * Math.sin(pitch)]
  const normal = [Math.sin(angle) * Math.cos(pitch), Math.sin(pitch), Math.cos(angle) * Math.cos(pitch)]
  const slope = Math.tan(camera.fov * Math.PI / 360) * .905
  const across = slope * camera.aspect, point = camera.position.clone()
  let left = Infinity, edge = -Infinity, low = Infinity, high = -Infinity, near = -Infinity, far = Infinity
  let visible = 0, triangles = 0, floor = Infinity
  for (const [index, item] of model.parts.entries()) {
    const include = item.object.visible && (!shot.chassis || item.system !== 5) && (!shot.corner || item.corner === shot.corner) && (!shot.systems || shot.systems.includes(item.subassemblyId))
    item.object.visible = include
    const guide = guides.children[index]
    guide.visible &&= include
    guide.material.opacity = shot.system ? .15 : .075
    if (!include) continue
    visible++
    for (const mesh of item.frame.children) {
      const vertices = mesh.geometry.attributes.position
      triangles += vertices.count / 3
      for (let vertex = 0; vertex < vertices.count; vertex++) {
        point.fromBufferAttribute(vertices, vertex).applyMatrix4(mesh.matrixWorld)
        const dot = axis => point.x * axis[0] + point.y * axis[1] + point.z * axis[2]
        const horizontal = dot(right), vertical = dot(up), depth = dot(normal)
        left = Math.min(left, horizontal - across * depth)
        edge = Math.max(edge, horizontal + across * depth)
        low = Math.min(low, vertical - slope * depth)
        high = Math.max(high, vertical + slope * depth)
        near = Math.max(near, depth); far = Math.min(far, depth)
        floor = Math.min(floor, point.y)
      }
    }
  }
  const middle = (near + far) / 2
  const center = right.map((value, axis) => value * (left + edge) / 2 + up[axis] * (low + high) / 2 + normal[axis] * middle)
  const distance = Math.max((edge - left) / (2 * across), (high - low) / (2 * slope)) - middle
  const height = shot.span ?? 2 * distance * Math.tan(camera.fov * Math.PI / 360)
  Object.assign(studio.view, { azimuth: shot.azimuth, elevation: shot.elevation, height, width: height * camera.aspect, zoom: 1 })
  studio.view.target.set(...(shot.center || center))
  studio.floor(floor, shot.chassis ? 1 : 0, 1)
  studio.ground.visible = Boolean(shot.chassis)
  studio.shadow.visible = !shot.explode
  studio.draw()
  return { visible, triangles, center: studio.view.target.toArray(), height }
}
