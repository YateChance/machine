import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Box3,Vector3 } from 'three'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { openAudit } from '../templates/audit-adapter.mjs'
import { auditSpatial,clearGeometryCache,trackWithdrawal,validateCoaxialPairs,worldParts } from '../templates/spatial-audit.mjs'
import { checkGeometryIntegrity } from '../templates/kit/qa/verifier.js'
import { measureFlatPanelDistortion,signedVolume } from '../templates/kit/hs/normals.js'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'
import { units } from '../src/geometry.js'
import { systems } from '../src/systems.js'
import { solveKinematics,reel } from '../src/kin.js'

export const directory='captures/final'
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')
export const modelHash=()=>{
  const model=['src','src/baked','templates/kit/hs'].flatMap(dir=>readdirSync(dir).sort().filter(name=>/\.(js|json)$/.test(name)&&!['studio.js','main.js','batches.js','materials.js','workbench.js','icons.js','section.js','occlusion.js'].includes(name)).map(name=>`${dir}/${name}`))
  const auditFiles=['profiles/ground-vehicle.json','scripts/audit.mjs','templates/spatial-audit.mjs','templates/trace-sweep.mjs','templates/audit-adapter.mjs','templates/check-metric-uv.mjs','templates/kit/qa/verifier.js']
  return sha256(JSON.stringify([...model,...auditFiles].map(file=>[file,sha256(readFileSync(file))])))
}
const reportPath=`${directory}/spatial.json`
const dimension=box=>box.getSize(new Vector3()).toArray()
const partBox=part=>new Box3().setFromObject(part.object,true)
const runTool=(name,params)=>{
  const output=execFileSync(process.execPath,[`templates/${name}.mjs`,'--profile','ground-vehicle','--model','src/model.js',...params],{encoding:'utf8'})
  const result=JSON.parse(output)
  writeFileSync(`${directory}/${name}.json`,JSON.stringify(result,null,2))
  console.log(name,result.samples??result.parts,result.hits??result.overlaps)
  return result
}
function geometryReport(scene) {
  const faults=[],flat=[],lines=[],discs=[],checked=new Set(),wheelContact={},families=new Set()
  let triangles=0,meshes=0,instances=0,minimumVolume=Infinity
  for (const part of scene.parts) {
    if (part.instanceId.endsWith('-slick')) wheelContact[part.instanceId]=partBox(part).min.y
    part.object.traverse(mesh=>{
      if (!mesh.isMesh) return
      const geometry=mesh.geometry,details=geometry.userData,count=mesh.isInstancedMesh?mesh.count:1
      triangles+=count*(geometry.index?.count??geometry.attributes.position.count)/3
      meshes++;instances+=count;families.add(mesh.userData.finish)
      if (details.pipeDiagnostics) lines.push({part:part.instanceId,...details.pipeDiagnostics})
      if (details.machined==='rotor') discs.push({part:part.instanceId,signedVolume:signedVolume(geometry),dimensions:dimension(geometry.boundingBox)})
      if (details.flat||details.machined) flat.push({part:part.instanceId,instances:count,stock:details.machined??'panel',...measureFlatPanelDistortion(geometry,units)})
      if (checked.has(geometry)) return
      checked.add(geometry)
      const result=checkGeometryIntegrity(geometry,units)
      minimumVolume=Math.min(minimumVolume,signedVolume(geometry))
      if (result.status!=='PASS') faults.push({part:part.instanceId,name:mesh.name,...result.metrics})
    })
  }
  const uv=auditSceneMetricUV0(scene.root)
  const headerLengths=lines.filter(line=>line.part.startsWith('header-')).map(line=>line.length_m*1000)
  const rotor=JSON.parse(readFileSync('src/baked/manifold.json')).rotor
  const flatFaces=flat.reduce((total,item)=>total+item.checkedFaces*item.instances,0)
  const maxFlatPanelDistortionDeg=Math.max(...flat.map(item=>item.maxPullDeg))
  return {meshes,instances,triangles,geometries:checked.size,minimumVolume,faults,wheelContact,dimensionsMm:dimension(partBox({object:scene.root})),families:[...families],uv,lines,headerSpreadMm:Math.max(...headerLengths)-Math.min(...headerLengths),discs,rotor,flat,flatFaces,maxFlatPanelDistortionDeg}
}

