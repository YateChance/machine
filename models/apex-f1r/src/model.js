import { createAssembly,group,instanceDetails } from './assembly.js'
import { solveKinematics } from './kin.js'
import { wheels } from './wheels.js'
import { suspension } from './suspension.js'
import { chassis } from './chassis.js'
import { floor } from './floor.js'
import { power } from './power.js'
import { cooling } from './cooling.js'
import { frontWing,rearWing } from './wings.js'
import { bodywork } from './bodywork.js'
import { configureKit } from './kit.js'

export function createModel() {
  const assembly=createAssembly()
  const nominal=solveKinematics()
  chassis(assembly)
  floor(assembly)
  power(assembly)
  cooling(assembly)
  for (const state of nominal.corners) {
    const support=group(assembly.root,state.id,[0,360,state.axle],[0,state.side===1?0:Math.PI,0])
    const knuckle=wheels(assembly,state,support)
    suspension(assembly,state,support,knuckle)
  }
  frontWing(assembly);rearWing(assembly)
  bodywork(assembly)
  instanceDetails(assembly)
  assembly.update(nominal)
  configureKit(assembly)
  return assembly
}
export function exportAuditScene() {
  const model=createModel()
  return {...model,pose({input={},standalone=null,explode=0,kit=input.kit??0}={}) { model.update(solveKinematics(input),{standalone,explode,kit}) }}
}
