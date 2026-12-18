import { Box3, Group, Vector3 } from 'three'
import { solveKinematics, smooth, clamp } from './kin.js'
import { createFactory, sample } from './geometry.js'
import { buildRotor } from './parts/rotor.js'
import { buildControls } from './parts/controls.js'
import { buildGearbox } from './parts/gearbox.js'
import { buildEngine } from './parts/engine.js'
import { buildTail } from './parts/tail.js'
import { buildSkids } from './parts/skids.js'
import { buildAirframe } from './parts/airframe.js'
import { buildCowlings } from './parts/cowlings.js'
import { buildInterior } from './parts/interior.js'
import profile from '../profiles/aircraft-rotorcraft.json' with {type:'json'}

export const systems = [
  {id:'main_rotor_hub',code:'MR',name:'主旋翼与桨毂',en:'Main rotor',policy:'rotor',travel:[.09,.3,0,3360,0]},
  {id:'swashplate_controls',code:'SC',name:'倾斜盘与操纵',en:'Flight controls',policy:'swashplate',travel:[.18,.36,0,1810,0]},
  {id:'main_gearbox',code:'GB',name:'行星主减速器',en:'Main gearbox',travel:[.26,.43,0,690,0]},
  {id:'turboshaft_engine',code:'EN',name:'自由涡轮涡轴',en:'Turboshaft',travel:[.1,.3,-1530,0,0],lift:[.03,.095,0,231,0]},
  {id:'tail_drive_rotor',code:'TR',name:'尾传动与尾桨',en:'Tail drive',travel:[.11,.32,1920,0,0]},
  {id:'landing_skids_fuel',code:'LG',name:'滑撬与供能',en:'Skids & fuel',travel:[.18,.42,0,-1050,0]},
  {id:'airframe_keel',code:'AF',name:'龙骨与尾梁',en:'Airframe',policy:'fuselage',travel:[.2,.4,0,0,0]},
  {id:'fuselage_cowlings',code:'FC',name:'蒙皮与舱门',en:'Airframe skin',policy:'fuselage',travel:[0,.18,0,0,0]},
  {id:'cockpit_interior',code:'CI',name:'座舱与航电',en:'Flight deck',travel:[.2,.32,0,0,0]}
]
export const reserved = []
export const resolvedProfile = structuredClone(profile)
for (const system of systems) if (system.policy) {
  const policies = resolvedProfile.spatialAudit.subassemblyOverrides
  policies[system.id] = {...policies[system.policy]}
}
resolvedProfile.defaultTraits = [...profile.defaultTraits,'sheet-metal-enclosure','electronics-harness']
resolvedProfile.visualPolicy.defaultTheme = 'dark_lab'
resolvedProfile.visualPolicy.foregroundMaskMode = 'id_mask_or_none'
const densities = {pearl:1.56,carbon:1.6,titanium:4.43,gold:1.83,rubber:1.2,steel:7.8,heat:4.5,alloy:2.7,glazing:1.19,leather:.19,webbing:1.1}

function measure(part) {
  const box = new Box3(), first = new Vector3(), second = new Vector3(), third = new Vector3()
  let volume = 0
  for (const mesh of part.frame.children) {
    mesh.updateMatrix()
    const points = mesh.geometry.attributes.position
    let signed = 0
    for (let index=0;index<points.count;index+=3) {
      first.fromBufferAttribute(points,index).applyMatrix4(mesh.matrix)
      second.fromBufferAttribute(points,index+1).applyMatrix4(mesh.matrix)
      third.fromBufferAttribute(points,index+2).applyMatrix4(mesh.matrix)
      box.expandByPoint(first).expandByPoint(second).expandByPoint(third)
      signed += first.dot(second.cross(third))/6
    }
    volume += Math.abs(signed)
  }
  part.dimensionsMm = box.getSize(new Vector3()).toArray().map(value=>+value.toFixed(2))
  part.massKg = +(volume*(densities[part.material]??2.7)*1e-6).toFixed(4)
  part.source = '概念估算 · 局部包围盒 / 网格体积与名义密度'
}

function offset(target,[begin,end,horizontal,height,depth],factor) {
  const amount = smooth((factor-begin)/(end-begin))
  target.x += horizontal*amount
  target.y += height*amount
  target.z += depth*amount
}

export function createModel(materials) {
  const root = new Group(), parts = [], registry = new Map(), coaxialInsertPairs = []
  const model = {root,parts,registry,coaxialInsertPairs,unitToMm:1,systems,reserved,externalSubassemblies:[]}
  root.name = 'AERO-H400'
  const factory = createFactory(model,materials)
  for (const build of [buildRotor,buildControls,buildGearbox,buildEngine,buildTail,buildSkids,buildAirframe,buildCowlings,buildInterior]) build(model,factory)
  for (const part of parts) {
    const system = systems.find(item=>item.id===part.subassemblyId)
    part.spatialAudit = {...resolvedProfile.spatialAudit.subassemblyOverrides[system.id],...part.spatialAudit}
    part.travel ??= system.travel
    part.lift = system.lift
    part.globalPath ??= [part.lift,part.travel,...part.path].filter(Boolean).map(([begin,end,...delta])=>[.32+.68*begin,.32+.68*end,...delta])
    if (part.id.startsWith('sill-')) part.globalPath = [[.145,.207,Math.sign(part.pose.position[0])*2060,0,0]]
    measure(part)
  }
  model.update = (state, {standalone = null, explode = 0, local = null, hidden = [], removed = [], stripShell = false} = {})=>{
    const factor = clamp(explode)
    for (const part of parts) {
      const {object,frame,pose,subassemblyId} = part
      const follow = part.followId && standalone!==subassemblyId && local!==subassemblyId ? registry.get(part.followId) : null
      const current = sample(follow ? follow.pose : pose,state)
      frame.position.fromArray(current.position)
      frame.quaternion.fromArray(current.quaternion)
      object.visible = (!standalone || standalone===subassemblyId) && !(stripShell && !standalone && part.removableCover) && !hidden.includes(part.id) && !hidden.includes(subassemblyId) && !removed.includes(part.id)
      object.position.set(0,0,0)
      if (factor && (!local || local===(follow||part).subassemblyId)) {
        const path = standalone || local ? (follow||part).path : part.globalPath
        for (const segment of path) offset(object.position,segment,factor)
      }
    }
    root.updateMatrixWorld(true)
    model.kin = state
  }
  model.pose = ({input = {}, ...options} = {})=>model.update(solveKinematics(input),options)
  model.pose()
  return model
}

export const exportAuditScene = ()=>createModel()
