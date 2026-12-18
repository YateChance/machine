/** Periodic, CPU-only operators. Pixel centres, row zero at the top, heights in metres.
 * All exported functions leave the input arrays untouched. */
import { clamp, smooth, type Context } from './kit.ts'

function grid(c: Context) {
  const { width: w, height: h, sizeM: [sx, sy] } = c
  if (![w, h].every(n => Number.isSafeInteger(n) && n >= 2) ||
      ![sx, sy].every(n => Number.isFinite(n) && n > 0))
    throw Error('Expected dimensions >= 2 and positive, finite physical extents')
  return { w, h, n: w*h, dx: sx/w, dy: sy/h }
}
function range(v: number, lo: number, hi: number, key: string) {
  if (!Number.isFinite(v) || v < lo || v > hi) throw Error(key + ' is out of range')
}
function positive(x: number, key: string) {
  if (!(x > 0 && Number.isFinite(x))) throw Error(key + ' must be positive and finite')
}
function iterations(n: number) {
  if (!Number.isSafeInteger(n) || n < 1 || n > 512) throw Error('steps must be an integer in [1,512]')
}
function check(src: Float32Array, n: number, key: string, unit = false) {
  if (!(src instanceof Float32Array) || src.length !== n) throw Error(key + ' length or type mismatch')
  for (let i = 0; i < n; i++) {
    const v = src[i]
    if (!Number.isFinite(v) || (unit && (v < 0 || v > 1))) throw Error(key + ' invalid at pixel ' + i)
  }
}

/**
 * Exact distance to the edge of the union of thresholded pixel rectangles.
 * Negative in the mask. Empty or full masks saturate at half the tile diagonal.
 * A cell's own centre is a separate candidate. All other distances to a cell
 * use its nearer endpoint. At a shared endpoint keep the lower of the two
 * costs, then evaluate the lower envelope of squared-distance parabolas.
 */
export function signedDistance(ctx: Context, mask: Float32Array, threshold = .5) {
  const { w,h,n,dx,dy } = grid(ctx)
  check(mask,n,'mask',true)
  range(threshold,0,1,'threshold')
  const out = new Float32Array(n)
  const inside = (x: number) => x >= threshold
  const cap = .5 * Math.hypot(...ctx.sizeM)
  const result = new Float64Array(n)
  const length = Math.max(w,h)
  const f = new Float64Array(length)
  const centres = new Float64Array(length*3), cuts = new Float64Array(length*3)
  const costs = new Float64Array(length*3)
  function pass(count: number, lines: number, stride: number, offset: number, metres: number) {
    const scale = metres*metres
    for (let line = 0; line < lines; line++) {
      const start = line*offset
      for (let i = 0; i < count; i++) f[i] = result[start + i*stride]
      let last = -1
      // Include one periodic image on each side. All queries lie in the central copy.
      for (let j = -count; j < 2*count; j++) {
        const k = (j+count)%count
        const cost = Math.min(f[k], f[k === 0 ? count-1 : k-1])
        if (cost === Infinity) continue
        const centre = j-.5
        let cut = -Infinity
        while (last >= 0) {
          const p = centres[last]
          cut = .5 * (centre + p + (cost-costs[last]) / (scale*(centre-p)))
          if (cut > cuts[last]) break
          last--
        }
        last++
        centres[last] = centre
        costs[last] = cost
        cuts[last] = last === 0 ? -Infinity : cut
      }
      if (last < 0) continue
      let best = 0
      for (let i = 0; i < count; i++) {
        while (best < last && cuts[best+1] <= i) best++
        result[start + i*stride] = Math.min(f[i], costs[best] + scale*(i-centres[best])**2)
      }
    }
  }
  for (const target of [true,false]) {
    for (let i = 0; i < n; i++) result[i] = inside(mask[i]) === target ? 0 : Infinity
    pass(w,h,1,w,dx)
    pass(h,w,w,1,dy)
    for (let i = 0; i < n; i++) {
      if (inside(mask[i]) !== target) out[i] = (target ? 1 : -1)*Math.min(cap,Math.sqrt(result[i]))
    }
  }
  return out
}

