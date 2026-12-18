import { mount } from './assembly.js'
import { beam, box, curve, cylinder, roundedProfile, skin, vec } from './geometry.js'
import { addTo, hand, level, samples, sides, spline, stud, wing } from './aero.js'

const frontPath=[[0,.12,0,-169,0],[.12,.36,0,0,950]]
const rearPath=[[0,.34,0,0,-875]]
const slide=(path,across,up,depth,start=.4,end=.91)=>[...path,[start,end,across,up,depth]]
const frontSection=(index,ratio)=>{
  const bell=Math.exp(-((ratio-.67)**2)/.073),tip=ratio**6
  const depth=3068-107*ratio**1.8+39*bell
  const base=41+27*bell+17*tip
  const chord=[207,114,106,105][index]
  return [depth-[0,217,341,457][index],base+[0,17,37,62][index]+index*(18*bell+8*tip),chord,[13,16,20,25][index]+index*(9*bell+8*tip)]
}
function endplate(add,side) {
  const label=hand(side),across=side*967
  const rows=spline([[2405,105,347],[2417,87,365],[2470,78,361],[2590,61,344],[2690,52,322],[2780,49,284],[2860,47,219],[2932,46,139],[2967,49,89],[2970,54,66]],5)
  const carrier=slide(frontPath,side*175,0,0,.36,.67)
  const fence=add(`FW-fence-${label}`,'Swept front endplate',carrier)
  const edge=(depth,low,high)=>{
    const bend=height=>side*(965.5+Math.max(0,height-215)**2*.00052)
    const line=samples(10,fraction=>{const height=low+(high-low)*fraction;return [bend(height),height,depth]})
    return [...line,...line.slice().reverse().map(([lateral,height])=>[lateral+side*6.5,height,depth])]
  }
  mount(fence,skin(rows.map(row=>edge(...row))),'weave')
  mount(fence,curve(rows.map(([depth,low,high])=>[side*(968.75+Math.max(0,high-215)**2*.00052),high,depth]),3.25,50,10),'graphite')
  const dive=add(`FW-scroll-${label}`,'Outwash diveplane',slide(carrier,side*54,0,0,.68,1))
  mount(dive,skin(spline([[2425,189,12],[2500,160,25],[2620,136,28],[2745,129,22],[2838,140,6]],7).map(([depth,up,width])=>[[972.6,up],[972.6+width,up+width*.35],[972.6+width,up+width*.35+3],[972.6,up+6]].map(([lateral,height])=>[side*lateral,height,depth]))),'weave')
  for (const [index,depth] of [2893,2713,2614,2461].entries()) {
    const [leading,base,chord,rise]=frontSection(index,1)
    const height=base+(leading-depth)/chord*rise
    const bolt=add(`FW-tip-${label}-${index+1}`,'Endplate shoulder screw',slide(carrier,side*31,0,0,.68,1),[across+side*6.1,height,depth])
    stud(bolt,'x',5.6)
  }
}
export function frontWing(model) {
  const add=addTo(model,'front_wing'),planes=[]
  for (let index=0;index<4;index++) {
    const blade=add(`FW-plane-${index+1}`,index?`Front cascade flap ${index}`:'Front mainplane',slide(frontPath,0,0,-index*74,.7,1))
    planes.push(mount(blade,wing(965,64,ratio=>frontSection(index,ratio),index?'3412':'2410'),'weave'))
  }
  for (const side of sides) {
    endplate(add,side)
    const foot=side*52,depth=2942,low=level(planes[0],foot,depth),high=level(model.registry.get('nose').frame,foot,depth,false)
    const path=slide(frontPath,0,144,0,.42,.78)
    const pillar=add(`FW-pylon-${hand(side)}`,'Nose load pylon',path)
    mount(pillar,skin([[low+1.1,21,28],[low+6,16,30],[high-6,13,31],[high-.65,19,26]].map(([up,width,length])=>roundedProfile(width,length,5,foot,depth,3).map(([lateral,along])=>[lateral,up-(along-depth)*(up>high-1?.143:.055),along]))),'carbon')
    for (const [index,along] of [-8,8].entries()) {
      const bolt=add(`FW-pylon-lock-${hand(side)}-${index+1}`,'Pylon retaining pin',slide(path,side*41,0,0,.78,1),[foot+side*8.7,(low+high)/2,depth+along])
      stud(bolt,'x',3.8)
    }
  }
  for (let index=0;index<3;index++) for (const across of [-792,-352,352,792]) {
    const leading=frontSection(index+1,Math.abs(across)/965)[0]
    const ends=[leading+32,leading-19].map((depth,end)=>[across,level(planes[index+end],across,depth),depth])
    const id=`FW-gap-${index+1}-${hand(across)}${Math.abs(across)}`
    const removal=slide(frontPath,0,90+index*45,0,.39,.67)
    const bridge=add(id,'Machined slot-gap bridge',slide(removal,0,26,0,.68,.82))
    const [first,last]=ends
    const arc=[first,[across,first[1]+12,first[2]-7],[across,Math.max(first[1],last[1])+17,leading+8],[across,last[1]+9,last[2]+6],last].map(([lateral,up,depth])=>[lateral,up+4.94,depth])
    mount(bridge,curve(arc,2.35,22,12,[1,0,0]),'titanium')
    for (const [end,[lateral,up,depth]] of ends.entries()) {
      const path=slide(removal,0,0,end?-42:42,.83,1)
      const face=planes[index+end]
      const height=(offset,along)=>level(face,lateral+offset,depth+along)
      const normal=vec([height(-2,0)-height(2,0),4,height(0,-2)-height(0,2)]).normalize()
      const shoe=add(`${id}-foot-${end+1}`,'Separator bonded seat',path,[lateral,up,depth])
      shoe.quaternion.setFromUnitVectors(vec([0,1,0]),normal)
      mount(shoe,cylinder(4.4,2.3,'y',20,3.5),'titanium',[0,1.88,0])
      const bolt=add(`${id}-stud-${end+1}`,'Flush bridge rivet',slide(path,22,32,0,.82,1),[lateral+7.15,height(7.15,0)+1.54,depth])
      bolt.quaternion.copy(shoe.quaternion)
      stud(bolt,'y',2.85)
    }
  }
}

