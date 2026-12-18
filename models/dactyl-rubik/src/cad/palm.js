import { node, digits, vec } from '../spec/bom-schema.js'
import { bearing, box, cable, cylinder, ellipsoid, plate, ring, socketHead, tau, torus, X, Y, Z } from './parts-factory.js'

export function buildWrist(bom,mat) {
  const outer = node(bom.root,[23,0,0],'Cardan')
  const pitch = node(outer,undefined,'Pitch'), hand = node(pitch,undefined,'Yaw')
  const part = (...args) => bom.part('wrist_gimbal',...args)
  const fork = part(outer,'wrist_outer',['WG-101','万向节外叉架','Outer yoke','frame','steel',[25,51,52],105],[-11,0,0],
    {host:'drum_carrier',stage:5,travel:29,chain:'wrist',locks:['wrist_cross']})
  ring(fork.object,26,15.8,6,mat.steel,undefined,X,1.25)
  ring(fork.object,23.8,16,5.9,mat.silver,[-5.5,0,0],X)
  ring(fork.object,26.6,21,1.6,mat.titanium,[-2.6,0,0],X)
  const cross = part(pitch,'wrist_cross',['WG-110','十字万向轴芯','Cardan spider','pin','steel',[17,42,42],59],[0,0,0],
    {host:fork.id,stage:5,travel:54,mate:'Revolute',chain:'wrist',locks:['wrist_inner']})
  ring(cross.object,11.8,5.6,15.7,mat.steel,undefined,X,1.8)
  const inner = part(hand,'wrist_inner',['WG-115','俯仰偏航内环','Inner yoke','frame','steel',[23,48,48],88],[11,0,0],
    {stage:5,travel:75,host:cross.id,mate:'Revolute',chain:'wrist',locks:['wrist_adapter']})
  ring(inner.object,24,16,5.6,mat.steel,undefined,X,.9)
  const trunnions = []
  for(const index of [0,1,2,3]) {
    const first = index < 2, sign = index%2 ? -1 : 1, axis = first ? [0,0,sign]:[0,sign,0]
    const coord = offset => vec(axis).multiplyScalar(offset).toArray()
    const host = first ? fork:inner, shift = first ? 11:-11, direction = first ? 1:-1
    const ear = plate(host.object,[[-direction*12,-10],[direction*1,-8],[direction*7,-5],[direction*8,1],[direction*5,7],[-direction*12,10]],[[0,0,5.2]],5,4,.65,mat.steel,
      [shift,...coord(20).slice(1)],first ? Z:Y)
    const pin = part(pitch,'wrist_pin_'+index,['WG-121','十字轴销 '+(index+1),'Trunnion','pin','steel',[7,7,24],6.1],coord(13.4),
      {axis,stage:3,travel:34,host:cross.id,mate:'Revolute',chain:'wrist',locks:[]})
    const shaft = cylinder(pin.object,3.45,21,mat.steel,undefined,axis)
    socketHead(pin.object,3.85,3,mat.silver,mat.inset,coord(10.8),axis)
    const race = part(first ? outer:hand,'wrist_bearing_'+index,['WG-124','腕部法兰轴承 '+(index+1),'Flanged wrist bearing','bearing','steel',[12,12,6],4.8],coord(20.6),
      {host:host.id,axis,stage:3,travel:20,mate:'Concentric',locks:[pin.id]})
    const bearingRing = bearing(race.object,5.8,3.5,5.95,mat)
    trunnions.push({ear,shaft,bearingRing})
    race.socket.quaternion.setFromUnitVectors(vec(Z),vec(axis))
    race.meta.explodeAxisLocal = Z
    cross.meta.blockedBy.push(race.id)
  }
  const adapter = part(hand,'wrist_adapter',['WG-130','腕掌过渡法兰','Wrist adaptor','housing','dark',[13,57,57],85],[19,0,0],
    {stage:5,travel:93,host:inner.id,chain:'wrist',locks:['palm_frame']})
  ring(adapter.object,27,12,8.7,mat.black,undefined,X,1)
  ring(adapter.object,28,21.7,2.6,mat.carbon,[-4,0,0],X,.48)
  ring(adapter.object,24.5,15,6,mat.dark,[5,0,0],X)
  for (let index=0; index<8; index++) {
    const angle = index*tau/8
    const bolt = part(hand,'flange_bolt_'+index,['WG-008','腕盘固定螺钉','Flange bolt','fastener','black',[5,5,10],1.6],[14,23.7*Math.sin(angle),23.7*Math.cos(angle)],
      {axis:[-1,0,0],travel:15,host:adapter.id,carry:adapter.id})
    socketHead(bolt.object,2.38,8,mat.dark,mat.inset,undefined,[-1,0,0])
    adapter.meta.blockedBy.push(bolt.id)
  }
  return {hand,pitch,trunnions}
}