type SlopeOptions = {radiusM?: number; steps?: number; mode?: 'mean'|'min'|'max'; fullSlope?: number}
/** Gather along the local downhill gradient. At fullSlope the last tap reaches radiusM. */
export function slopeBlur(ctx: Context, source: Float32Array, guideM: Float32Array, opt: SlopeOptions = {}) {
  const { w,h,n,dx,dy } = grid(ctx)
  check(source,n,'source')
  check(guideM,n,'guideM')
  const { radiusM = .005, steps = 4, mode = 'mean', fullSlope = .35 } = opt
  iterations(steps)
  positive(fullSlope,'fullSlope')
  range(radiusM,0,Math.max(...ctx.sizeM),'radiusM')
  if (!['mean','min','max'].includes(mode)) throw Error('mode must be mean, min or max')
  const out = new Float32Array(n)
  for (let y = 0, i = 0; y < h; y++) {
    const up = ((y+h-1)%h)*w, down = ((y+1)%h)*w
    for (let x = 0; x < w; x++,i++) {
      const gx = (guideM[x ? i-1 : i+w-1]-guideM[x+1<w ? i+1 : i-w+1])/(2*dx)
      const gy = (guideM[up+x]-guideM[down+x])/(2*dy)
      const step = radiusM/(steps*Math.max(fullSlope,Math.sqrt(gx*gx+gy*gy)))
      const vx = gx*step/dx, vy = gy*step/dy
      let value = source[i]
      for (let j = 1; j <= steps; j++) {
        const u = x+j*vx, v = y+j*vy
        const a = Math.floor(u), b = Math.floor(v), fx = u-a, fy = v-b
        const left = (a%w+w)%w, right = (left+1)%w
        const top = (b%h+h)%h*w, bottom = (top+w)%n
        const upper = (1-fx)*source[top+left] + fx*source[top+right]
        const lower = (1-fx)*source[bottom+left] + fx*source[bottom+right]
        const t = (1-fy)*upper + fy*lower
        value = mode === 'min' ? Math.min(value,t) : mode === 'max' ? Math.max(value,t) : value+t
      }
      out[i] = mode === 'mean' ? value/(steps+1) : value
    }
  }
  return out
}

/** Finite-difference probes. Curvature is the negative Laplacian, not mean curvature. */
export function relief(ctx: Context, heightM: Float32Array, radiusM = .01) {
  const { w,h,n,dx,dy } = grid(ctx)
  check(heightM,n,'heightM')
  positive(radiusM,'radiusM')
  const rx = Math.min(Math.floor(w/2), Math.max(1,Math.round(radiusM/dx)))
  const ry = Math.min(Math.floor(h/2), Math.max(1,Math.round(radiusM/dy)))
  const mx = dx*rx, my = dy*ry
  const slope = new Float32Array(n), curvature = new Float32Array(n)
  const convexity = new Float32Array(n), cavity = new Float32Array(n)
  for (let y = 0, i = 0; y < h; y++) {
    const up = ((y+h-ry)%h)*w, down = ((y+ry)%h)*w
    for (let x = 0; x < w; x++,i++) {
      const l = heightM[x >= rx ? i-rx : i-rx+w], r = heightM[x+rx < w ? i+rx : i+rx-w]
      const u = heightM[up+x], d = heightM[down+x], z = heightM[i]
      const gx = (r-l)/(2*mx), gy = (d-u)/(2*my)
      const delta = z - (l+r+u+d)*.25
      slope[i] = Math.sqrt(gx*gx+gy*gy)
      curvature[i] = (2*z-l-r)/(mx*mx) + (2*z-u-d)/(my*my)
      convexity[i] = Math.max(0,delta)
      cavity[i] = Math.max(0,-delta)
    }
  }
  return {slope,curvature,convexity,cavity}
}

