import { Curve, CurvePath, LineCurve3, Vector3 } from 'three'
import { node, digits, fingerNames } from '../spec/bom-schema.js'
import { circleIntersection, fingerData, flexDigit, solveDigit } from '../kinematics/solver.js'
import { bearing, box, cable, cylinder, ellipsoid, plate, ring, socketHead, tau, torus, updateCable, X, Y, Z } from './parts-factory.js'

const grooveRadius = 3.8+.55
const tangent = (center,angle,shift=0) => new Vector3(
  center.x+grooveRadius*Math.sin(angle)+shift*Math.cos(angle),
  center.y-grooveRadius*Math.cos(angle)+shift*Math.sin(angle),0)

class PulleyArc extends Curve {
  constructor(center,start,end) {
    super()
    this.center=center
    this.start=start
    this.angle=end-start
  }
  getPoint(fraction) { return tangent(this.center,this.start+fraction*this.angle) }
  getPointAt(fraction) { return this.getPoint(fraction) }
  getLength() { return grooveRadius*this.angle }
}

function wrapTendon(line,planar,theta) {
  const path = new CurvePath(), stations = [0]
  let angle = 0, incoming = -.24
  let tail = tangent(planar[0],incoming,-9)
  const append = (curve,steps) => {
    path.add(curve)
    const start = stations.at(-1)
    for (let step=1;step<=steps;step++) stations.push(start+curve.getLength()*step/steps)
  }
  for (const [number,bend] of theta.entries()) {
    angle += bend
    const arc = new PulleyArc(planar[number],incoming,angle)
    append(new LineCurve3(tail,arc.getPoint(0)),1)
    append(arc,10)
    tail = arc.getPoint(1)
    incoming = angle
  }
  append(new LineCurve3(tail,tangent(planar[3],angle,-5)),1)
  line.geometry.parameters.path = path
  updateCable(line,null,stations)
}