function finPlate(add,side) {
  const label=hand(side),carrier=slide(rearPath,side*179,0,0,.37,.68)
  const panel=add(`RW-end-${label}`,'Rear wing scrolled endplate',carrier)
  const stations=spline([[-2632,916,959],[-2618,863,996],[-2594,823,1009],[-2528,690,1011],[-2486,509,1005],[-2420,424,982],[-2300,414,947],[-2212,428,910],[-2192,485,875],[-2186,747,831]],4)
  mount(panel,skin(stations.map(([depth,low,high])=>roundedProfile(8,high-low,3.7,side*539.6,(low+high)/2,4).map(([lateral,up])=>[lateral,up,depth]))),'weave')
  mount(panel,curve(stations.map(([depth,low,high])=>[side*539.6,high-1,depth]),3.9,48,12),'graphite')
  for (let index=0;index<5;index++) {
    const vane=add(`RW-vane-${label}-${index+1}`,'Endplate louvre vane',slide(carrier,side*(30+index*9),0,0,.68,1))
    mount(vane,skin(spline([[-2460,3],[-2400,12],[-2310,15],[-2240,3]],5).map(([depth,width])=>{
      const height=650+index*29-(depth+2350)*.21
      return [[544,height],[544+width,height-5],[544+width,height-2],[544,height+5]].map(([across,up])=>[side*across,up,depth])
    })),'carbon')
  }
  for (const [index,[up,depth]] of [[495,-2280],[566,-2400],[835,-2275],[853,-2357],[978,-2582]].entries()) {
    const pin=add(`RW-fixing-${label}-${index+1}`,'Wing-tip countersunk retainer',slide(carrier,side*69,0,0,.7,1),[side*544.65,up,depth])
    stud(pin,'x',index===4?8:5)
  }
}
export function rearWing(model) {
  const add=addTo(model,'rear_wing_drs')
  const main=add('RW-main','Spoon rear mainplane',rearPath)
  const body=mount(main,wing(535,52,ratio=>[-2198,805+39*ratio**2,205,75-12*ratio**2],'3414'),'weave')
  const flap=add('RW-flap','Pivoting DRS flap',slide(rearPath,0,202,0,.69,1),[0,995,-2590])
  mount(flap,wing(535,50,ratio=>[166,-102+20*ratio**2,166,102-20*ratio**2],'2411'),'weave')
  mount(flap,cylinder(6.5,1070,'x',24),'titanium')
  model.bindings.push(kin=>{flap.rotation.x=kin.drsAngle})
  for (let index=0;index<2;index++) {
    const lower=add(`RW-beam-${index+1}`,'Diffuser beam wing',slide(rearPath,0,-(2-index)*84,0,.69,1))
    mount(lower,wing(535,38,ratio=>[-2217-index*128,484+index*60+17*ratio**2,115,44],'3414'),'weave')
  }
  for (const side of sides) {
    finPlate(add,side)
    const label=hand(side),path=slide(rearPath,side*145,0,0,.57,.74).concat([[.36,.55,0,86,0]])
    const strut=add(`RW-neck-${label}`,'Swan-neck suspension bracket',path)
    const across=side*87
    const end=level(body,across,-2252)
    mount(strut,curve([[across,459,-2141],[across,564,-2138],[across,721,-2129],[across,828,-2142],[across,872,-2172],[across,875,-2220],[across,end+17,-2252]],()=>roundedProfile(19,33,9,0,0,4),48,16,[1,0,0]),'weave')
    mount(strut,box(30,22,42,6), 'carbon',[across,end+12.55,-2252],[.32,0,0])
    mount(strut,box(21,18,35,4),'titanium',[across,459,-2141],[-.233,0,0])
    for (const [index,[height,depth]] of [[459,-2141],[489,-2140],[816,-2140],[858,-2158]].entries()) {
      const lock=add(`RW-neck-${label}-bolt-${index+1}`,'Support shoulder bolt',slide(path,side*45,0,0,.76,1),[across+side*(index?10.65:11.7),height,depth])
      stud(lock,'x',5.2)
    }
  }
  const high=level(body,0,-2284)
  const path=slide(rearPath,0,283,80,.4,.76)
  const pod=add('RW-actuator','DRS hydraulic fairing',path)
  mount(pod,skin(spline([[-2381,937,12,20],[-2360,942,19,27],[-2312,942,25,31],[-2270,934,26,35],[-2235,920,18,27],[-2217,908,5,9]],5).map(([depth,height,width,radius])=>roundedProfile(width*2,radius*2,radius*.52,0,height,5).map(([lateral,up])=>[lateral,up,depth]))),'weave')
  mount(pod,beam([0,high+8,-2284],[0,929,-2295],11),'carbon')
  mount(pod,box(38,10,24,4),'graphite',[0,high+6.28,-2284],[.311,0,0])
  const ram=add('RW-cylinder','DRS clevis and telescoping ram',slide(path,0,0,-145,.78,1))
  const tube=mount(ram,cylinder(2.7,1,'y',20,2.2),'titanium')
  const eye=mount(ram,cylinder(1.8,5,'z',18),'bronze')
  const base=vec([0,937,-2388])
  mount(ram,cylinder(3.1,7,'z',22),'bronze',[0,937,-2385.3])
  model.bindings.push(kin=>{
    const tip=vec(kin.drsLink),axis=vec([0,-Math.sin(kin.drsAngle),Math.cos(kin.drsAngle)])
    eye.position.copy(tip).addScaledVector(axis,3.45);eye.rotation.x=kin.drsAngle
    tip.addScaledVector(axis,5.5)
    const delta=tip.clone().sub(base),length=delta.length()
    tube.scale.y=length;tube.position.copy(base).lerp(tip,.5)
    tube.quaternion.setFromUnitVectors(vec([0,1,0]),delta.normalize())
  })
}
