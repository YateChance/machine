import * as THREE from 'three'
import { node, vec, digits } from '../spec/bom-schema.js'
import { box, cable, circleHole, cylinder, extrude, mesh, plate, ring, socketHead, tau, torus, updateCable, X, Y, Z } from './parts-factory.js'

const back = [-1,0,0], down = [0,-1,0]
const radial = angle => [0,Math.sin(angle),Math.cos(angle)]
const at = (axial,radius,angle) => [axial,radius*Math.sin(angle),radius*Math.cos(angle)]
const indices = count => Array.from({length:count},(_,index)=>index)

function cowl(parent,material,perforations) {
  const radius = 59, inner = 56.3, edge = Math.PI*radius, span = 71
  const shape = new THREE.Shape()
  shape.moveTo(-span/2,-edge)
  shape.lineTo(span/2,-edge)
  for (let index=1;index<=160;index++) shape.lineTo(span/2,-edge+edge*index/80)
  shape.lineTo(-span/2,edge)
  for (let index=1;index<=160;index++) shape.lineTo(-span/2,edge-edge*index/80)
  for (const [axial,angle,size] of perforations) circleHole(shape,axial,angle*radius,size)
  const geom = extrude(shape,radius-inner,.095,6)
  const featureEdges = new THREE.EdgesGeometry(geom,28)
  for (const {position,uv,normal} of [geom.attributes,featureEdges.attributes]) {
    for (let index=0; index<position.count; index++) {
      const axial = position.getX(index), theta = position.getY(index)/radius, distance = (inner+radius)/2+position.getZ(index)
      if(uv) {
        const inset = radius-distance
        uv.setXY(index,axial+inset*normal.getX(index),theta/tau*371+inset*normal.getY(index))
      }
      position.setXYZ(index,axial,distance*Math.sin(theta),distance*Math.cos(theta))
    }
  }
  const {position} = geom.attributes
  geom.featureEdges = featureEdges
  geom.computeVertexNormals()
  for (let index=0;index<position.count;index++) {
    const distance = Math.hypot(position.getY(index), position.getZ(index))
    const sign = distance>58.99 ? 1 : distance<56.31 ? -1 : 0
    if (sign) geom.attributes.normal.setXYZ(index,0,sign*position.getY(index)/distance,sign*position.getZ(index)/distance)
  }
  mesh(parent,geom,material)
}

export function buildMount(bom,mat) {
  const part = (...args) => bom.part('lab_mount',bom.root,...args)
  const base = part('lab_base',['LM-100','台架固定座','Bulkhead','frame','white',[56,150,154],1290],[-151,0,0],
    {stage:5,axis:back,travel:192,locks:['drum_back','lab_clamp',...indices(3).map(index=>'hose_'+index)]})
  const perimeter = [[-77,-63],[-67,-75],[66,-75],[77,-63],[77,55],[60,75],[-60,75],[-77,55]]
  plate(base.object,perimeter,[[0,0,39],...[-1,1].flatMap(side=>[-1,1].map(sign=>[side*60,sign*55,3.5]))],55,4.5,1.1,mat.white,[0,0,0],X)
  ring(base.object,56,39,3,mat.alloy,[28.5,0,0],X)
  for (const side of [-1,1]) for(const sign of [-1,1]) {
    const bolt = part(`lab_bolt_${side}_${sign}`,['LM-008','座板内六角螺栓','Mount bolt','fastener','steel',[11,11,24],13],[ -122,side*55,sign*60],
      {host:'lab_base',travel:27})
    base.meta.blockedBy.push(bolt.id)
    ring(bolt.object,6.6,3.3,1.2,mat.titanium,[0,0,0],X)
    socketHead(bolt.object,5.2,22,mat.steel,mat.inset,[1.5,0,0],X)
  }
  const clamp = part('lab_clamp',['LM-111','立柱抱箍','Post clamp','frame','alloy',[40,27,51],95],[-152,-82,-15],
    {host:'lab_base',stage:4,axis:down,travel:25})
  box(clamp.object,[39,18,42],3,mat.titanium)
  ring(clamp.object,17,12,24,mat.alloy,[0,-12,0],Y)
  cylinder(clamp.object,11.9,56,mat.steel,[0,-34,0],Y)
  const bridge = part('lab_conduit',['LM-119','回线护套夹座','Conduit manifold','frame','titanium',[70,20,30],96],[-113,-66,17],
    {stage:4,axis:down,travel:25,host:base.id,locks:indices(3).map(index=>'hose_'+index)})
  box(bridge.object,[67,18,32],3,mat.titanium)
  box(bridge.object,[63,3,31],1,mat.dark,[0,-8.6,0])
  base.meta.blockedBy.push(bridge.id)
  for (let index=0; index<3; index++) {
    const offset = 13*index
    const hose = part('hose_'+index,['LM-207','波纹护套软管 '+(index+1),'Cable conduit','harness','rubber',[64,65,11],20],[-167+offset,-75,46-index*8],
      {host:'lab_base',axis:down,stage:2,travel:14+index*8})
    const route = [[0,0,0],[1,-24,3],[14,-49+index*4,5],[37,-57+index*5,-3],[54,-41,-12],[55,-15,-19],[52,-2,-22]]
    const tube = cable(hose.object,route,4.75,mat.rubber,66,14)
    const {path} = tube.geometry.parameters
    const rib = new THREE.TorusGeometry(4.68,.52,6,20)
    for (let sample=0; sample<72;sample++) {
      const ratio = sample/72
      mesh(hose.object,rib,mat.rubber,path.getPointAt(ratio).toArray(),path.getTangentAt(ratio).toArray())
    }
    for (const point of [route[0],route.at(-1)]) {
      cylinder(hose.object,7,10,mat.black,point,Y,8)
      ring(hose.object,6.5,4,3,mat.steel,[point[0],point[1]-5,point[2]],Y)
    }
  }
}

