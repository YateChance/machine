import { group, machined, mount, step } from './assembly.js'
import { ensureOutwardWinding } from '../templates/kit/hs/normals.js'
import { box, cylinder, curve, loop, ring, roundedProfile, route, skin, turn } from './geometry.js'
import { addTo, samples, stud } from './aero.js'

const boltPattern=loop(10,(index,angle)=>[106*Math.cos(angle),106*Math.sin(angle)])
const cache = new Map()
function wheelStock(width,center) {
  if (cache.has(width)) return cache.get(width)
  const half=width/2
  const shoulder=[[0,360],[.32,359.8],[.62,358.4],[.75,356.2],[.82,352.8],[.877,346],[.93,334],[.964,318],[.987,297],[1,277],[.991,263],[.973,249],[.945,243],[.938,234],[.91,229.2]]
  const carcass=turn([...shoulder.slice(1).reverse().map(([fraction,radius])=>[center-fraction*half,radius]),...shoulder.map(([fraction,radius])=>[center+fraction*half,radius])],'x',112)
  const lip=half*.91,face=center+lip
  const barrel=turn([[-lip,216],[-lip,225],[-lip+2,228.5],[-lip+10,228.5],[-lip+14,225],[lip-22,224],[lip-16,228],[lip-2,228.5],[lip,227],[lip,217],[lip-5,215],[lip-14,215],[lip-22,209],[-lip+16,209],[-lip+22,214]].map(([along,radius])=>[center+along,radius]),'x',96)
  const spoke=skin([[62,175,33,29,0],[77,182,30,24,1],[103,196,27,17,3],[149,face-54,25,15,9],[183,face-34,25,19,11],[204,face-30,29,32,12],[212,face-30,33,39,12]].map(([radius,offset,depth,span,skew])=>roundedProfile(depth,span,4,offset,skew,2).map(([across,lateral])=>[across,radius,lateral])))
  const branch=skin([[121,face-60,6],[137,face-57,-2],[163,face-45,-12],[188,face-33,-23],[211,face-31,-29]].map(([radius,offset,skew])=>roundedProfile(19,10,4,offset,skew,3).map(([across,lateral])=>[across,radius,lateral])))
  const parts={carcass,barrel,spoke,branch,lip,face}
  cache.set(width,parts)
  return parts
}
function makeWheel(assemble,state,rotating) {
  const {id,side,front,width,center}=state
  const system='wheel_hubs_base'
  const {carcass,barrel,spoke,branch,face}=wheelStock(width,center)
  const add=(suffix,name,path,blockedBy=[])=>assemble.part(rotating,system,`${id}-${suffix}`,name,path,[0,0,0],[0,0,0],{code:`${front?'F':'R'}-${suffix}`,blockedBy})
  const rubber=add('slick','Slick casing',step(1260,0,0,.07,.60),[`${id}-lock`])
  mount(rubber,carcass,'rubber')
  const outer=center+width*.5
  mount(rubber,turn([[outer-4.1,289],[outer-1,289.5],[outer-1.42,292.6],[outer-4.7,293]],'x',144),'pinstripe')
  for (const sign of [-1,1]) {
    for (const [fraction,radius,thick] of [[.974,312,1.45],[.998,274,1.2],[.988,262,.95],[.953,246,1.1]]) {
      const axial=center+sign*fraction*width/2
      mount(rubber,turn([[axial-sign*2,radius-thick],[axial+sign*.65,radius-thick*.5],[axial+sign*.7,radius+thick*.5],[axial-sign*2,radius+thick]],'x',96),'rubberRib')
    }
  }
  const wheel=add('rim','Forged ten-spoke wheel',step(810,0,0,.07,.56),[`${id}-lock`])
  mount(wheel,barrel,'gunmetal')
  mount(wheel,machined('driveFlange'),'gunmetal',[170.5,0,0])
  mount(wheel,ring(217,213,5,'x',96,1.2),'titanium',[face-4,0,0])
  mount(wheel,ring(212,208.8,3,'x',96,.8),'graphite',[face-16,0,0])
  mount(wheel,ring(64,43,7,'x',64,2),'graphite',[189,0,0])
  loop(10,(index,angle)=>{
    mount(wheel,spoke,'gunmetal',[0,0,0],[angle+Math.PI/10,0,0])
    mount(wheel,branch,'gunmetal',[0,0,0],[angle+Math.PI/10,0,0])
    mount(wheel,cylinder(5,5,'x',6),'titanium',[193,55*Math.cos(angle),55*Math.sin(angle)],[angle,0,0])
  })
  const nut=add('lock','Captive centre lock',step(955,0,0,0,.48))
  const anodic=side>0?'lockRed':'lockBlue'
  mount(nut,ring(49,38.35,7,'x',60,1.5),anodic,[196.5,0,0])
  mount(nut,ring(48,39.6,24,'x',12,1.9),anodic,[212,0,0])
  mount(nut,ring(40,29,5,'x',48,1.3),anodic,[226.5,0,0])
  mount(nut,ring(29,22,3,'x',48,.6),'steel',[225.5,0,0])
  mount(nut,cylinder(22,4,'x',36),'black',[224.5,0,0])
  mount(nut,ring(17,11,4,'x',12,.5),'titanium',[227,0,0])
  loop(12,(index,angle)=>mount(nut,box(13,6,7,1),'steel',[209,47.5*Math.cos(angle),47.5*Math.sin(angle)],[angle,0,0]))
  const accessory=addTo(assemble,'wheels_finish',rotating)
  const leave=(travel,from=.69)=>[[.256,.648,810,0,0],[from,1,travel,0,0]]
  for(let index=0;index<5;index++) {
    const angle=3.141593+(index-2)*.086
    const weight=accessory(`${id}-trim-${index+1}`,'Wheel balance segment',leave(138+index*27))
    mount(weight,skin(samples(5,ratio=>{
      const yaw=angle+(ratio-.5)*.071
      return [[face-12,208.5],[face-12,212.25],[face-6,212.25],[face-6,208.5]].map(([lateral,radius])=>[lateral,radius*Math.cos(yaw),radius*Math.sin(yaw)])
    })),'steel')
  }
  const valve=accessory(`${id}-valve`,'Recessed inflation valve',leave(127),[face-8,201,0])
  mount(valve,cylinder(3.8,22,'y',16),'titanium')
  mount(valve,ring(5,3.8,5,'y',6,.6),'bronze',[0,8,0])
  const cap=accessory(`${id}-valve-cap`,'Valve dust cap',leave(190),[face-8,184.8,0])
  mount(cap,cylinder(5,9,'y',12),'graphite')
}

