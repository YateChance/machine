import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

export async function session(width=1920,height=1080) {
  const browser = await chromium.launch({channel:'chromium',headless:true,args:[
    '--no-sandbox','--use-gl=angle','--use-angle=vulkan','--disable-gpu-compositing',
    '--ignore-gpu-blocklist','--disable-dev-shm-usage','--disable-background-networking','--disable-software-rasterizer'
  ]})
  const page = await browser.newPage({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN'})
  const url = pathToFileURL(resolve('dist/index.html')).href
  const errors=[], externalRequests=[]
  page.on('pageerror',error=>{errors.push(error.stack);console.error(error)})
  page.on('console',entry=>{
    if (entry.type()==='error') { errors.push(entry.text()); console.error(entry.text().slice(0,480)) }
    if(entry.type()==='warning') console.warn(entry.text().slice(0,180))
  })
  page.on('request',request=>{if(request.url()!==url && !request.url().startsWith('data:')) externalRequests.push(request.url())})
  try {
    await page.goto(url)
    await page.waitForFunction(()=>!!window.__CAD_APP__,undefined,{timeout:18000})
    const gpu=await page.evaluate(async()=>{
      await document.fonts.ready
      const gl=document.getElementById('cad-canvas').getContext('webgl2')
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    })
    assert.match(gpu,/NVIDIA.*RTX 5090/i)
    assert.match(gpu,/Vulkan/i)
    assert.doesNotMatch(gpu,/swiftshader|llvmpipe|software/i)
    const call = (method,...args)=>page.evaluate(([method,args])=>window.__CAD_APP__[method](...args),[method,args])
    return {browser,page,gpu,errors,externalRequests,call}
  } catch(error) { await browser.close(); throw error }
}