export async function audit() {
  mkdirSync(directory,{recursive:true})
  const started=performance.now()
  const auditedHash=modelHash()
  const baseline=runTool('spatial-audit',[])
  const sweep=runTool('trace-sweep',['.','all','0','100'])
  const {scene,options,parts,profile,pose}=await openAudit({profile:'ground-vehicle',model:'src/model.js'})
  pose(0)
  const geometry=geometryReport(scene)
  const mates=validateCoaxialPairs(scene,options)
  assert.equal(baseline.triangles,geometry.triangles)
  const tests=[],domains=[],failures=[]
  const steps=profile.spatialAudit.sweepStepsDev
  function spatial(label,list,assembled=false,final=false) {
    const result=auditSpatial(list,{...options,assembled,final})
    if (result.overlapPairs.length||result.gapViolations.length) failures.push({label,hits:result.overlapPairs,gaps:result.gapViolations})
    return result
  }
  const assembly=spatial('assembled',parts,true)
  const kitSamples=[],filmSamples=[]
  const kitSteps=new Set(Array.from({length:steps+1},(_,index)=>index/steps))
  for(const item of parts) for(const [start,end] of item.kit.path) for(const boundary of [start,end]) {
    if(boundary>0&&boundary<1) for(const delta of [-.001,0,.001]) kitSteps.add(boundary+delta)
  }
  for(const kit of [...kitSteps].sort((first,second)=>first-second)) {
    scene.pose({input:{kit}})
    const result=spatial(`kit:${kit}`,parts)
    kitSamples.push({kit,hits:result.overlapPairs.length,candidates:result.candidates})
  }
  const kitPose=auditSpatial(parts,{...options,supportMode:'multi_root',assembled:true})
  const solids=worldParts(parts,options),minY=Math.min(...solids.map(item=>item.box.min.y))
  const slots=[...new Set(parts.map(part=>part.kit.slot))].map(id=>{
    const items=solids.filter(item=>scene.registry.get(item.id).kit.slot===id)
    const box=items.reduce((bounds,item)=>bounds.union(item.box),new Box3())
    return {id,parts:items.length,min:box.min.toArray(),max:box.max.toArray()}
  })
  const kit={parts:parts.length,roots:kitPose.roots,supports:kitPose.supports,overlaps:kitPose.overlapPairs,floating:kitPose.disconnectedParts,triangles:kitPose.triangles,minY,slots,samples:kitSamples}
  writeFileSync(`${directory}/kit-spatial.json`,JSON.stringify(kit,null,2))
  console.log('kit',slots.length,kitSamples.length,kitPose.overlapPairs.length,kitPose.disconnectedParts.length,minY)
  clearGeometryCache()
  for(let index=0;index<120;index++) {
    const {input,kit}=reel(index/119)
    scene.pose({input:{...input,kit}})
    const result=spatial(`film:${index}`,parts)
    filmSamples.push({index,input,kit,hits:result.overlapPairs.length})
    if(index%10===9) clearGeometryCache()
  }
  console.log('reel',filmSamples.length,failures.slice(0,4))
  clearGeometryCache()
  for (const system of systems) {
    const standalone=system.id,subset=parts.filter(part=>part.subassemblyId===standalone)
    const withdrawal=new Map(),errors=[]
    let candidates=0,minimum=null
    for (let index=0;index<=steps;index++) {
      const explode=index/steps
      scene.pose({standalone,explode})
      assert.equal(parts.filter(part=>part.object.visible).length,subset.length)
      const result=spatial(`${standalone}:${index}`,subset,false,index===steps)
      candidates+=result.candidates
      if (index===steps) minimum=result.minGapMm
      errors.push(...trackWithdrawal(scene,withdrawal,standalone,options))
    }
    for (const [pair,amount] of withdrawal) if (amount<pair.insertionDepth) errors.push(`Short withdrawal: ${pair.pin}`)
    domains.push({id:standalone,parts:subset.length,samples:steps+1,candidates,minimum,errors})
  }
  const progress=new Map()
  const extra=new Set([.001,.0025,.005,.015,.025,.035,.055,.075,.095])
  for (const part of parts) for (const [start,end] of part.path) for (const key of [start,end]) {
    if (key>0&&key<1) for (const offset of [-.001,.001]) extra.add(key+offset)
  }
  for (const explode of [...extra].sort((left,right)=>left-right)) {
    pose(explode);spatial(`transition:${explode}`,parts)
    mates.push(...trackWithdrawal(scene,progress,null,options))
  }
  pose(1)
  const terminal=spatial('terminal',parts,false,true)
  mates.push(...trackWithdrawal(scene,progress,null,options))
  for (const [pair,amount] of progress) if (amount<pair.insertionDepth) mates.push(`Short withdrawal: ${pair.pin}`)
  for (const rideHeight of [-18,0,18]) for (const steerAngle of [-20,0,20]) {
    const input={rideHeight,steerAngle,wheelSpin:tests.length*1.187,drsOpen:steerAngle===0?19:38}
    scene.pose({input})
    const result=spatial(`steer ${steerAngle}, ride ${rideHeight}`,parts)
    tests.push({...input,maxErrorMm:solveKinematics(input).maxError,candidates:result.candidates,hits:result.overlapPairs.length})
    clearGeometryCache()
  }
  pose(0)
  const restored=spatial('restored',parts,true)
  assert.deepEqual(restored.disconnectedParts,assembly.disconnectedParts)
  const report={profile:profile.id,unitToMm:scene.unitToMm,modelHash:auditedHash,elapsedMs:Math.round(performance.now()-started),peakRssBytes:process.resourceUsage().maxRSS*1024,
    baseline,overlaps:baseline.overlaps.length,floating:baseline.floating.length,exemptPairs:0,explodeHits:Object.keys(sweep.hits).length,
    supports:assembly.supports,kit,filmSamples,nominalCoaxial:mates,withdrawals:progress.size,terminalGapMm:terminal.minGapMm,sweep,extraSamples:extra.size,domains,tests,failures,...geometry}
  writeFileSync(reportPath,JSON.stringify(report,null,2))
  console.log({geometry:geometry.faults,meshes:geometry.meshes,failures:failures.slice(0,6),baseline:baseline.parts,domains:domains.length,elapsed:report.elapsedMs})
  check(report)
  return report
}
export function check(report) {
  assert.equal(report.modelHash,modelHash())
  for (const key of ['overlaps','floating','exemptPairs','explodeHits']) assert.equal(report[key],0,key)
  assert.deepEqual(report.faults,[]);assert.deepEqual(report.failures,[])
  assert.equal(report.tests.length,9);assert.equal(report.domains.length,systems.length)
  assert.ok(report.tests.every(test=>test.maxErrorMm<1e-8&&test.hits===0))
  for (const domain of report.domains) {assert.deepEqual(domain.errors,[]);assert.ok(domain.samples>=101&&domain.parts>0)}
  assert.deepEqual(report.sweep.withdrawal,[]);assert.deepEqual(report.sweep.gaps,[]);assert.deepEqual(report.nominalCoaxial,[])
  assert.ok(report.terminalGapMm>=3&&report.withdrawals===report.baseline.coaxialPairs)
  assert.ok(report.uv.ok&&report.minimumVolume>0&&report.flatFaces>0&&report.maxFlatPanelDistortionDeg<1)
  assert.ok(report.discs.length===4&&report.rotor.closedManifold&&report.rotor.faceDrillings>=30&&report.rotor.signedVolume>0)
  assert.ok(report.lines.length>=10&&report.headerSpreadMm<.1&&report.lines.every(line=>!line.bendViolation))
  assert.ok(report.baseline.roots.length===4&&Object.values(report.wheelContact).every(height=>Math.abs(height)<.01))
  assert.ok(report.baseline.parts>=550&&report.baseline.parts<=720)
  assert.equal(report.kit.parts,report.baseline.parts);assert.equal(report.kit.triangles,report.triangles)
  assert.ok(report.kit.minY>=0&&report.kit.slots.every(slot=>slot.min[1]<.01))
  assert.deepEqual(report.kit.floating,[]);assert.deepEqual(report.kit.overlaps,[])
  assert.ok(report.kit.samples.length>=101&&report.filmSamples.length===120)
}
if (resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const prior=process.argv.includes('--reuse')&&existsSync(reportPath)?JSON.parse(readFileSync(reportPath)):null
  if (prior?.modelHash===modelHash()) {check(prior);console.log('Verified matching spatial report',prior.modelHash)}
  else await audit()
}
