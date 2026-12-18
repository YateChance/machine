import * as THREE from 'three'
import { packBatchedMesh } from '../templates/kit/hs/batch.js'

export function makeDrawPool(scene, model) {
  const buffers = new THREE.Group(), lists = new Map(), bindings = [], repeated = new Map()
  buffers.name = 'Draw buffers'
  buffers.userData.isHelper = true
  scene.add(buffers)
  for (const part of model.parts) part.object.traverse(mesh => {
    if (!mesh.isMesh) return
    if (mesh.isInstancedMesh) {
      const key = `${mesh.material.uuid}-${mesh.geometry.uuid}`
      if (!repeated.has(key)) repeated.set(key, { material: mesh.material, geometry: mesh.geometry, sources: [], count: 0 })
      const list = repeated.get(key)
      list.sources.push({ mesh, part })
      list.count += mesh.count
      return
    }
    if (!lists.has(mesh.material)) lists.set(mesh.material, [])
    lists.get(mesh.material).push({ name: mesh.uuid, geometry: mesh.geometry, source: mesh, part, matrix: mesh.matrixWorld })
  })
  for (const [material, items] of lists) {
    const packet = packBatchedMesh(items, material)
    packet.mesh.userData.isHelper = true
    packet.mesh.frustumCulled = false
    packet.mesh.sortObjects = false
    buffers.add(packet.mesh)
    for (const record of items) bindings.push({ ...record, matrix: record.matrix.clone(), packet, handle: packet.handles.get(record.name).instId })
  }
  for (const record of repeated.values()) {
    const batch = new THREE.InstancedMesh(record.geometry, record.material, record.count)
    batch.castShadow = batch.receiveShadow = true
    batch.frustumCulled = false
    batch.userData.isHelper = true
    buffers.add(batch)
    record.batch = batch
  }
  const local = new THREE.Matrix4()
  let lastMode
  return function sync(style, highlight, styles, shellClay) {
    const override = material => style === 'clay' && material.userData.armor ? shellClay : styles[style] ?? material
    if (style !== lastMode) {
      let index = 0
      for (const material of lists.keys()) buffers.children[index++].material = override(material)
      lastMode = style
    }
    model.root.updateMatrixWorld()
    for (const { source, part, packet, handle, matrix } of bindings) {
      const batched = highlight !== part.instanceId
      source.layers.set(batched ? 1 : 0)
      const visible = batched && source.visible && part.object.visible && model.root.visible
      packet.mesh.setVisibleAt(handle, visible)
      if (visible && !matrix.equals(source.matrixWorld)) packet.mesh.setMatrixAt(handle, matrix.copy(source.matrixWorld))
    }
    for (const { material, sources, batch } of repeated.values()) {
      batch.material = override(material)
      let count = 0, changed = false
      for (const record of sources) {
        const { mesh, part } = record
        const batched = highlight !== part.instanceId
        mesh.layers.set(batched ? 1 : 0)
        if (!batched || !part.object.visible || !mesh.visible || !model.root.visible) {
          record.first = -1
          continue
        }
        if (record.first === count && record.matrix.equals(mesh.matrixWorld) && record.version === mesh.instanceMatrix.version) {
          count += mesh.count
          continue
        }
        record.first = count
        record.version = mesh.instanceMatrix.version
        record.matrix ??= new THREE.Matrix4()
        record.matrix.copy(mesh.matrixWorld)
        changed = true
        for (let instance = 0; instance < mesh.count; instance++) {
          mesh.getMatrixAt(instance, local)
          batch.setMatrixAt(count++, local.premultiply(mesh.matrixWorld))
        }
      }
      batch.count = count
      batch.visible = count > 0
      if (changed) batch.instanceMatrix.needsUpdate = true
    }
  }
}