export function buildDrum(bom,mat) {
  const part = (...args) => bom.part('forearm_drum',bom.root,...args)
  const backPlate = part('drum_back',['TD-001','鼓轮后法兰','Drum backplate','frame','dark',[8,117,117],126],[-117,0,0],
    {stage:5,axis:back,travel:85,host:'lab_base',locks:['drum_carrier','drum_shell']})
  ring(backPlate.object,58.4,24,7.9,mat.dark,undefined,X)
  ring(backPlate.object,59.3,54,2,mat.black,[-3,0,0],X)
  const shell = part('drum_shell',['TD-110','渐变穿孔护筒','Vented anodized cowl','housing','heat',[71,118,118],186],[-77.5,0,0],
    {stage:2,axis:back,travel:94,window:[.08,.49],host:'drum_back',locks:['drum_lock']})
  const holes = []
  for(const phase of [0,Math.PI,-Math.PI/2,Math.PI/2]) for(let row=-4;row<=4;row++) {
    for(let column=-4;column<=4;column++) {
      if (Math.abs(column)+Math.abs(row)>5) continue
      const angle = phase-.36+row*.087
      if(Math.abs(angle)>3.06) continue
      holes.push([-1+column*5.7+(row%2)*2.85,angle,1.77])
    }
  }
  for(const side of [-1,1]) for(const index of indices(10)) {
    const angle = index*tau/10-Math.PI+.22, offset = side*30.4
    holes.push([offset,angle,2.15])
    const id=`insert_${side}_${index}`, axis = radial(angle)
    const insert = part(id,['TD-115','黄铜热熔嵌件','Threaded insert','fastener','brass',[4.5,4.5,4],.32],at(-77.5+offset,57.6,angle),
      {host:shell.id,axis,travel:9,carry:shell.id,mate:'Concentric'})
    shell.meta.blockedBy.push(id)
    ring(insert.object,2.05,1.05,3.8,mat.brass,undefined,axis)
    ring(insert.object,2.42,1.32,.64,mat.brass,vec(axis).multiplyScalar(1.53).toArray(),axis)
    cylinder(insert.object,1.03,.4,mat.inset,undefined,axis,6)
  }
  cowl(shell.object,mat.heat,holes)
  for(const side of [-1,1]) ring(shell.object,59.1,56.2,.68,mat.titanium,[side*35.1,0,0],X,.12)
  const lock = part('drum_lock',['TD-120','安全橙锁紧箍圈','Clamping sleeve','housing','orange',[34,120,120],167],[-23.7,0,0],
    {stage:2,axis:back,travel:67,window:[.19,.55],host:'drum_carrier',locks:['drum_bumper']})
  ring(lock.object,60,55.8,34,mat.orange,undefined,X,1)
  ring(lock.object,59.35,55.5,1.4,mat.black,[-17.38,0,0],X)
  ring(lock.object,60.2,58.5,.7,mat.orange,[-14.7,0,0],X)
  const bumper = part('drum_bumper',['TD-123','三瓣防撞护圈','Three-lobe bumper','housing','rubber',[13,132,132],115],[-1.5,0,0],
    {host:'drum_lock',travel:35,window:[.06,.32],locks:[]})
  ring(bumper.object,62.6,55.6,12,mat.rubber,undefined,X,2)
  ring(bumper.object,58.8,54.8,2.6,mat.orange,[5.9,0,0],X,.85)
  ring(bumper.object,54.9,51.5,5.4,mat.black,[4.1,0,0],X,.8)
  for (const index of indices(12)) {
    const angle = index*tau/12+.2
    const bolt = part('lock_bolt_'+index,['TD-M04','箍圈沉头螺钉','Lock screw','fastener','black',[5,5,9],1.4],at(-33,60.1,angle),
      {host:lock.id,axis:radial(angle),travel:17,window:[0,.14],carry:lock.id})
    ring(bolt.object,2.57,1.5,.53,mat.black,undefined,radial(angle))
    socketHead(bolt.object,2.15,7,mat.dark,mat.inset,at(0,.32,angle),radial(angle))
    lock.meta.blockedBy.push(bolt.id)
  }
  for (const index of indices(3)) {
    const angle = index*tau/3+.86
    cylinder(bumper.object,10,13,mat.rubber,at(0,56.7,angle),X)
    torus(bumper.object,7.6,2.38,mat.rubber,at(6,56.7,angle),X)
    const bolt = part('bumper_bolt_'+index,['TD-M06','防撞圈压紧螺栓','Bumper stud','fastener','black',[10,10,17],8],at(5.5,56.7,angle),
      {host:bumper.id,travel:56,window:[0,.19]})
    socketHead(bolt.object,5.6,15,mat.black,mat.inset,undefined,X)
    bumper.meta.blockedBy.push(bolt.id)
  }
  const carrier = part('drum_carrier',['TD-203','伺服线轮支架','Spool cage','frame','dark',[108,111,111],254],[-58.8,0,0],
    {host:'drum_back',stage:5,axis:back,travel:28,locks:['drum_lock','tendon_hub','wrist_outer']})
  ring(carrier.object,55.5,41,6,mat.dark,[52.6,0,0],X)
  ring(carrier.object,54.5,34,5,mat.black,[-48.9,0,0],X)
  ring(carrier.object,29,26,104,mat.titanium,undefined,X)
  ring(carrier.object,39,29,5,mat.dark,[40,0,0],X)
  for(const index of indices(60)) {
    const angle = index*tau/60
    box(carrier.object,[3.5,2.95,3.8],.42,mat.carbon,at(56.6,51.5,angle)).rotation.x = -angle
  }
  const hub = part('tendon_hub',['TD-205','肌腱过线环','Tendon guide hub','frame','titanium',[15,49,49],48],[.9,0,0],
    {stage:5,host:'drum_carrier',travel:62,locks:['wrist_outer']})
  ring(hub.object,24.5,17,14.6,mat.dark,undefined,X)
  ring(hub.object,24.8,21,3.4,mat.titanium,[6.5,0,0],X)
  const routes = []
  for(const index of indices(20)) {
    const angle = (index+.25)*tau/20, axis = radial(angle), number = String(index+1).padStart(2,'0')
    const chain = digits[Math.floor(index/4)]
    const servo = part('servo_'+number,['TD-301','无刷伺服筒 '+number,'Brushless motor','actuator','titanium',[66,12,12],44],at(-69.5,43,angle),
      {stage:5,travel:33,axis,host:carrier.id,chain,locks:['servo_shaft_'+number]})
    carrier.meta.blockedBy.push(servo.id)
    cylinder(servo.object,6.1,65,mat.titanium,undefined,X)
    for (const location of [-30,-23,22,28]) ring(servo.object,6.32,5.3,2.8,mat.black,[location,0,0],X)
    cylinder(servo.object,5.6,4.4,mat.brass,[33,0,0],X)
    const shaft = part('servo_shaft_'+number,['TD-307','传动主轴 '+number,'Drive shaft','pin','steel',[33,5,5],5.1],at(-23,43,angle),
      {stage:5,axis:X,travel:14,host:servo.id,chain,mate:'Revolute',locks:['spool_'+number]})
    cylinder(shaft.object,2.5,33,mat.steel,undefined,X)
    const spool = part('spool_'+number,['TD-310','绕线滑轮 '+number,'Grooved capstan','pulley','dark',[17,12,12],3.5],at(-7.8,43,angle),
      {stage:4,axis:X,travel:29,host:shaft.id,chain,mate:'Revolute',locks:['tendon_'+number]})
    ring(spool.object,4.9,2.55,16,mat.black,undefined,X)
    for (const offset of [-7,4,7]) ring(spool.object,6.05,2.55,1.4,mat.dark,[offset,0,0],X)
    for (let wind=0;wind<7;wind++) torus(spool.object,4.95,.39,mat.copper,[-5.5+wind*1.37,0,0],X)
    socketHead(spool.object,2.78,3,mat.titanium,mat.inset,[8,0,0],X)
    const finish = mat.copper.clone()
    const tendon = part('tendon_'+number,['TD-320','张紧肌腱 '+number,'Radial tendon','tendon','copper',[26,1.2,1.2],.6],at(0,43,angle),
      {stage:4,axis:X,travel:41,host:spool.id,chain,mate:'PulleyWrap'})
    hub.meta.blockedBy.push(tendon.id)
    const point = (axial,distance,shift) => vec(at(axial,distance,angle+shift)).sub(tendon.socket.position)
    const path = tension => [point(-1,47,.075),point(2.3,45,.085),point(5.2+tension*1.15,34,.085),point(7,23,.115),point(8,22,.13)]
    const line = cable(tendon.object,path(0).map(value=>value.toArray()),.63,finish,12,8)
    ring(hub.object,1.34,.68,2.2,mat.brass,at(6.1,23.55,angle+.115),radial(angle+.115),.09,16)
    routes.push({index,shaft,spool,finish,path,line})
  }
  const jack = part('drum_jack',['TD-410','底部出线座','Cable gland','harness','black',[21,18,26],32],[-.5,-59,5],
    {stage:2,axis:down,travel:28,host:carrier.id,locks:['blue_jst']})
  box(jack.object,[23,15,23],4,mat.black)
  cylinder(jack.object,8.5,12,mat.carbon,[6,-4,0],Y,8)
  ring(jack.object,8.4,4,1.5,mat.titanium,[6,-9.5,0],Y)
  const jst = part('blue_jst',['TD-415','蓝色微型接插件','JST plug','harness','blue',[17,12,11],6.4],[0,0,0],
    {stage:2,axis:down,travel:21,host:jack.id,locks:[]})
  box(jst.object,[17,11.8,10],1.3,mat.blue)
  box(jst.object,[18,3.4,10.7],.7,mat.silver,[0,4.7,0])
  box(jst.object,[8.5,4.7,2],.48,mat.blue,[0,1.4,5.5])
  const leads = []
  for (let index=0; index<7; index++) {
    const strand = part('harness_'+index,['TD-420','传感器线束 '+(index+1),'Sensor lead','harness','wire',[162,2,2],3.2],[5,-66,5],
      {host:jack.id,stage:2,axis:down,travel:22+index*1.3})
    jst.meta.blockedBy.push(strand.id)
    leads.push(cable(strand.object,[[0,0,0],[20,-30,2],[36,0,2]],index === 0 ? 3.1 : 1.05,index%2 ? mat.wire : mat.rubber,36))
    cylinder(jst.object,.91,2.7,mat.brass,[(index-3)*2,-6.1,0],Y)
  }
  return (tensions,connector) => {
    for(const {index,shaft,spool,finish,path,line} of routes) {
      const amount = tensions[Math.floor(index/4)] * (index%2 ? 1:-1)
      shaft.socket.rotation.x = spool.socket.rotation.x = amount*1.7
      finish.emissiveIntensity = .6+amount*.43
      updateCable(line,path(amount))
    }
    jst.socket.position.copy(connector)
    jst.socket.rotation.z = -.26
    leads.forEach((lead,index)=>{
      const shift = index-3, target = connector.clone().sub(vec([5,-66,5]))
      updateCable(lead,[vec([shift*1.38,1,shift]),vec([6+shift*2,-8,shift]),vec([16+shift*1.5,-32-index*1.8,shift*1.2+4]),
        vec([target.x*.63+shift,-41-index*2,8+shift*2]),target.clone().add(vec([shift*2-6,-19,2])),target.add(vec([shift*2-1,-5,0]))])
    })
  }
}
