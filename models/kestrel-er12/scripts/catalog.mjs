import assert from 'node:assert/strict'
import { signedVolume } from '../templates/kit/hs/normals.js'
import { auditSpatial, loadProfile } from '../templates/spatial-audit.mjs'

const density={titanium:4.5,pewter:2.7,steel:7.8,gunmetal:2.7,graphite:2.7,blackSteel:7.8,blueSteel:7.8,
  spring:7.8,basalt:2.7,polymer:1.2,rubber:1.15,oxide:2.3,ceramic:2.5,copper:8.94,ice:1.18,
  glassGreen:2.53,glassBlue:2.53,anodized:2.7,nylon:1.14}

function precedents(id) {
  const fixed={
    'upper':['dorsal-rail','carriage','pivot-224','pivot-396'],
    'lower':['pivot-224','pivot-396','battery'],
    'carriage':['charge'],
    'shield':['dorsal-rail','ventral-rail','flank-rail-1','flank-rail--1','trunnion',
      ...[-1,1].flatMap(sign=>[0,1,2].map(index=>`clamp-${sign}-${index}`))],
    'pivot-block':['hinge-1','hinge--1'],
    'ventral-rail':['qd-block'],
    'buffer-frame':['tether-0','tether-1','cheek-rest','butt-plate'],
    'butt-plate':['rear-end'],'grip-tang':['grip-bolt','grip-cap'],'grip-cap':['grip-latch'],
    'dorsal-rail':['qd-sole'],'qd-sole':['qd-jaw-1','qd-jaw--1','cantilever'],
    'cantilever':['lower-ring-0','lower-ring-1'],'scope-saddle':['upper-ring-0','upper-ring-1'],
    'objective-cap':['objective-pin'],'ocular-cap':['ocular-pin']
  }
  if(fixed[id]) return fixed[id]
  if(id.startsWith('upper-ring-')) return [0,1,2,3].map(slot=>`cup-${id.at(-1)}-${slot}`)
  if(id.startsWith('lower-ring-')) return ['scope-saddle']
  if(id.startsWith('qd-jaw-')) return [0,1].map(index=>`qd-${index}-${id.slice(7)}-nut`)
  for(const sign of [-1,1]) {
    if(id===`flank-rail-${sign}`) return [599,663].map(station=>`rail-bolt-${station}-${sign}`)
    if(id===`fork-${sign}`) return [`hinge-${sign}`]
    if(id===`hinge-${sign}`) return [`hinge-bolt-${sign}`,`return-spring-${sign}`]
    if(id===`return-spring-${sign}`) return [0,1].map(end=>`eye-cap-${end}-${sign}`)
  }
  if(id==='pivot-224'||id==='pivot-396') return [`retainer-${id.slice(6)}`]
  if(id==='tether-0'||id==='tether-1') return [`bezel-${id.at(-1)}--1`]
  return []
}

export function catalog(model,records) {
  const profile=loadProfile('mech-weapon-gear')
  const result=auditSpatial(model.parts,{profile})
  assert.deepEqual(result.overlapPairs,[])
  assert.deepEqual(result.disconnectedParts,[])
  const byId=new Map(records.map(item=>[item.instanceId,item]))
  for(const record of records) {
    const {instanceId:id,material,position,motion}=record
    const volume=signedVolume(model.registry.get(id).mesh.geometry)
    const grams=volume*density[material]/1000
    assert.ok(grams>0 && Number.isFinite(grams))
    const drives=records.filter(other=>(id==='carriage' && other.instanceId==='charge') ||
      (id==='battery' && other.motion==='mag' && other.instanceId!==id) ||
      (id.startsWith('fork-') && ['leg','spring'].includes(other.motion) && other.instanceId!==id &&
        other.instanceId.endsWith('--1')===id.endsWith('--1'))).map(other=>other.instanceId)
    Object.assign(record,{datumMm:position,dimensionsSource:'As-built mesh, local AABB (mm)',
      massG:+grams.toFixed(4),massSource:'Illustrative solid volume × assumed density; not measured',densityGPerCm3:density[material],
      motion:motion??'fixed',blockedBy:precedents(id),drives,mates:[],support:result.supports[id]})
  }
  for(const [first,second,gap] of result.contacts) {
    byId.get(first).mates.push({id:second,gapMm:+gap.toFixed(6)})
    byId.get(second).mates.push({id:first,gapMm:+gap.toFixed(6)})
  }
  for(const [seat,host] of [['saddle-0','buffer-frame'],['saddle-1','shield']]) {
    assert.ok(byId.get(seat).mates.some(mate=>mate.id===host && mate.gapMm<=.001))
  }
  for (const [seat,host] of [['qd-key-0','dorsal-rail'],['qd-key-1','dorsal-rail'],['qd-sole','dorsal-rail'],
    ['qd-jaw-1','dorsal-rail'],['qd-jaw--1','dorsal-rail'],
    ['lower-ring-0','ocular-tube'],['lower-ring-1','objective-tube'],['grip-tang','lower']]) {
    assert.ok(byId.get(seat).mates.some(mate=>mate.id===host),`${seat} lost contact with ${host}`)
  }
  const sorted=new Set()
  function visit(id,stack) {
    if(sorted.has(id)) return
    assert.ok(byId.has(id)&&!stack.has(id),`Invalid dependency at ${id}`)
    const next=new Set([...stack,id])
    for(const required of byId.get(id).blockedBy) visit(required,next)
    sorted.add(id)
  }
  for(const id of byId.keys()) visit(id,new Set())
  return {contacts:result.contacts.length,overlaps:result.overlapPairs.length,floating:result.disconnectedParts.length}
}
