import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export async function session(width=1920,height=1080) {
  const browser=await chromium.launch({headless:true,channel:'chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=vulkan','--disable-gpu-compositing','--disable-dev-shm-usage','--ignore-gpu-blocklist','--disable-background-networking','--disable-software-rasterizer']})
  const page=await browser.newPage({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1})
  const url=pathToFileURL(resolve('dist/index.html')).href,errors=[],external=[]
  page.on('pageerror',error=>{console.error(error);errors.push(error.message)})
  page.on('console',message=>{
    if(message.type()==='error')errors.push(message.text())
    if(['warning','error'].includes(message.type()))console.warn(message.text().slice(0,640))
  })
  page.on('request',request=>{if(![url].includes(request.url())&&!request.url().startsWith('data:'))external.push(request.url())})
  try {
    await page.goto(url)
    await page.waitForFunction(()=>window.__CAD_APP__!==undefined,null,{timeout:25000})
    const gpu=await page.evaluate(()=>{
      const context=document.querySelector('canvas').getContext('webgl2')
      return context.getParameter(context.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    })
    assert.match(gpu,/NVIDIA.*RTX 5090/i)
    assert.match(gpu,/Vulkan/i)
    assert.doesNotMatch(gpu,/swiftshader|llvmpipe/i)
    const call=(method,...params)=>page.evaluate(([name,args])=>window.__CAD_APP__[name](...args),[method,params])
    return {page,browser,gpu,errors,external,call}
  } catch(error) {await browser.close();throw error}
}