function buildJoint(add,mat,pivot,number,length,size,mirror) {
  const key = ['mcp','pip','dip'][number], tag = key.toUpperCase(), suffix = key+'_'
  const opts = {segment:number,stage:3}
  const radius = (7.8-number*.7)*size, width = 6.75*size
  const body = add(pivot,suffix+'body',['FG-'+tag+'-'+length,['近节镂空指骨','中节镂空指骨','远节传感骨架'][number],tag+' housing','housing','carbon',[length,15,16],+(length*.21).toFixed(2)],
    [0,0,0],{...opts,stage:2,axis:X,travel:5,critical:true,requires:[suffix+'pin',suffix+'bearing_L',suffix+'bearing_R',suffix+'pulley']})
  const end = number===2 ? length-6.1 : length-5.6
  const shoulder = number===2 ? .54:.75
  const outline = [[-radius,-radius*.44],[-radius*.54,-radius],[6,-radius],[end,-radius*shoulder],[end+2,0],[end,radius*shoulder],[5,radius],[-radius*.55,radius],[-radius,radius*.44]]
  const bores = [[0,0,number===2?4.35:4.95]]
  if(length>21) bores.push([[6,-1.8],[end-1,-1.42],[end-1,1.42],[6,1.8]])
  const ears = [], races = []
  for (const side of [1,-1]) {
    plate(body.object,outline,bores,2.55,3.8,.39,mat.carbon,[0,0,side*(width-1.28)])
    const rib = width*.86-1
    box(body.object,[end-4,4.4,rib],1.35,mat.carbon,[(end+5.8)/2,-radius*.69,side*(1+rib/2)])
    if(number<2) {
      ears.push(plate(body.object,[[length-12,-4.9],[length+3,-4.3],[length+5,0],[length+3,4.3],[length-12,4.9]],[[length,0,2.35]],1.55,2,.26,mat.dark,[0,0,side*2.5]))
    }
  }
  box(body.object,[Math.max(6,end-6),3.25,width*1.54],1.38,mat.rubber,[(end+6)/2,radius*(number===2 ? .56:.71),0])
  const lower = width+((mirror?number>0:number<2) ? 2.18:.76), upper = width+((mirror?number<2:number>0) ? 2.18:.76)
  const clip = add(pivot,suffix+'clip',['FG-CL','E 型开口卡簧','E-clip','clip','spring',[5.6,5.6,.54],.12],[0,0,-lower],
    {...opts,axis:[0,0,-1],travel:35,window:[.415,.51],host:suffix+'pin'})
  torus(clip.object,2.67,.38,mat.spring,undefined,Z,5.16)
  for (const angle of [0,Math.PI,5.16]) box(clip.object,[1.45,.82,.56],.15,mat.spring,[2.2*Math.cos(angle),2.2*Math.sin(angle),0]).rotation.z=angle
  const pin = add(pivot,suffix+'pin',['FG-P'+number,tag+' 精密销轴','Clevis pin','pin','steel',[4,4,lower+upper+1],1.5],[0,0,0],
    {...opts,axis:Z,travel:33,window:[.475,.64],host:suffix+'body',requires:[suffix+'clip'],mate:'Revolute',critical:true})
  const shaft = cylinder(pin.object,1.98,lower+upper+.65,mat.steel,[0,0,(upper-lower-.65)/2])
  socketHead(pin.object,number===2?2.32:2.71,2,mat.silver,mat.inset,[0,0,upper+.64])
  for(const side of [-1,1]) {
    const race = add(pivot,suffix+'bearing_'+(side>0?'R':'L'),['FG-B'+number,tag+' 法兰轴承 '+(side>0?'R':'L'),'Flanged bearing','bearing','steel',[8.8,8.8,2.6],1.2],[0,0,side*(width-1.18)],
      {...opts,axis:[0,0,side],travel:side>0 ? 16:20,host:suffix+'body',requires:[suffix+'pin'],mate:'Concentric',window:[.49,.65]})
    races.push(bearing(race.object,number===2?3.9:4.45,2.02,2.6,mat,undefined,[0,0,side]))
  }
  const pulley = add(pivot,suffix+'pulley',['FG-PL','导索滑轮','Guide pulley','pulley','brass',[8,8,3],.85],[0,0,0],
    {...opts,stage:4,axis:[0,0,-1],travel:13,host:suffix+'body',requires:[suffix+'pin','tendon'],mate:'Revolute',critical:true})
  const groove = ring(pulley.object,3.8,2.04,2.9,mat.brass)
  for (const side of [-1,1]) ring(pulley.object,4.72,3.74,.58,mat.brass,[0,0,side*1.12])
  return {pin,body,pulley,shaft,ears,races,groove}
}

