import { Color, DoubleSide, FrontSide, LineBasicMaterial, MeshStandardMaterial, Plane, Vector3 } from 'three'

const finishes = {
  alloy: [0xd5dce3, 0.71, 0.3], silver: [0xf2f4f7, 0.62, 0.245], steel: [0xe2e7ef, 0.9, 0.21],
  bearing: [0xadb9c7, 0.94, 0.22], dark: [0x364456, 0.72, 0.34], black: [0x1b2533, 0.63, 0.29],
  gold: [0xe7a440, 0.78, 0.26], copper: [0xf4ba57, 0.74, 0.26], rubber: [0x1d2732, 0.1, 0.78],
  grip: [0x394450, 0.04, 0.73], pcb: [0x11534d, 0.34, 0.47], idler: [0xef942d, 0.16, 0.33],
  blue: [0x1855b3, 0.55, 0.29], cobalt: [0x2369cf, 0.52, 0.28], ink: [0x101a28, 0.26, 0.43],
  sky: [0x62d9fc, 0.1, 0.29], white: [0xe6f3ff, 0.18, 0.3], cord: [0xe98024, 0.32, 0.4],
  flex: [0xca7724, 0.46, 0.4], graphite: [0x586577, 0.74, 0.28], target: [0x4085c5, 0.65, 0.28]
}

export const cutPlane = new Plane(new Vector3(0, 0, -1), 0)
const exempt = new Set(['fastener', 'bearing', 'pin', 'transmission', 'gear'])
export function cuttable(part, state) {
  return state.section.enabled && (!state.section.excludeFasteners || (!exempt.has(part.category) && part.kind !== 'spindle'))
}

const cache = new Map()
export function materialOf(finish, mode = 'solid', cut = false) {
  const key = `${finish}:${mode}:${cut}`
  if (cache.has(key)) return cache.get(key)
  const [color, metalness, roughness] = finishes[finish]
  const options = { color, metalness, roughness, polygonOffset: true, polygonOffsetUnits: 1, polygonOffsetFactor: 1,
    clippingPlanes: cut ? [cutPlane] : null, side: cut ? DoubleSide : FrontSide }
  if (mode === 'clay') Object.assign(options, { color: 0xbcc7d4, metalness: 0.12, roughness: 0.62 })
  if (mode === 'ghost' || mode === 'socket') Object.assign(options, {
    color: mode === 'socket' ? 0x00ecff : 0x88b6da, metalness: 0.15, transparent: true, opacity: mode === 'socket' ? 0.44 : 0.14,
    emissive: mode === 'socket' ? 0x007e9e : 0x10263b, depthWrite: false, depthTest: mode !== 'socket'
  })
  if (mode === 'blocked' || mode === 'ready' || mode === 'selected' || mode === 'hot') {
    const accent = mode === 'blocked' ? 0xff8500 : mode === 'hot' ? 0xff6818 : 0x009dff
    options.emissive = new Color(accent).multiplyScalar(mode === 'selected' ? 0.16 : 0.6)
  }
  const material = new MeshStandardMaterial(options)
  if (cut) material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', `
      if (!gl_FrontFacing) {
        float hatch = smoothstep(.65,.74,fract((gl_FragCoord.x+gl_FragCoord.y)*.108));
        gl_FragColor.rgb = mix(vec3(.99,.64,.23),vec3(.63,.30,.06),hatch);
      }
      #include <dithering_fragment>`)
  }
  cache.set(key, material)
  return material
}

export function edgeOf(mode, cut) {
  const key = `edge:${mode}:${cut}`
  if (!cache.has(key)) {
    const accent = ['selected', 'hover', 'ready', 'socket', 'blocked'].includes(mode)
    cache.set(key, new LineBasicMaterial({ color: mode === 'blocked' ? 0xffa321 : mode === 'socket' ? 0x00f6ff : accent ? 0x009ffe : 0x152335,
      transparent: true, opacity: accent ? 0.97 : 0.4, depthWrite: false, depthTest: mode !== 'socket', clippingPlanes: cut ? [cutPlane] : null }))
  }
  return cache.get(key)
}
