import { Group, Mesh } from 'three'
import { Machining, tube } from './features.js'
import { materialOf } from './materials.js'
import { palmPart, wristPart } from './palm.js'
import { digitPart } from './digits.js'
import { drivePart } from './drives.js'
import { tendonRoute } from '../kinematics/hand-solver.js'

const prototypes = new Map()
export function createPart(part, hand) {
  if (part.kind === 'tendon') {
    const group = new Group()
    const cord = new Mesh(tube(tendonRoute(hand.fingers[part.key]), 0.33, 70), materialOf('cord'))
    cord.userData.finish = 'cord'
    group.add(cord)
    return group
  }
  const signature = [part.kind, part.partNumber, part.side, part.explodeAxisLocal, part.lateral, part.station, part.span, part.key === 'th', part.key === 'cmc'].join('/')
  if (!prototypes.has(signature)) {
    const builder = new Machining()
    if (part.kind === 'screw' || part.category === 'drive' || ['cmcBase', 'cmcShaft', 'pinion', 'sector'].includes(part.kind)) drivePart(builder, part)
    else if (part.subassemblyId === 'wrist_mount') wristPart(builder, part)
    else if (part.subassemblyId === 'palm_chassis') palmPart(builder, part)
    else digitPart(builder, part)
    const prototype = builder.finish()
    const reduction = part.key === 'th' ? { motor: [0.67, 0.21], clamp: [0.62, 0.62], reducer: [0.65, 0.29], nut: [1, 0.62] }[part.kind] : part.key === 'cmc' && part.kind === 'motor' ? [0.83, 0.5] : null
    if (reduction) for (const mesh of prototype.children) mesh.geometry.scale(reduction[0], reduction[1], reduction[0])
    prototypes.set(signature, prototype)
  }
  return prototypes.get(signature).clone()
}

export function updateTendon(mesh, solution) {
  const geometry = tube(tendonRoute(solution), 0.33, 70)
  for (const attribute of ['position', 'normal']) {
    const stream = mesh.geometry.attributes[attribute]
    stream.array.set(geometry.attributes[attribute].array)
    stream.needsUpdate = true
  }
  mesh.geometry.computeBoundingSphere()
  mesh.geometry.computeBoundingBox()
  geometry.dispose()
}
