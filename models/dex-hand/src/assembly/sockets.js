import { Matrix4, Vector3, Quaternion } from 'three'
import { GEAR, TRACKS, LEAD } from '../spec/dimensions.js'

const translation = (...coords) => new Matrix4().makeTranslation(...coords)
const aboutX = angle => new Matrix4().makeRotationX(angle)
const aboutY = angle => new Matrix4().makeRotationY(angle)
const local = (frame, point, lateral, rotation) => frame.clone().multiply(translation(lateral, point.y, point.z)).multiply(aboutX(rotation))
const tilt = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...GEAR.axis).normalize()))
const gearFrame = translation(...GEAR.center).multiply(tilt)
const pinionFrame = gearFrame.clone().multiply(translation(-(GEAR.sector + GEAR.pinion) * GEAR.module / 2, 0, 0))

function driveFrame(part, hand) {
  const solution = hand.fingers[part.key]
  if (part.key === 'cmc') return translation(...new Vector3().setFromMatrixPosition(pinionFrame).toArray()).multiply(aboutX(Math.PI + 0.15))
  if (part.key === 'th') return solution.frame.clone().multiply(aboutX(solution.angles[0] + Math.PI))
  return solution.frame
}

export function socketOf(part, hand) {
  const { kind, key, station, lateral = 0, socket } = part
  let matrix = translation(...part.position_mm)
  let baseFrame = new Matrix4()
  let axisFrame = baseFrame
  if (socket.startsWith('finger:')) {
    const solution = hand.fingers[key]
    const { frame, angles, joints, links } = solution
    baseFrame = frame
    axisFrame = frame.clone().multiply(aboutX(angles[station]))
    if (kind === 'link' || kind === 'linkPin') {
      const link = links[station]
      matrix = local(frame, part.endpoint ? link.end : link.start, lateral, link.rotation)
    } else if (kind === 'tendon' || kind === 'saddle') matrix = frame.clone()
    else matrix = local(frame, joints[station], lateral, kind === 'pulley' ? angles[station] / 2 : angles[station])
  } else if (socket.startsWith('drive:')) {
    const value = hand.fingers[key]
    baseFrame = driveFrame(part, hand)
    axisFrame = baseFrame
    const spin = key === 'cmc' ? hand.pinion : value.spin
    const extension = key === 'cmc' ? -spin * LEAD / (2 * Math.PI) : value.travel
    const stations = key === 'th' ? { motor: -31, reducer: -27.7, spindle: -17.1, clamp: -31, screw: -31, nut: -25 + extension } :
      { motor: key === 'cmc' ? -39.5 : -45.5, reducer: -31, spindle: -15, clamp: key === 'cmc' ? -39 : -44, screw: key === 'cmc' ? -39 : -44, nut: -25 + extension }
    matrix = baseFrame.clone().multiply(translation(0, stations[kind], kind === 'screw' ? (key === 'th' ? -4.5 : -7.2) : 0))
    if (kind === 'spindle') matrix.multiply(aboutY(spin))
  } else if (socket === 'pinion') matrix = pinionFrame.clone().multiply(aboutY(-hand.pinion + Math.PI / GEAR.pinion))
  else if (socket === 'sector') matrix = gearFrame.clone().multiply(aboutY(-hand.opposition))
  else if (part.instanceId.startsWith('th_cmc_')) matrix = gearFrame.clone().multiply(translation(0, part.position_mm[1] - GEAR.center[1], 0))
  if (part.category === 'gear' || part.instanceId.startsWith('th_cmc_')) axisFrame = gearFrame
  const position = new Vector3().setFromMatrixPosition(matrix)
  const quaternion = new Quaternion().setFromRotationMatrix(matrix)
  return { matrix, position, quaternion, baseFrame, axisFrame }
}

export function measureLinkages(nodes, hand, installed) {
  let worst = 0
  for (const solution of Object.values(hand.fingers)) {
    const prefix = solution.finger.key
    for (const [index, name] of ['push_rod', 'coupler1_rod', 'coupler2_rod'].entries()) {
      const link = solution.links[index]
      if (!link.engaged || !installed(`${prefix}_${name}`)) continue
      const node = nodes.get(`${prefix}_${name}`)
      const hole = new Vector3(0, node.part.span, 0).applyMatrix4(node.socket.matrix)
      const start = new Vector3(TRACKS[index], link.start.y, link.start.z).applyMatrix4(solution.frame)
      worst = Math.max(worst, hole.distanceTo(link.endWorld), node.socket.position.distanceTo(start), link.error)
    }
  }
  return worst
}
