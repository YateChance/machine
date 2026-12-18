export async function sampleFrames(count) {
  const app = window.__CAD_APP__, {studio} = app, frames = []
  const home = studio.view.azimuth
  let previous = performance.now()
  for (let index = 0; index < count + 10; index++) {
    await new Promise(done => requestAnimationFrame(done))
    studio.view.azimuth = home + index * .22
    studio.draw()
    const now = performance.now()
    if (index >= 10) frames.push(now - previous)
    previous = now
  }
  studio.view.azimuth = home
  studio.draw()
  const {width,height} = studio.renderer.domElement
  return { width,height,frames, renderFps: 1000 * count / frames.reduce((sum,delta) => sum + delta,0) }
}
