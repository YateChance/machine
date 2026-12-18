import { App } from './app.js'
import { loadPbr } from './cad/materials.js'

loadPbr(PBR_ASSETS).then(textures=>{
  const app = new App(textures)
  window.__CAD_APP__ = app.api()
})
