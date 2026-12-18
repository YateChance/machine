import {createModel} from '../src/model.js'

const model=createModel()
const ids=pattern=>model.parts.filter(part=>pattern.test(part.id)).map(part=>part.id)
const hero={azimuth:33,elevation:16,ground:true,input:{doorOpen:.45,timeSec:420}}
const pair=(first,second)=>({panels:[{rect:[0,0,638,720],...first},{rect:[642,0,638,720],...second}]})
const macro=ids(/^(ring-|standoff|fan-|acorn|impeller|blade|hub|back$|ferrule|light|probe$)/)
const motor=ids(/^(stator|winding|bobbin|aux-fan|bearing|shaft-clip|endbell|rotor|motor-|grommet|fan-shaft|fan-feed|terminal|clip|heater-feed|limit)/)
const hinge=ids(/^(receiver|rocker|coupler|crank|main|joint|cam|roller|fulcrum|hook|latch-pin|spring|release)1$/)
const heat={instances:macro,azimuth:-22,elevation:9,center:[0,256,-151],span:411,input:{timeSec:412,mode:'bake'}}
const hub={instances:motor,azimuth:149,elevation:14,center:[55,258,-224],span:317,input:{timeSec:0}}
const spring={instances:hinge,azimuth:103,elevation:12,center:[276,57,152],span:161}
const exploded=(id,azimuth=34,elevation=18)=>({system:id,explode:1,azimuth,elevation})
export const shots=[
  ['01-hero',hero],
  ['02-thermal-lab',{commands:[['setLabView',true,false]]}],
  ['03-rear-service',{azimuth:145,elevation:17,excludeInstances:ids(/^(rear-cover|rear-bolt|roof|roof-bolt|moisture-shield|hatch1|grip1)/),input:{doorOpen:0}}],
  ['04-convection',pair(heat,hub)],
  ['05-hinge',{panels:[{...spring,rect:[0,0,1280,356],input:{doorOpen:0}},{...spring,rect:[0,364,1280,356],input:{doorOpen:1}}]}],
  ['06-extended',{azimuth:27,elevation:26,input:{doorOpen:1,rackSlide:1},ground:true}],
  ['07-release',{explode:.44,azimuth:41,elevation:23}],
  ['08-exploded',{explode:1,azimuth:50,elevation:21}],
  ['09-skin',pair(exploded('outer_chassis',40),exploded('insulation_blanket',38))],
  ['10-hot-side',pair(exploded('enameled_cavity',43),exploded('heating_elements',42))],
  ['11-air-path',pair(exploded('convection_drive',58),exploded('cooling_exhaust',26))],
  ['12-door-controls',pair(exploded('oven_door_hinges',-35),exploded('racks_controls',48))],
  ['13-section',{commands:[['setSection',{enabled:true,axis:'X',offset_mm:12,excludeFasteners:false}],['preview',{azimuth:70,elevation:16,target:[0,260,0],height:848},{doorOpen:0}]]}],
  ['14-workbench',{commands:[['setLabView',false,false],['setMode','quad'],['selectPart','baffle']]}]
]
export const closeups=[['hot',heat],['hub',hub],['spring',{...spring,input:{doorOpen:.56},span:211}],['air',{system:'cooling_exhaust',azimuth:20,elevation:33}],['clean',{commands:[['setProjection','glass']]}]]
