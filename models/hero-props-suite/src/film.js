import timeline from './timeline.json' with { type: 'json' }
import { ease } from './kin.js'

export { timeline }
export function filmPose(time) {
  const seconds = (time === 1 ? 0 : time) * (timeline.frames - 1) / timeline.fps
  const index = timeline.beats.findLastIndex(beat => beat.start <= seconds)
  const {id,start} = timeline.beats[index]
  const end = timeline.beats[index + 1]?.start ?? (timeline.frames - 1) / timeline.fps
  const phase = (seconds - start) / (end - start)
  const progress = ease(phase)
  if (id === 'pipe_manifold') return {
    id, input:{valveTurn: 465 * progress}, azimuth: -29 + 46 * phase, elevation: 20 + 8 * progress,
    target: [12,370 + 46 * progress,0], height: 815 - 163 * progress, fov: 28
  }
  if (id === 'treasure_chest') return {
    id, input:{chestLidAngle: 85 * ease(phase,.035,.83)}, azimuth: -33 + 41 * phase, elevation: 16 + 24 * progress,
    target: [0,264 + 95 * progress,9 - 98 * progress], height: 716 + 357 * progress, fov: 27
  }
  if (id === 'vending_machine') return {
    id, input:{}, azimuth: -32 + 24 * phase, elevation: 7 - 9 * phase,
    target: [-181 + 234 * progress,1599 - 68 * progress,339], height: 540 - 30 * progress, fov: 43
  }
  const sweep = index === 0 ? progress : -(1 - progress)
  return { id, input:{}, azimuth: 4.5 * sweep, elevation: 34.5 + 1.5 * Math.abs(sweep), zoom: 1 + .047 * Math.abs(sweep), fov: 18 }
}
