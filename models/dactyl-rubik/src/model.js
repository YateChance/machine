import { Registry, digits } from './spec/bom-schema.js'
import { AssemblyState } from './assembly/state-machine.js'
import { makeMaterials } from './cad/materials.js'
import { buildDrum, buildMount } from './cad/drum.js'
import { buildPalm, buildWrist } from './cad/palm.js'
import { buildFinger } from './cad/fingers.js'
import { buildRubik } from './cad/rubik.js'
import { MotionStudy } from './kinematics/study.js'
import { Vector3 } from 'three'
import { cubeDistance, padRadius } from './kinematics/solver.js'
import { mechanicalAudit } from './kinematics/mechanics.js'

export function createModel(textures) {
  const bom = new Registry(), mat = makeMaterials(textures)
  buildMount(bom,mat)
  const drum = buildDrum(bom,mat)
  const wrist = buildWrist(bom,mat)
  const palm = buildPalm(bom,mat,wrist.hand)
  const fingers = digits.map((key,index)=>buildFinger(bom,mat,wrist.hand,index))
  const cube = buildRubik(bom,mat,wrist.hand)
  bom.finalize()
  const state = new AssemblyState(bom)
  const model = {bom,mat,drum,wrist,palm,fingers,cube,state}
  const mechanics = mechanicalAudit(wrist,fingers)
  model.study = new MotionStudy(model)
  model.diagnostics = () => {
    bom.root.updateMatrixWorld(true)
    let hasNaNMatrix = false, triangles = 0
    bom.root.traverse(item=>{
      if (!item.matrixWorld.elements.every(Number.isFinite)) hasNaNMatrix = true
      if(item.isMesh) triangles += (item.geometry.index || item.geometry.attributes.position).count / 3
    })
    const distance = cubeDistance(cube)
    const tipClearances_mm = fingers.map((finger,index)=>distance(new Vector3().setFromMatrixPosition(finger.pad.socket.matrixWorld))-padRadius(index))
    const maxLinkagePinError_mm = Math.max(...fingers.flatMap(finger=>finger.bars.map(bar=>bar.error())))
    return {...mechanics(),hasNaNMatrix, maxLinkagePinError_mm, tipClearances_mm, dagIsAcyclic:bom.order.length===bom.parts.size,
      brokenChains:state.broken(),triangleCount:triangles}
  }
  return model
}
