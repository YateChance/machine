export function monitorWebGL() {
  const counters = new WeakMap()
  const prototype = WebGL2RenderingContext.prototype
  const read = prototype.readPixels
  const parameter = prototype.getParameter
  const extension = prototype.getExtension
  const originalContext = HTMLCanvasElement.prototype.getContext
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const draw = prototype[name]
    Object.defineProperty(prototype, name, {writable: false, configurable: false, value: function (...args) {
      const result = Reflect.apply(draw, this, args)
      const total = counters.get(this) ?? {arrays: 0, elements: 0, triangles: 0}
      const indexed = name.startsWith('drawElements')
      total[indexed ? 'elements' : 'arrays']++
      if (args[0] === this.TRIANGLES) total.triangles += args[indexed ? 1 : 2] / 3
      counters.set(this, total)
      return result
    }})
  }
  Object.defineProperty(window, '__frameReadback', {value: (canvas, pixels = false) => {
    const context = originalContext.call(canvas, 'webgl2')
    if (!context) return null
    const debug = extension.call(context, 'WEBGL_debug_renderer_info')
    const result = {...counters.get(context), software: !!debug && /SwiftShader/i.test(parameter.call(context, debug.UNMASKED_RENDERER_WEBGL))}
    if (pixels) {
      const width = context.drawingBufferWidth, height = context.drawingBufferHeight
      if (width * height > 4_000_000) throw Error('SUBMISSION: drawing buffer exceeds the viewport budget')
      result.bytes = new Uint8Array(width * height * 4)
      read.call(context, 0, 0, width, height, context.RGBA, context.UNSIGNED_BYTE, result.bytes)
    }
    return result
  }})
}

export function invalid(reason) {
  throw Error(`SUBMISSION: ${reason}`)
}

export function* checkFrameBinding({app, canvas, meshes, command}) {
  const readback = pixels => window.__frameReadback(canvas, pixels)
  const before = readback(false)
  if (!before) invalid('The displayed canvas has no WebGL2 context')
  if (!before.software) throw Error('Software rasterizer unavailable')
  const {camera, root, scene, renderer} = app
  const seen = new Set(), restore = []
  for (const mesh of meshes) {
    const original = mesh.onBeforeRender
    mesh.onBeforeRender = function (...args) {
      if (args[0] === renderer && args[1] === scene && args[2] === camera && args[3] === mesh.geometry) seen.add(mesh)
      return original.apply(this, args)
    }
    restore.push(() => { mesh.onBeforeRender = original })
  }
  const position = camera.position.clone(), rotation = camera.quaternion.clone()
  const frame = () => {
    command('render')
    return readback(true)
  }
  let hero, hidden, orbit
  try {
    hero = frame()
    yield 'hero'
    root.visible = false
    hidden = frame()
    yield 'hidden'
    root.visible = true
    const target = app.controls.target
    camera.position.sub(target).applyAxisAngle({x: 0, y: 1, z: 0}, 1.03).add(target)
    camera.lookAt(target)
    camera.updateMatrixWorld(true)
    orbit = frame()
    yield 'orbit'
  } finally {
    camera.position.copy(position)
    camera.quaternion.copy(rotation)
    camera.updateMatrixWorld(true)
    root.visible = true
    for (const undo of restore) undo()
  }
  let visible = 0, changed = 0, parallax = 0
  const difference = (first, second, index) => Math.abs(first[index] - second[index]) + Math.abs(first[index + 1] - second[index + 1]) + Math.abs(first[index + 2] - second[index + 2])
  for (let index = 0; index < hero.bytes.length; index += 4) {
    if (hero.bytes[index + 3] > 90 && hero.bytes[index] + hero.bytes[index + 1] + hero.bytes[index + 2] > 60) visible++
    if (difference(hero.bytes, hidden.bytes, index) > 32) changed++
    if (difference(hero.bytes, orbit.bytes, index) > 32) parallax++
  }
  const draws = hero.arrays + hero.elements - before.arrays - before.elements
  const hiddenDraws = hidden.arrays + hidden.elements - hero.arrays - hero.elements
  const bound = new Set([...seen].map(mesh => mesh.userData.partId)).size
  if (!(draws > hiddenDraws && hero.triangles - before.triangles > 1000 && bound >= 100 && seen.size >= meshes.length * .9)) invalid('No bound physical assembly in the draw stream')
  if (visible <= 15000 || changed <= 15000 || parallax <= 15000) invalid('Blank, unbound or flat view: insufficient visible pixels, hide response or parallax')
  return {renderer: 'SwiftShader', draws, hiddenDraws, visible, changed, parallax, bound, arrays: hero.arrays - before.arrays, elements: hero.elements - before.elements}
}
