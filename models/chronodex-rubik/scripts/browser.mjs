import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export async function session(width=1920,height=1080){
  const browser=await chromium.launch({headless:true,channel:'chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--disable-gpu-compositing','--disable-dev-shm-usage','--disable-background-networking','--ignore-gpu-blocklist','--disable-software-rasterizer']})
  const page=await browser.newPage({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1})
  const errors=[],external=[],url=pathToFileURL(resolve('dist/index.html')).href
  page.on('pageerror',error=>{errors.push(error.message);console.error(error)})
  page.on('console',message=>{
    if(message.type()==='error')errors.push(message.text())
    if(['warning','error'].includes(message.type()))console.warn(message.text().slice(0,850))
  })
  page.on('request',request=>{if(request.url()!==url&&!/^(data|blob):/.test(request.url()))external.push(request.url())})
  try{
    await page.goto(url,{waitUntil:'load'})
    await page.waitForFunction(()=>window.__CAD_APP__?.ready,null,{timeout:45000})
    const gpu=await page.evaluate(()=>{
      const context=document.querySelector('#view').getContext('webgl2')
      return context.getParameter(context.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    })
    assert.match(gpu,/NVIDIA/i);assert.match(gpu,/Vulkan/i);assert.doesNotMatch(gpu,/swiftshader|llvmpipe/i)
    const call=(name,...args)=>page.evaluate(([method,params])=>window.__CAD_APP__[method](...params),[name,args])
    return {page,browser,errors,external,gpu,call}
  }catch(error){await browser.close();throw error}
}
