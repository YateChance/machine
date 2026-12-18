import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { checkGeometryIntegrity } from '../templates/kit/qa/verifier.js'
import { measureFlatPanelDistortion, signedVolume } from '../templates/kit/hs/normals.js'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'
import { normOptions } from '../src/parts/tools.js'

export const hash = bytes => createHash('sha256').update(bytes).digest('hex')
export async function sourceHash() {
  const modules = ['src/model.js','src/kin.js','src/assembly.js','src/parts/tools.js','src/parts/receivers.js',
    'src/parts/stand.js','src/parts/bipod.js','src/parts/core.js','src/parts/guard.js','src/parts/front.js',
    'src/parts/mount.js','src/parts/optics.js','src/parts/furniture.js',
    'profiles/mech-weapon-gear.json','profiles/phase2.json','templates/spatial-audit.mjs','templates/kit/hs/normals.js',
    'templates/kit/hs/wasm-manifold.js','scripts/gates.mjs','scripts/audit.mjs']
  return hash(Buffer.concat(await Promise.all(modules.map(file=>readFile(file)))))
}

export function geometryGates(model) {
  const seen = new Map(), manifoldChecks = [], panels = []
  for(const {mesh,instanceId,panel} of model.parts) {
    const geometry = mesh.geometry
    if (!seen.has(geometry)) {
      const check = checkGeometryIntegrity(geometry,normOptions)
      assert.equal(check.status,'PASS',`${instanceId}: ${JSON.stringify(check.metrics)}`)
      const hasNaN = !Object.values(geometry.attributes).every(attr=>attr.array.every(Number.isFinite))
      assert.equal(hasNaN,false,instanceId)
      seen.set(geometry,{openEdges:check.metrics.openBoundaryEdges,nonManifoldEdges:check.metrics.nonManifoldEdges,
        signedVolume:signedVolume(geometry),hasNaN})
    }
    const stats = geometry.userData.manifoldStats
    if (stats) {
      const result = {instanceId,...seen.get(geometry),genus:stats.genus,wasmVolume:stats.volume}
      assert.ok(result.openEdges===0 && result.signedVolume>0 && !result.hasNaN,instanceId)
      manifoldChecks.push(result)
    }
    if(panel) panels.push({instanceId,...measureFlatPanelDistortion(geometry,normOptions)})
  }
  for(const id of ['upper','lower','shield','dorsal-rail','flank-rail-1','flank-rail--1','ventral-rail','terminator','fluted-shroud',
    'upper-ring-0','lower-ring-1','objective-cuff','ocular-cap','grip-tang','buffer-frame','cup-1-3']) {
    assert.ok(manifoldChecks.some(item=>item.instanceId===id),`Missing Boolean: ${id}`)
  }
  const maxFlatPanelDistortionDeg = Math.max(...panels.map(item=>item.maxPullDeg))
  assert.ok(panels.every(item=>item.checkedFaces>0) && maxFlatPanelDistortionDeg<1)
  const uv = auditSceneMetricUV0(model.root)
  assert.ok(uv.ok,JSON.stringify(uv))
  return {geometryCount:seen.size,partCount:model.parts.length,manifoldChecks,panels,maxFlatPanelDistortionDeg,uv}
}
