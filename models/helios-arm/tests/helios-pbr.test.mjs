import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createModel,auditUV} from '../src/model.js'
import sharp from 'sharp'

const json=path=>JSON.parse(readFileSync(path,'utf8'))
const designs={bead_blasted_titanium:[.26,.46,.85,.96],cobalt_anodized_cnc:[.22,.44,.72,.95],twill_carbon_fiber:[.24,.48,0,1],turned_champagne_brass:[.16,.36,.90,.99],lapped_cast_iron_plate:[.35,.68,0,1],viton_knurled_elastomer:[.66,.88,0,1]}
for(const [id,range] of Object.entries(designs))test('rebuild, PNGs and ORM channels: '+id,async()=>{
  const path=`pbr/shipped/${id}/`,manifest=json(path+'manifest.json'),quality=json(path+'qa.json'),rebuild=json(path+'review/rebuild.json')
  assert.equal(quality.buildId,manifest.buildId)
  assert.equal(quality.technical,'pass');assert.deepEqual(quality.issues,[])
  assert.ok(rebuild.pass&&rebuild.buildId===manifest.buildId)
  assert.ok(json(`pbr/evidence/${id}.json`).finals.length>=2)
  for(const [filename,sha] of Object.entries({...manifest.files,...Object.fromEntries(Object.entries(manifest.sourceHashes).map(([name,hash])=>['source/'+name,hash]))})) {
    const content=readFileSync(path+filename)
    assert.equal(createHash('sha256').update(content).digest('hex'),sha,filename)
    if(filename.endsWith('.png')) {
      assert.equal(content.readUInt32BE(16),512);assert.equal(content.readUInt32BE(20),512)
      assert.ok(rebuild.compared.includes(filename))
    }
  }
  for(const name of ['hero','grazing','tile','close','relight'])assert.ok(readFileSync(path+'review/'+name+'.png').length>1000)
  const {channels}=await sharp(path+'game/orm.png').stats()
  for(const [index,channel] of channels.slice(1,3).entries()) {
    assert.ok(channel.min/255>=range[2*index]-.002,`min ${channel.min/255}`)
    assert.ok(channel.max/255<=range[2*index+1]+.002,`max ${channel.max/255}`)
  }
})
test('all triangle UV0 charts are finite and non-singular',()=>{
  const report=auditUV(createModel().parts)
  assert.ok(report.meshes>290)
  assert.equal(report.degenerate,0,report.examples.join(', '))
})