/** Convex-side exposure mask. Multiply by a use/contact mask to localise wear. */
export function edgeWear(ctx: Context, heightM: Float32Array, opt: {radiusM?:number;depthM?:number} = {}) {
  const {radiusM = .01, depthM = .001} = opt
  positive(depthM,'depthM')
  const {convexity} = relief(ctx,heightM,radiusM)
  for (let i = 0; i < convexity.length; i++) convexity[i] = smooth(0,depthM,convexity[i])
  return convexity
}

/** Bias a soft coverage mask toward the higher layer. Preserve hard mask endpoints. */
export function heightBlend(ctx: Context, baseM: Float32Array, topM: Float32Array, mask: Float32Array, transitionM = .002) {
  const {n} = grid(ctx)
  check(baseM,n,'baseM'); check(topM,n,'topM'); check(mask,n,'mask',true)
  positive(transitionM,'transitionM')
  const weight = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const q = mask[i], bias = Math.max(-1,Math.min(1,(topM[i]-baseM[i])/transitionM))
    weight[i] = clamp(q+2*q*(1-q)*bias)
  }
  return weight
}
/** Mix scalar data or interleaved linear RGB with the same single-channel weight. */
export function blendMask(ctx: Context, a: Float32Array, b: Float32Array, mask: Float32Array) {
  const {n} = grid(ctx), channels = a.length === n ? 1 : 3
  check(a,n*channels,'a'); check(b,n*channels,'b'); check(mask,n,'mask',true)
  const out = new Float32Array(n*channels)
  for (let i = 0,k = 0; i < n; i++) {
    const t = mask[i]
    for (let j = 0; j < channels; j++,k++) out[k] = (1-t)*a[k]+t*b[k]
  }
  return out
}
/** Add detail slopes in one tangent frame. Inputs and output are signed unit XYZ. */
export function blendNormals(ctx: Context, baseXYZ: Float32Array, detailXYZ: Float32Array, mask?: Float32Array) {
  const {n} = grid(ctx)
  if (mask) check(mask,n,'mask',true)
  for (const a of [baseXYZ,detailXYZ]) {
    check(a,3*n,'XYZ')
    for (let i = 0; i < a.length; i+=3) {
      if (a[i+2] < 1e-6 || Math.abs(a[i]**2+a[i+1]**2+a[i+2]**2-1) > .02)
        throw Error('Expected signed unit XYZ with positive Z')
    }
  }
  const out = new Float32Array(3*n)
  for (let i = 0,k = 0; i < n; i++,k+=3) {
    const t = (mask?.[i] ?? 1)/detailXYZ[k+2]
    const x = baseXYZ[k]/baseXYZ[k+2] + detailXYZ[k]*t
    const y = baseXYZ[k+1]/baseXYZ[k+2] + detailXYZ[k+1]*t
    const z = 1/Math.sqrt(x*x+y*y+1)
    out[k] = x*z; out[k+1] = y*z; out[k+2] = z
  }
  return out
}

type ThermalOptions = { steps?: number; talus?: number; rate?: number }
/** Symmetric 8-neighbour relaxation. Each pair exchanges excess height above
 * its angle of repose once. Limiting the rate keeps every update convex. */