function fourBar(add,mat,pivot,segment,length,size,mirror) {
  const prefix = 'link'+segment+'_', suffix = ['mcp','pip'][segment], offset = 5.6
  const side = (segment ? 1:-1)*(mirror?-1:1), track = side*(6.75*size+1.25), lane = track+side*1.35
  const span = length-.65
  const rod = add(pivot,prefix+'rod',['FG-L'+length,'耦合推拉连杆 '+(segment+1),'Coupler','link','titanium',[span+4,3.7,1.1],1.64],[0,0,lane],
    {segment,axis:[0,0,side],travel:25,stage:4,host:suffix+'_body',critical:true,requires:[prefix+'pin_A',prefix+'pin_B'],mate:'FourBarPin'})
  const coupler = plate(rod.object,[[-2,-1.85],[span+2,-1.85],[span+2,1.85],[-2,1.85]],[[0,0,1.1],[span,0,1.1]],1.1,1.74,.11,mat.titanium)
  const pins = [], rockers = [], bearings = []
  for (let index=0;index<2;index++) {
    const label = index ? 'B':'A'
    const pin = add(pivot,prefix+'pin_'+label,['FG-LP','耦合连杆短销 '+label,'Coupling pin','pin','steel',[2,2,2.85],.4],[0,0,lane],
      {segment,stage:3,axis:[0,0,side],travel:30,host:suffix+'_body',critical:true,mate:'Revolute'})
    const shaft = cylinder(pin.object,.96,2.85,mat.steel,[0,0,-side*.65])
    pins.push(pin)
    const joint = ['mcp','pip','dip'][segment+index]
    const rocker = add(pivot,prefix+'rocker_'+label,['FG-RK','耦合摇杆 '+label,'Crank','link','dark',[10.6,5.9,1.2],.75],[index*length,0,track],
      {segment,stage:4,axis:[0,0,side],travel:17,host:suffix+'_body',requires:[prefix+'pin_'+label,joint+'_pin'],critical:true,mate:'Revolute'})
    const ear = plate(rocker.object,[[-3,-3],[2,-3],[7.6,-1.75],[7.6,1.75],[2,3],[-3,3]],[[0,0,2.16],[offset,0,1.1]],1.2,2.1,.11,mat.dark)
    bearings.push({ear,shaft})
    rockers.push(rocker)
  }
  const solve = downstream => {
    const crank = .92+downstream
    const stop = new Vector3(length+offset*Math.cos(crank),offset*Math.sin(crank),lane)
    const distance = Math.hypot(stop.x,stop.y)
    const {axial,rise,clamped} = circleIntersection(distance,offset,span)
    if (clamped) throw Error('Four-bar travel exceeded: '+rod.id)
    const start = new Vector3((stop.x*axial-stop.y*rise)/distance,(stop.y*axial+stop.x*rise)/distance,lane)
    pins[0].socket.position.copy(start)
    pins[1].socket.position.copy(stop)
    rockers[0].socket.rotation.set(0,0,Math.atan2(start.y,start.x))
    rockers[1].socket.rotation.set(0,0,crank)
    rod.socket.position.copy(start)
    rod.socket.rotation.set(0,0,Math.atan2(stop.y-start.y,stop.x-start.x))
  }
  const error = () => {
    if (!rod.installed || !pins.every(pin=>pin.installed)) return 0
    return Math.max(...pins.map((pin,index)=>{
      const center = new Vector3().setFromMatrixPosition(pin.socket.matrixWorld)
      const hole = new Vector3(index*span,0,0).applyMatrix4(rod.socket.matrixWorld)
      const rockerHole = new Vector3(offset,0,lane-track).applyMatrix4(rockers[index].socket.matrixWorld)
      return Math.max(hole.distanceTo(center),rockerHole.distanceTo(center))
    }))
  }
  return {solve,error,rod,rockers,pins,bearings,coupler}
}