function makeBrake(assemble,state,knuckle,rotating) {
  const {id}=state
  const system='brakes_uprights'
  const add=(parent,suffix,name,path,blockedBy=[])=>assemble.part(parent,system,`${id}-${suffix}`,name,path,[0,0,0],[0,0,0],{blockedBy})
  const carrier=add(knuckle,'upright','Pocketed titanium upright',step(165,0,0,.52,1),[`${id}-axle`])
  mount(carrier,machined('carrier'),'titanium',[30,0,0])
  mount(carrier,ring(50,38.35,3,'x',64,.8),'steel',[45.5,0,0])
  mount(carrier,ring(52,38.35,2,'x',64,.6),'steel',[15,0,0])
  const shaft=add(rotating,'axle','Splined stub axle',step(702,0,0,.19,.73),[`${id}-rim`])
  const journal=mount(shaft,ring(38,25,207,'x',64,1),'titanium',[117,0,0])
  journal.userData.turning={axis:'x',outer:38}
  assemble.coaxialInsertPairs.push({host:`${id}-upright`,pin:`${id}-axle`,boreRadius:38.35,pinRadius:38,insertionDepth:34,axisLocal:[1,0,0],withdrawalSign:1})
  mount(shaft,ring(47,38,6,'x',64,1),'gold',[113,0,0])
  loop(24,(index,angle)=>mount(shaft,box(31,4.6,4,1),'steel',[135,39*Math.cos(angle),39*Math.sin(angle)],[angle,0,0]))
  const ids=boltPattern.map((offset,index)=>`${id}-bobbin-${index+1}`)
  const rotor=add(rotating,'rotor','Ventilated carbon ceramic rotor',step(520,0,0,.39,.88),ids)
  mount(rotor,machined('rotor'),'ceramic',[84,0,0])
  const bell=add(rotating,'bell','Floating rotor bell',step(425,0,0,.42,.91),[`${id}-rotor`])
  mount(bell,machined('bell'),'bronze',[58.5,0,0])
  boltPattern.forEach(([height,depth],index)=>{
    const pin=add(rotating,`bobbin-${index+1}`,'Floating bobbin',step(612,0,0,.33,.83),[`${id}-rim`])
    mount(pin,cylinder(6,50,'x',16),'steel',[75.2,height,depth])
    mount(pin,ring(8.5,3.4,3.5,'x',20,.7),'titanium',[102,height,depth])
    mount(pin,cylinder(3.5,2,'x',6),'black',[101.5,height,depth])
  })
  const release=[[.28,.5,0,-38,-188],[.5,.89,242,0,0]]
  const clamp=add(knuckle,'caliper','Six-piston monobloc caliper',release,[`${id}-rim`])
  const shell=[[-73,110],[-51,117],[-18,119],[22,117],[48,109],[66,102],[80,111],[82,138],[68,162],[33,176],[-4,181],[-47,175],[-79,153],[-89,131]]
  const body=group(clamp,'Caliper bridge',[0,0,0],[-.36,0,0])
  const cheek=skin([0,18].map(across=>shell.map(([height,depth])=>[across,height,-depth])))
  mount(body,cheek,'caliper',[48,0,0]);mount(body,cheek,'caliper',[102,0,0])
  mount(body,box(2.5,24,106,1),'titanium',[48.45,-22,-96])
  for (const height of [-52,0,52]) {
    const depth=-Math.sqrt(175**2-height**2)
    mount(body,box(56,20,15,3),'caliper',[84,height,depth],[Math.asin(height/175),0,0])
    for (const face of [43.6,124.4]) {
      const radius=height===0?20:17.8
      mount(body,cylinder(radius,9,'x',32),'bronze',[face,height,depth+28])
      mount(body,ring(radius-2,radius-4,11,'x',32,.5),'gold',[face,height,depth+28])
      mount(body,cylinder(radius-5,11,'x',32),'graphite',[face,height,depth+28])
    }
    mount(body,cylinder(height?20.5:22.8,12,'x',32,18.4),'caliper',[126.4,height,depth+28])
    mount(body,cylinder(13,1.4,'x',28),'caliper',[132.7,height,depth+28])
  }
  for (let index=-4;index<=4;index++) mount(body,box(58,4,10,1.5),'caliper',[84,index*13,-180+index*index*.49],[index*.067,0,0])
  for (const sign of [-1,1]) mount(body,cylinder(7,7,'x',6),'steel',[122,sign*66,-133])
  const line=add(knuckle,'brake-line','Braided brake transfer line',[...release,[.53,.86,45,15,0]],[`${id}-caliper`])
  line.rotation.x=-.36
  mount(line,route([[134,12,-146],[1,0,0]],[[134,55,-139],[1,0,0]],[],2.5,25),'hose')
  for (const [height,depth] of [[12,-146],[55,-139]]) mount(line,cylinder(5.5,8,'x',6),'gold',[138,height,depth])
  const scoop=add(knuckle,'duct','Hollow brake cooling scoop',[[.54,1,112,0,62]])
  const ductEnd=(depth,across,width,height,radius)=>roundedProfile(width,height,radius,across,13,4).map(([lateral,up])=>[lateral,up,depth])
  const ductSections=[[57,3,25,54,8],[99,-4,36,74,12],[142,-18,62,96,15],[159,-20,66,104,18]]
  mount(scoop,skin([...ductSections.map(spec=>ductEnd(...spec)),...ductSections.slice().reverse().map(([depth,across,width,height,radius])=>ductEnd(depth,across,width-6,height-6,radius-3))],true),'carbon')
  mount(scoop,box(6,27,26,2),'steel',[12.5,12,67])
  if (state.side<0) for (const piece of [carrier,clamp,line,scoop]) {
    piece.traverse(node=>{
      node.position.z=-node.position.z
      node.rotation.x=-node.rotation.x;node.rotation.y=-node.rotation.y
      if (node.isMesh) node.geometry=ensureOutwardWinding(node.geometry.clone().scale(1,1,-1))
    })
    const record=assemble.registry.get(piece.parent.name)
    record.path=record.path.map(([start,end,across,up,depth])=>[start,end,across,up,-depth])
  }
}