export function thermalErode(ctx: Context, heightM: Float32Array, opt: ThermalOptions = {}) {
  const { w,h,n,dx,dy } = grid(ctx)
  check(heightM,n,'heightM')
  const { steps = 8, talus = .6, rate = .35 } = opt
  iterations(steps)
  range(talus,0,Infinity,'talus')
  range(rate,0,1,'rate')
  if (!rate) return heightM.slice()
  const bed = new Float64Array(heightM), delta = new Float64Array(n)
  const tx = dx*talus, ty = dy*talus, td = Math.hypot(tx,ty)
  function exchange(i: number,j: number,limit: number) {
    const diff = bed[i]-bed[j]
    if (Math.abs(diff) <= limit) return
    const flow = (diff > 0 ? diff-limit : diff+limit)*(rate/8)
    delta[i] -= flow
    delta[j] += flow
  }
  for (let t = 0; t < steps; t++) {
    delta.fill(0)
    for (let y = 0, i = 0; y < h; y++) {
      const down = (y+1)%h*w
      for (let x = 0; x < w; x++,i++) {
        const right = x+1 < w ? x+1 : 0
        exchange(i,x+1 < w ? i+1 : i-w+1,tx)
        exchange(i,down+x,ty)
        exchange(i,down+right,td)
        exchange(i,down+(x ? x-1 : w-1),td)
      }
    }
    for (let i = 0; i < n; i++) bed[i] += delta[i]
  }
  return new Float32Array(bed)
}

type HydraulicOptions = { steps?: number; rainM?: number; rate?: number; evaporation?: number }
/** Local rain, runoff and suspended sediment on a closed tile. Water follows
 * surface head. Grain capacity depends on discharge and slope. Deposit all
 * remaining sediment after the last step to conserve the solid volume. */
export function hydraulicErode(ctx: Context, heightM: Float32Array, opt: HydraulicOptions = {}) {
  const { w,h,n,dx,dy } = grid(ctx)
  check(heightM,n,'heightM')
  const { steps = 16, rainM = .0005, rate = .2, evaporation = .18 } = opt
  iterations(steps)
  range(rainM,0,Infinity,'rainM')
  range(rate,0,1,'rate')
  range(evaporation,0,1,'evaporation')
  if (!rate || !rainM) return heightM.slice()
  let bed = new Float64Array(heightM), nextBed = new Float64Array(n)
  let water = new Float64Array(n).fill(rainM), nextWater = new Float64Array(n)
  let load = new Float64Array(n), nextLoad = new Float64Array(n)
  const remain = 1-evaporation, stepM = .2*Math.min(dx,dy)
  for (let t = 0; t < steps; t++) {
    nextWater.fill(rainM)
    nextLoad.fill(0)
    for (let y = 0, i = 0; y < h; y++) {
      const up = (y+h-1)%h*w, down = (y+1)%h*w
      for (let x = 0; x < w; x++,i++) {
        const l = x ? i-1 : i+w-1, r = x+1<w ? i+1 : i-w+1, u = up+x, d = down+x
        const head = bed[i]+water[i]
        const sl = Math.max(0,head-(bed[l]+water[l]))/dx
        const sr = Math.max(0,head-(bed[r]+water[r]))/dx
        const su = Math.max(0,head-(bed[u]+water[u]))/dy
        const sd = Math.max(0,head-(bed[d]+water[d]))/dy
        const total = sl+sr+su+sd
        const flow = Math.min(.75*water[i],stepM*total)
        const capacity = flow*Math.min(1.5,Math.max(sl,sr,su,sd))
        const limit = .25*Math.max(0,bed[i]-Math.min(bed[l],bed[r],bed[u],bed[d]))
        const pickup = Math.min(limit,rate*(capacity-load[i]))
        nextBed[i] = bed[i]-pickup
        const mass = load[i]+pickup, transported = mass*(flow/water[i])
        nextWater[i] += (water[i]-flow)*remain
        nextLoad[i] += mass-transported
        if (!flow) continue
        const liquid = remain*flow/total, solid = transported/total
        nextWater[l] += sl*liquid; nextLoad[l] += sl*solid
        nextWater[r] += sr*liquid; nextLoad[r] += sr*solid
        nextWater[u] += su*liquid; nextLoad[u] += su*solid
        nextWater[d] += sd*liquid; nextLoad[d] += sd*solid
      }
    }
    ;[bed,nextBed] = [nextBed,bed]
    ;[water,nextWater] = [nextWater,water]
    ;[load,nextLoad] = [nextLoad,load]
  }
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = bed[i]+load[i]
  check(out,n,'eroded heightM')
  return out
}