export function buildFinger(bom,mat,hand,index) {
  const key = digits[index], sub = 'finger_'+key, {base,lengths,size,mountQuat} = fingerData[index]
  const root = node(hand,undefined,sub), prefix = key+'_'
  const baseMount = node(root,base,key+':mount')
  baseMount.quaternion.copy(mountQuat)
  function add(parent,id,spec,pos,options) {
    const descriptor = spec.slice()
    descriptor[1] = fingerNames[index]+' · '+spec[1]
    const {host='base',requires=[],critical=false,...rest} = options
    return bom.part(sub,parent,prefix+id,descriptor,pos,{...rest,host:host==='palm_frame'?host:prefix+host,
      locks:requires.map(lock=>prefix+lock),chain:critical?key:null})
  }
  const mount = add(baseMount,'mount',['FG-J4M','掌侧固定耳座','Palm journal','frame','dark',[18,17,15],6.2],[0,-15.7,0],
    {host:'palm_frame',axis:X,travel:7,critical:true,stage:5})
  const journal = ring(mount.object,6.4,2.08,3.6,mat.dark,undefined,Y)
  plate(mount.object,[[-14,-2],[-11,11],[-6,11],[-6,2],[-2.5,1.8],[-2.5,-1.8]],[],8,1.6,.34,mat.dark,[-1,0,0])
  const saddle = add(baseMount,'base',['FG-J4','外展鞍座 J4','Abduction saddle','frame','dark',[14,19,14],9.3],[0,0,0],
    {host:'mount',axis:Y,travel:12,critical:true,stage:5,mate:'Revolute',requires:['mcp_body','pip_body','dip_body','tip_board']})
  const socketRing = ring(saddle.object,6.2,4.25,4.6,mat.dark,[0,-11.35,0],Y,.36)
  const fork = [[-5.25,-10],[-4.32,-10],[-4.32,-8.45],[4.32,-8.45],[4.32,-10],[5.25,-10],
    [5.25,1],[2.8,4.8],[-2.8,4.8],[-5.25,1]]
  const ears = [-1,1].map(side=>plate(saddle.object,fork,[[0,0,2.35]],1.55,.8,.26,mat.dark,[0,0,side*2.5]))
  const spindle = add(baseMount,'j4_pin',['FG-J4P','外展定位短销','Abduction trunnion','pin','steel',[4,10,4],1.1],[0,-13.3,0],
    {host:'base',axis:[0,-1,0],travel:30,critical:true,stage:3,mate:'Concentric'})
  const shaft = cylinder(spindle.object,1.98,9.2,mat.steel,undefined,Y)
  socketHead(spindle.object,2.95,1.8,mat.silver,mat.inset,[0,-5,0],[0,-1,0])
  const race = add(saddle.socket,'j4_bearing',['FG-J4B','外展法兰轴承','Abduction bearing','bearing','steel',[8.4,4.3,8.4],1.6],[0,-11.35,0],
    {host:'base',axis:Y,travel:17,stage:3,mate:'Concentric',requires:['j4_pin']})
  const bearingRing = bearing(race.object,4.18,2.04,4.3,mat,undefined,Y)
  const pivots = [], bars = [], joints = []
  for (const [number,length] of lengths.entries()) {
    const pivot = node(number?pivots[number-1]:saddle.socket,[number?lengths[number-1]:0,0,0],key+':'+number)
    pivots.push(pivot)
    const joint = buildJoint(add,mat,pivot,number,length,size,index>=3)
    joints.push(joint)
    if(number<2) {
      const bar = fourBar(add,mat,pivot,number,length,size,index>=3)
      bars.push(bar)
      joint.body.meta.blockedBy.push(bar.rod.id,prefix+'link'+number+'_rocker_A',prefix+'link'+number+'_rocker_B')
    }
  }
  const pad = add(pivots[2],'tip',['FG-TP','触觉指腹','Tactile dome','pad','pad',[17,15,16],3.1],[lengths[2],0,0],
    {axis:X,host:'dip_body',critical:true,stage:2,travel:23,segment:2})
  ellipsoid(pad.object,[7.15*size,7.15*size,7.15*size],mat.pad)
  ring(pad.object,6.25*size,4.2,3.9,mat.rubber,[-3.25,0,0],X,.85)
  const pcb = add(pivots[2],'tip_board',['FG-PC','指尖传感芯板','Tactile flex PCB','electronics','pcb',[1.2,11.2,11.2],.85],[lengths[2]-5.25,0,0],
    {axis:X,host:'dip_body',stage:2,travel:13,requires:['tip'],segment:2})
  cylinder(pcb.object,5.6,1.15,mat.brass,undefined,X)
  for(let pin=0;pin<7;pin++) cylinder(pcb.object,.82,.45,mat.pcb,[.64,3.5*Math.cos(pin*tau/7),3.5*Math.sin(pin*tau/7)],X)
  joints[2].body.meta.blockedBy.push(pcb.id)
  const cord = add(saddle.socket,'tendon',['FG-TD','屈曲传动肌腱','Flexor tendon','tendon','copper',[lengths.reduce((sum,value)=>sum+value)+12,1,1],.7],[0,0,0],
    {axis:Y,stage:4,travel:24,host:'mcp_body',mate:'PulleyWrap',critical:true})
  const line = cable(cord.object,[[0,0,0],[30,5,0],[60,4,0]],.55,mat.copper,34)
  let result
  const drive = (target,avoid,continuous) => {
    result = target.amount===undefined ? solveDigit(index,baseMount,target.point,target.normal,avoid,continuous?result:null)
      : flexDigit(index,baseMount,target.amount)
    const {theta,psi,planar,tension} = result
    saddle.socket.rotation.set(0,psi,0)
    for(const [number,pivot] of pivots.entries()) {
      pivot.rotation.set(0,0,theta[number])
      joints[number].pulley.socket.rotation.set(0,0,theta[number]*.5)
      if(number<2) bars[number].solve(theta[number+1])
    }
    wrapTendon(line,planar,theta)
    return tension
  }
  return {key,drive,bars,pad,pivots,root,baseMount,saddle,joints,cord,line,
    yoke:{journal,socketRing,shaft,bearingRing,ears},get pose(){return result}}
}
