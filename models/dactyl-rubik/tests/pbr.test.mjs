import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as THREE from 'three'
import { finishes, loadPbr, makeMaterials } from '../src/cad/materials.js'
import { createModel } from '../src/model.js'

const readJson = async path=>JSON.parse(await readFile(path,'utf8'))

test('Six verified material bundles bind linear data, sRGB colour and metric UV0',async()=>{
  const periods = {heat:[71,371],orange:[80,80],carbon:[60,60],steel:[40,40],white:[160,160],polymer:[50,50]}
  const assets = {}
  for(const [key,id] of Object.entries(finishes)) {
    const root = `pbr/shipped/${id}`
    const [manifest,qa,rebuild] = await Promise.all(['manifest','qa','review/rebuild'].map(name=>readJson(`${root}/${name}.json`)))
    assert.equal(qa.buildId,manifest.buildId)
    assert.equal(rebuild.buildId,manifest.buildId)
    assert.equal(qa.technical,'pass')
    assert.equal(qa.rendering,'game')
    assert.equal(qa.stats.ormMismatches+qa.stats.normalAudit.bad+qa.stats.normalAudit.off,0)
    assert.ok(rebuild.pass && rebuild.compared.length===9)
    assets[key] = {sizeM:manifest.sizeM,basecolor:'basecolor',normal:'normal',orm:'orm'}
  }
  const textures = await loadPbr(assets,{loadAsync:async name=>new THREE.Texture({name})})
  const materials = makeMaterials(textures)
  for(const [key,period] of Object.entries(periods)) {
    const material = materials[key==='polymer'?'pad':key]
    assert.equal(material.roughness,1)
    assert.equal(material.metalness,1)
    assert.equal(material.aoMap,material.roughnessMap)
    assert.equal(material.aoMap,material.metalnessMap)
    assert.equal(material.normalMapType,THREE.TangentSpaceNormalMap)
    for(const [name,map] of Object.entries({basecolor:material.map,normal:material.normalMap,orm:material.aoMap})) {
      assert.equal(map.image.name,name)
      assert.equal(map.channel,0)
      assert.equal(map.colorSpace,name==='basecolor'?THREE.SRGBColorSpace:THREE.NoColorSpace)
      assert.ok(map.flipY && map.generateMipmaps)
      assert.deepEqual(map.repeat.toArray(),period.map(size=>1/size))
    }
  }
  for(const face of materials.stickers) {
    assert.equal(face.roughnessMap,materials.pad.roughnessMap)
    assert.ok(face.normalScale.x<materials.pad.normalScale.x && face.roughness<materials.pad.roughness)
  }
})

test('CAD surfaces keep finite, non-collapsed UV charts and moving cables track arc length',()=>{
  const model = createModel(), seen = new Set()
  function audit(geom) {
    const {uv,tangent} = geom.attributes
    assert.ok(uv.array.every(Number.isFinite),geom.type)
    if(geom.index && geom.type!=='TubeGeometry') assert.ok(tangent.array.every(Number.isFinite),geom.type)
    const indices = geom.index?.array
    const count = indices?.length ?? uv.count
    for(let start=0;start<count;start+=3) {
      const first = indices ? indices[start] : start, second = indices ? indices[start+1] : start+1, third = indices ? indices[start+2] : start+2
      const area = (uv.getX(second)-uv.getX(first))*(uv.getY(third)-uv.getY(first))
        -(uv.getY(second)-uv.getY(first))*(uv.getX(third)-uv.getX(first))
      assert.ok(Math.abs(area)>1e-10,geom.type)
    }
    if(geom.type==='TubeGeometry') assert.ok(Math.abs(uv.getX(uv.count-1)-uv.getX(0)-geom.parameters.path.getLength())<.001)
  }
  model.bom.root.traverse(body=>{
    if(!body.isMesh || seen.has(body.geometry)) return
    seen.add(body.geometry)
    audit(body.geometry)
  })
  model.study.reset()
  model.study.enqueue(['U'])
  model.study.advance(.9)
  for(const geom of seen) if(geom.type==='TubeGeometry') audit(geom)
})