export function wheels(assemble,state,support) {
  const knuckle=group(support,`${state.id} kingpin`)
  const rotating=group(knuckle,`${state.id} wheel spin`)
  makeWheel(assemble,state,rotating)
  makeBrake(assemble,state,knuckle,rotating)
  if (state.front) {
    const add=addTo(assemble,'wheels_finish',knuckle),label=state.id
    const path=[[0,.068,-94,14,0],[.068,.2,0,462,0],[.23,.63,559,0,0]]
    const blade=add(`${label}-wake`,'Over-wheel wake deflector',path)
    mount(blade,skin(samples(51,ratio=>{
      const angle=(ratio-.5)*1.44+.07,breadth=49+28*Math.sin(Math.PI*ratio)
      return [[-51,367],[-53,398],[-44,401],[-38,384],[breadth,383],[breadth+2,378],[-37,377]].map(([across,radius])=>[across,radius*Math.cos(angle),radius*Math.sin(angle)*state.side])
    })),'weave')
    const support=add(`${label}-wake-stay`,'Deflector upright bracket',[...path,[.65,.92,0,-105,0]])
    mount(support,curve([[11.8,144,-12*state.side],[-28,179,-39*state.side],[-47,236,-56*state.side],[-47,315,-53*state.side],[-47,360,-53*state.side]],()=>roundedProfile(10,25,4.5),30,12,[1,0,0]),'carbon')
    for (const [index,up] of [276,314].entries()) {
      const part=add(`${label}-wake-lock-${index+1}`,'Deflector clamp screw',[...path,[.65,.92,-52,-105,0]],[-(index?53.95:55),up,-54*state.side])
      stud(part,'x',4.8)
    }
  }
  assemble.bindings.push(kin=>{
    const pose=kin.corners.find(item=>item.id===state.id)
    knuckle.position.set(pose.hub,pose.jump,0);knuckle.rotation.y=pose.yaw
    rotating.rotation.x=pose.spin
  })
  return knuckle
}
