import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {session} from '../templates/browser.mjs'
import {verifyGpu} from '../templates/verify-gpu.mjs'
import {shots} from './shots.mjs'

const entry='dist/index.html',output='captures/final'
const json=file=>JSON.parse(readFileSync(file))
const save=(file,data)=>writeFileSync(`${output}/${file}.json`,JSON.stringify(data,null,2)+'\n')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const html=readFileSync(entry),bundle=json('captures/audit/bundle.json'),audit=json('captures/audit/spatial.json')
assert.equal(html.byteLength,bundle.offlineBytes);assert.equal(sha(html),bundle.sha256)
assert.ok(audit.ok&&bundle.fontCoverage.ok&&audit.uv.ok)
mkdirSync(output,{recursive:true})
async function exercise() {
  const {page,browser,call,gpu,errors,external}=await session(1280,720,{entry})
  try {
    assert.match(gpu,/4080 SUPER/)
    const state=()=>call('getState')
    const click=selector=>page.locator(selector).first().click({timeout:5000})
    const visible=()=>page.evaluate(()=>window.__CAD_APP__.model.parts.filter(part=>part.object.visible).map(part=>part.id))
    const summary=await call('getBOMSummary'),bom=await call('getBOM')
    assert.equal(summary.parts,bom.length);assert.equal(summary.parts,audit.parts)
    await click('[data-heating=pyrolytic]')
    assert.equal((await state()).kin.locked,true)
    assert.equal(await call('setActuatorValue','doorOpen',1),false)
    await click('[data-heating=bake]')
    assert.equal(await call('setActuatorValue','rackSlide',1),false)
    await call('setActuatorValue','doorOpen',1);await call('setActuatorValue','rackSlide',1)
    assert.deepEqual((await state()).kin.rails,[0,160,320])
    await click('[data-chart=glass]');assert.ok((await page.locator('#plot').textContent()).includes('外层'))
    await click('[data-chart=flow]');assert.ok((await page.locator('#plot').textContent()).includes('贯流'))
    await call('reset');await click('nav [data-action=cad]')
    const cards=await page.locator('[data-system]').evaluateAll(elements=>elements.map(element=>({
      id:element.dataset.system,quantity:Number(element.querySelector('sup').textContent),label:element.querySelector('img').alt,
      size:element.querySelector('img').naturalWidth,url:element.querySelector('img').src
    })))
    assert.equal(cards.length,8);assert.equal(new Set(cards.map(card=>card.url)).size,8)
    for(const card of cards) {
      const expected=summary.subassemblies.find(item=>item.id===card.id)
      assert.ok(expected.name===card.label&&card.size>0&&expected.count===card.quantity)
      card.hash=sha(card.url);delete card.url
      await click(`[data-system="${card.id}"]`)
      assert.equal((await state()).standalone,card.id)
      const ids=bom.filter(part=>part.subassemblyId===card.id).map(part=>part.id)
      assert.deepEqual(await visible(),ids)
      await call('setStandaloneExplode',card.id,1)
      assert.deepEqual(await visible(),ids)
    }
    await click('[data-action=exit-part]')
    assert.equal((await visible()).length,summary.parts)
    await page.locator('#search').fill('导流罩')
    await click('[data-part=baffle]');await click('[data-action=remove]')
    assert.equal((await state()).blocked.length,4)
    await click('[data-action=prerequisite]');assert.match((await state()).selected,/baffle-screw/)
    await click('[data-action=remove]');assert.equal((await state()).removed.length,1)
    await click('[data-action=undo]');assert.equal((await state()).removed.length,0)
    await call('disassembleAll');assert.equal((await visible()).length,0)
    await call('reassembleAll');assert.equal((await visible()).length,summary.parts)
    await call('setStripShell',true)
    const stripped=await visible()
    assert.ok(!stripped.includes('wool-top')&&!stripped.includes('roof')&&stripped.includes('ceiling'))
    await call('setGlassTracking',true);await call('setTheme','light_study')
    assert.equal((await state()).theme,'light_study')
    await call('setSection',{enabled:true,axis:'Z',offset_mm:30})
    assert.ok(await page.evaluate(()=>window.__CAD_APP__.scene.getObjectByName('截面线').children.length>0))
    await call('reset');await call('setLabView',true,true)
    const sample=async time=>{
      await call('seek',time)
      return sha(await page.screenshot({animations:'disabled'}))
    }
    const repeated=await sample(.8)
    assert.notEqual(await sample(.1),repeated);assert.equal(await sample(.8),repeated)
    await page.setViewportSize({width:390,height:844});await call('reset');await click('nav [data-action=cad]')
    await click('[data-system=racks_controls]');assert.equal((await state()).standalone,'racks_controls')
    assert.deepEqual(errors,[]);assert.deepEqual(external,[])
    return {gpu,cards,drawer:'passed',replaySha256:repeated,interlocks:true,fullReassembly:true,offlineSha256:sha(html),errors,external}
  } finally {await browser.close()}
}
const interactions=await exercise()
save('interaction',interactions);console.log('八域实点、断链、互锁、复原和乱序寻址通过')
const report=await verifyGpu({entry,output,backend:'vulkan',profile:'captures/audit/profile.json',shots,beats:json('src/timeline.json').beats})
assert.equal(report.hardware,true);assert.equal(report.sha256,sha(html));assert.equal(report.offlineBytes,html.byteLength)
assert.deepEqual([report.frames,report.fps,report.firstLastRgbEqual,report.decodedFirstLastRgbEqual],[120,20,true,true])
assert.match(report.gpu,/4080 SUPER/)
const checks={...report,meshes:audit.uv.meshCount,physicalTriangles:audit.assembled.triangles,renderedTriangles:report.triangles,
  partNumbers:audit.partNumbers,profile:audit.profile,interactions:interactions.cards.length,fonts:bundle.fontCoverage,masters:bundle.masters,
  sweeps:audit.sweeps.length,sweepSamples:audit.sweeps.reduce((sum,value)=>sum+value.samples,0),minimumGapMm:Math.min(...audit.sweeps.map(item=>item.minTerminalGapMm)),
  exemptPairs:audit.exemptPairs,hits:audit.sweeps.reduce((sum,item)=>sum+Object.keys(item.hits).length,0),floating:audit.assembled.floating.length,overlaps:audit.assembled.overlaps.length,
  gifSha256:sha(readFileSync(`${output}/demo.gif`))}
save('verification',checks)
console.log(checks)