export function buildPalm(bom,mat,hand) {
  const part = (...args) => bom.part('palm_chassis',hand,...args)
  const frame = part('palm_frame',['PC-100','镂空掌骨主架','Palm skeleton','frame','dark',[93,43,75],101],[0,0,0],
    {stage:5,axis:X,travel:23,host:'wrist_adapter',chain:'wrist',locks:['palm_lid','palm_pcb','palm_pad',...digits.map(key=>key+'_base')]})
  const profile = [[19,12],[35,14],[78,-3],[102,-17],[112,-26],[107,-42],[75,-43],[40,-33],[21,-20]]
  const holes = [[[32,1],[50,-4],[45,-19],[30,-17]],[[54,-8],[91,-22],[84,-34],[53,-27]]]
  for (const side of [-1,1]) {
    plate(frame.object,profile,holes,4.4,6,.72,mat.dark,[0,0,side*26])
    box(frame.object,[63,6,7],2.2,mat.black,[72,-34,side*29]).rotation.z=-.2
  }
  box(frame.object,[19,34,49],7,mat.carbon,[29,-4,0])
  box(frame.object,[17,18,71],6,mat.dark,[101,-31,0])
  const lid = part('palm_lid',['PC-110','掌背检修护盖','Dorsal cover','housing','carbon',[82,21,65],35],[67,-33,0],
    {host:frame.id,axis:[0,-1,0],travel:33,window:[.09,.26],locks:[0,1,2,3].map(index=>'lid_screw_'+index)})
  const deck = [[-40,-19],[-32,-28],[10,-35],[38,-35],[44,-27],[44,28],[39,35],[12,35],[-33,28],[-40,19]]
  const screwHoles = [-27,-9,9,27].map(value=>[33,value,2.2])
  plate(lid.object,deck,screwHoles,8,6,1.2,mat.carbon,[0,0,0],Y)
  lid.socket.rotation.z = -.235
  for(let index=0;index<4;index++) {
    const pos = vec([33,-4.25,(index-1.5)*18]).applyQuaternion(lid.socket.quaternion).add(lid.socket.position)
    const bolt = part('lid_screw_'+index,['PC-M02','掌背 M2 螺钉 '+(index+1),'M2 cap screw','fastener','steel',[4,4,8],.55],pos.toArray(),
      {host:lid.id,axis:[0,-1,0],travel:16,window:[0,.1],carry:lid.id})
    bolt.socket.rotation.z=lid.socket.rotation.z
    socketHead(bolt.object,2.1,7,mat.steel,mat.inset,undefined,[0,-1,0])
  }
  const pad = part('palm_pad',['PC-118','防滑托掌垫','Support saddle','housing','pad',[85,12,67],35],[0,0,0],
    {host:frame.id,axis:Y,stage:2,travel:33,locks:[]})
  plate(pad.object,[[24,11],[34,17],[56,12],[84,-6],[97,-18],[111,-21],[111,-27],[91,-27],[68,-13],[33,1]],[],10,4,.85,mat.carbon,[0,0,-26])
  plate(pad.object,[[24,9],[41,10],[75,-6],[96,-19],[113,-21],[111,-26],[92,-25],[63,-11],[32,0]],[],45,5,.7,mat.rubber,[0,0,.5])
  box(pad.object,[21,6.5,58],2.9,mat.pad,[106,-23.9,0])
  for(let index=0;index<4;index++) {
    const bolt = part('ridge_screw_'+index,['PC-M03','脊桥圆头螺钉 '+(index+1),'Bridge screw','fastener','steel',[4,4,7],.58],[38+index*12.5,17.3-index*5.55,-24.5],
      {host:pad.id,axis:[.4,.91,0],travel:17,carry:pad.id})
    socketHead(bolt.object,2.18,6,mat.silver,mat.inset,undefined,[.4,.91,0])
    pad.meta.blockedBy.push(bolt.id)
  }
  for(const side of [-1,1]) {
    const panel = part('palm_side_'+side,['PC-124','钛灰加强侧板','Titanium cheek','housing','titanium',[59,22,3],19],[0,0,side*32.8],
      {axis:[0,0,side],travel:25,host:frame.id,stage:2,locks:[]})
    plate(panel.object,[[48,-16],[67,-10],[99,-23],[111,-33],[104,-40],[82,-36],[50,-25]],[[59,-20,2.3],[99,-31,2.3],[[68,-20],[85,-25],[89,-30],[71,-25]]],3.8,3.6,.5,side>0?mat.titanium:mat.dark)
    frame.meta.blockedBy.push(panel.id)
    for (const [index,pos] of [[59,-20],[99,-31]].entries()) {
      const bolt=part(`side_${side}_${index}`,['PC-M04','侧板螺钉','Cheek bolt','fastener','steel',[4,4,8],.6],[...pos,35*side],
        {host:panel.id,axis:[0,0,side],travel:18,carry:panel.id})
      socketHead(bolt.object,2.3,7,mat.steel,mat.inset,undefined,[0,0,side])
      panel.meta.blockedBy.push(bolt.id)
    }
  }
  const pcb = part('palm_pcb',['PC-200','力控采集母板','Force controller','electronics','pcb',[51,2,44],11],[62,-26,0],
    {stage:5,axis:[0,-1,0],travel:23,host:frame.id,locks:['palm_lid']})
  pcb.socket.rotation.z = -.23
  box(pcb.object,[50,1.8,44],.55,mat.pcb)
  for(let index=0;index<6;index++) {
    box(pcb.object,[8,1.9,8],.44,mat.black,[index%2 ? 11:-11,-1.75,Math.floor(index/2)*12-12])
    for(let pin=0;pin<6;pin++) box(pcb.object,[1.6,.75,.5],.1,mat.brass,[index%2 ? 15.5:-15.5,-1.14,Math.floor(index/2)*12-15+pin])
  }
  const drivers = []
  for(let index=0;index<6;index++) {
    const key = digits[index] || 'thumb', prefix = `act_${index}_`, elevation = (index-2.5)*8.3
    const group = node(hand,[53,-10,elevation],'Actuator '+index)
    group.rotation.z = -.33
    function drive(suffix,spec,offset,travel,mate,locks) {
      return bom.part('palm_chassis',group,prefix+suffix,spec,[offset,0,0],{stage:5,travel,axis:[0,-1,0],mate,chain:key,host:frame.id,locks})
    }
    const motor = drive('motor',['AC-101','微型无刷电机','Motor','actuator','titanium',[23,7,7],12],0,46,'Fastened',[prefix+'gear'])
    frame.meta.blockedBy.push(motor.id)
    cylinder(motor.object,3.65,23,mat.titanium,undefined,X)
    cylinder(motor.object,3.75,3,mat.black,[-10,0,0],X)
    const gear = drive('gear',['AC-102','行星减速颈座','Planetary gearbox','actuator','steel',[8,8,8],3],14,51,'Fastened',[prefix+'screw'])
    ring(gear.object,3.9,1.4,7.9,mat.steel,undefined,X)
    const screw = drive('screw',['AC-103','滚柱丝杠','Lead screw','screw','steel',[29,3,3],2.5],31,58,'Screw',[prefix+'nut'])
    cylinder(screw.object,1.13,28,mat.steel,undefined,X)
    const helix = Array.from({length:113},(_,sample)=>[-14+sample*.25,1.17*Math.sin(sample*tau/8),1.17*Math.cos(sample*tau/8)])
    cable(screw.object,helix,.22,mat.titanium,144,5)
    const nut = drive('nut',['AC-104','推力滑块螺母','Slider nut','actuator','brass',[8,7,7],2],24,66,'Prismatic',[pcb.id])
    ring(nut.object,3.2,1.44,7,mat.brass,undefined,X,.25,8)
    drivers.push({screw,nut,index:index%5})
  }
  const diode = part('palm_led',['PC-302','状态指示灯','Status lamp','electronics','lens',[9,9,6],2.1],[43,1.4,38],
    {host:frame.id,axis:Z,stage:1,travel:24})
  ring(diode.object,5.1,3.7,6.1,mat.titanium)
  ring(diode.object,4.15,3.3,1.2,mat.brass,[0,0,3.1])
  cylinder(diode.object,3.6,4,mat.lens,[0,0,2.4])
  ellipsoid(diode.object,[2.63,2.63,1.75],mat.light,[0,0,4.25])
  box(frame.object,[33,29,19],7.8,mat.carbon,[43,-8,29]).rotation.z=-.25
  frame.meta.blockedBy.push(diode.id)
  return tensions => {
    for(const {screw,nut,index} of drivers) {
      const stroke = 13 * tensions[index]
      nut.socket.position.x = 23+stroke
      screw.socket.rotation.x = Math.PI*stroke
    }
  }
}
