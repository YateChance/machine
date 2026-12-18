export const limits = { boltCycle: 55, magDrop: 90, bipodDeploy: 90, triggerPull: 1, scopeCapsOpen: 115, cheekRiser: 18, zoomRing: 95 }
export const restInput = Object.fromEntries(Object.keys(limits).map(name=>[name,name==='scopeCapsOpen'?105:0]))
export const scope = { height:308, saddle:361, rings:[318,404], slots:[441.5-13*10.01,441.5-7*10.01],
  ends:[{id:'ocular',sign:-1,station:208,radius:23},{id:'objective',sign:1,station:514,radius:28}] }
export const hinge = end => [end.station+end.sign*2.6,scope.height+end.radius+5.5,0]
export const axes = { pivot: [626, 161], trigger: [280, 175], anchor: [610, 163] }
export const clamp = (value, max = 1) => Math.max(0, Math.min(max, value))
export function ramp(value, start, end) {
  const ratio = clamp((value - start) / (end - start))
  return ratio * ratio * (3 - 2 * ratio)
}

export function solveKinematics(input = {}) {
  const state = {}
  for (const [name, max] of Object.entries(limits)) {
    const value = input[name] ?? restInput[name]
    if (!Number.isFinite(value) || value < 0 || value > max) throw RangeError(`${name}: 0..${max}`)
    state[name] = value
  }
  const leg = -state.bipodDeploy * Math.PI / 180
  const front = [axes.pivot[0] + 78 * Math.cos(leg), axes.pivot[1] + 78 * Math.sin(leg)]
  const dx = front[0] - axes.anchor[0], dy = front[1] - axes.anchor[1]
  const spring = { angle: Math.atan2(dy, dx), length: Math.hypot(dx, dy), front }
  return { ...state, spring, leg, trigger: -state.triggerPull * Math.PI / 12,
    capAngle:state.scopeCapsOpen*Math.PI/180, zoomAngle:state.zoomRing*Math.PI/180 }
}

export function timeline(time) {
  if (!Number.isFinite(time) || time<0 || time>1) throw RangeError('time: 0..1')
  const phase=time===1?0:time
  const pulse=(start,peak,end)=>ramp(phase,start,peak)-ramp(phase,peak,end)
  const input={boltCycle:55*(pulse(.015,.09,.18)+pulse(.39,.47,.56)),magDrop:37*pulse(.12,.26,.40),
    triggerPull:pulse(.01,.08,.15),bipodDeploy:36*pulse(.32,.51,.66),cheekRiser:18*pulse(.07,.23,.42),
    scopeCapsOpen:105*(1-pulse(.19,.34,.51)),zoomRing:95*pulse(.32,.49,.65)}
  return {input,explode:.66*pulse(.66,.82,.975),azimuth:24+360*phase,elevation:12+4*Math.sin(phase*Math.PI*2)**2}
}

export function displacement(steps, progress) {
  const offset = [0, 0, 0]
  for (const [start, end, ...delta] of steps) {
    const gain = ramp(progress, start, end)
    offset.forEach((value, axis) => { offset[axis] = value + delta[axis] * gain })
  }
  return offset
}
