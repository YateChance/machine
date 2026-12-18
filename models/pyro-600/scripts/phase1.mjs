import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {session} from '../templates/browser.mjs'
import {composePanels} from '../templates/compose.mjs'
import {closeups,shots} from './shots.mjs'
import sharp from 'sharp'

const output='captures/phase1',bundle=readFileSync('dist/index.html')
mkdirSync(output,{recursive:true})
const {page,browser,call,gpu,errors,external}=await session()
try {
  const metrics=await page.evaluate(()=>{
    const app=window.__CAD_APP__,diagnostic=app.runDiagnostics(),render=app.renderer.info.render
    return {meshes:diagnostic.metric.meshCount,triangles:render.triangles,drawCalls:render.calls}
  })
  const layers=[]
  for(const [index,[name,shot]] of [...closeups,shots[7],shots[12],shots[5]].entries()) {
    await call('reset');await call('setLabView',true,true)
    let image
    if (shot.commands){
      for (const [func,...args] of shot.commands) await call(func,...args)
      image=await page.screenshot()
    } else image=await composePanels(page,shot,1280,720)
    writeFileSync(`${output}/${name}.png`,image)
    layers.push({input:await sharp(image).resize(480,270).png().toBuffer(),left:(index%2)*482,top:Math.floor(index/2)*272})
  }
  await sharp({create:{width:964,height:1088,channels:3,background:'#202124'}}).composite(layers).png().toFile(`${output}/review.png`)
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.match(gpu,/4080 SUPER/)
  assert.ok(bundle.equals(readFileSync('dist/index.html')))
  const report={gpu,hardware:true,offlineBytes:bundle.length,sha256:createHash('sha256').update(bundle).digest('hex'),...metrics,errors,external}
  writeFileSync(`${output}/phase1-verification.json`,JSON.stringify(report,null,2)+'\n')
  console.log(report)
} finally {await browser.close()}
