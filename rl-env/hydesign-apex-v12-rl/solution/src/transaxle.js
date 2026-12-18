import {frame} from './assembly.js'
import {ring,plate,pin,slab,fastener,lathe,combine,vec,forward,right,pi,tau} from './geometry.js'
import {gear} from './engine.js'

export const toothPairs=[[16,56],[21,51],[25,47],[30,42],[35,37],[40,32],[44,28]]
export const finalRatio=3.5
export function buildTransaxle(model){
  const datum=frame(model.datums.transaxle_drivetrain,'gearbox datum',[0,315,-1645])
  const make=model.factory('transaxle_drivetrain',5,datum)
  const drive={gear:4,pairs:[],sides:[],datum};model.drive=drive
  const casingProfile=[[-104,-109],[-143,-76],[-152,-15],[-129,58],[-78,89],[-42,96],[4,97],[85,118],[151,88],[191,41],[192,-46],[153,-105],[63,-119]]
  const cover=make('gear-tail','变速箱尾盖|Transaxle end cover','silver',plate(casingProfile,26,4,'z',[[0,0,33],[108,0,27]]),[0,0,-271],[0,0,-978],{stage:4,local:[0,0,-421]})
  for(const axial of [0,108]){
    cover.add(ring(47,34,21),'steel',[axial,0,-13]);cover.add(pin(32,17),'dark',[axial,0,-19])
  }
  for(const [index,[across,height]] of casingProfile.entries()){
    const id='housing-bolt-'+index
    make(id,'箱体法兰螺栓|Case flange screw','bright',fastener(8).rotateY(pi),[across*.91,height*.9,-289],[0,0,-1120],{stage:4,local:[0,0,-528],category:'fastener',mate:'Screw'})
    cover.info.blockedBy.push(id)
  }
  for(const side of [-1,1]){
    const outer=make(side===1?'case-top':'case-base',side===1?'镁合金上箱体|Upper transaxle case':'镁合金下箱体|Lower transaxle case','silver',lathe([[-246,138],[-246,160],[-229,161],[-221,152],[125,152],[135,166],[160,166],[173,149],[178,138],[-246,138]],48,'z',pi,side===1?-pi:0).scale(1.16,.82,1),[25,0,0],[0,side*835,-311],{stage:4,local:[0,side*344,0],blockedBy:['gear-tail']})
    for(let index=0;index<8;index++)outer.add(lathe([[-4,148],[-4,160],[4,160],[4,148]],36,'z',pi,side===1?-pi:0).scale(1.16,.82,1),'silver',[0,0,-191+index*45])
    for(const offset of [-1,1])outer.add(slab(33,17,413,4,2),'steel',[offset*173,side*10, -35])
  }
  const input=model.pivot(datum,'input-axis',[0,0,0],forward),output=model.pivot(datum,'output-axis',[108,0,0],forward)
  drive.input=input;drive.output=output
  const inputPart=make('input-shaft','双离合输入轴|DCT input shaft','steel',pin(15,537),[0,0,13],[0,0,509],{parent:input,category:'shaft',local:[0,0,181],mate:'Revolute',blockedBy:['case-top','clutch']})
  const outputPart=make('output-shaft','变速箱输出轴|Gearbox output shaft','steel',pin(17,558),[0,0,18],[0,0,-642],{parent:output,category:'shaft',local:[0,0,-203],mate:'Revolute',blockedBy:['case-base']})
  const clutch=make('clutch','湿式双离合压盘|Dual clutch basket','dark',ring(121,56,52),[0,0,262],[0,0,864],{parent:input,local:[0,0,350],stage:4,blockedBy:['flywheel']})
  for(let index=0;index<6;index++)clutch.add(ring(113,29,5),index%2?'gold':'silver',[0,0,8*index-22])
  for(const [index,[primary,secondary]] of toothPairs.entries()){
    const station=111-index*51
    const gearA=make('primary-'+(index+1),`${index+1} 挡主动轮|Primary gear ${primary}T`,'silver',gear(primary,primary*1.5,25,15.2,.075),[0,0,station],[-527-index*24,0,0],{parent:input,local:[-202,0,(3-index)*24],mate:'Revolute',blockedBy:['case-top']})
    const shaft=model.pivot(datum,'gear-axis-'+index,[108,0,0],forward)
    const gearB=make('secondary-'+(index+1),`${index+1} 挡从动轮|Secondary gear ${secondary}T`,'steel',gear(secondary,secondary*1.5,25,17.2,-.075*primary/secondary),[0,0,station],[534+index*32,0,0],{parent:shaft,local:[238,0,(3-index)*24],mate:'Revolute',blockedBy:['case-base']})
    gearA.add(ring(20,15.1,33),'bright');gearB.add(ring(30,17.1,34),'gold')
    inputPart.info.blockedBy.push(gearA.id);outputPart.info.blockedBy.push(gearB.id)
    drive.pairs.push({primary,secondary,shaft,gearA,gearB})
  }
  const differential=model.pivot(datum,'diff-axis',[0,43,294],right)
  drive.differential=differential
  const crown=make('differential','限滑差速器齿圈|LSD crown wheel','silver',gear(56,94,19,43).rotateY(pi/2),[119,0,0],[0,-562,-144],{parent:differential,local:[0,-267,0],mate:'Revolute',blockedBy:['output-shaft']})
  crown.add(ring(75,34,125,'x'),'dark',[-108,0,0]);crown.add(ring(81,45,28,'x'),'silver',[-75,0,0])
  for(const side of [-1,1]){
    const label=side>0?'L':'R'
    const pivot=model.pivot(datum,'halfshaft-'+label,[side*155,43,295],right)
    const shaft=make('axle-'+label,'后轮等速驱动半轴|CV halfshaft','steel',pin(17,557,'x'),[side*277,0,0],[side*980,0,0],{parent:pivot,local:[side*392,0,0],mate:'Revolute',category:'shaft',blockedBy:['cv-outer-'+label]})
    for(const outside of [true,false]){
      const boot=make('cv-'+(outside?'outer-':'inner-')+label,'等速万向节|Constant velocity joint','rubber',lathe(Array.from({length:16},(_,step)=>[step*5-38,31+step*.84+(step%2)*6]),32),[side*(outside?532:17),0,0],[side*(outside?1233:798),0,0],{parent:pivot,local:[side*(outside?543:223),0,0],mate:'Revolute'})
      boot.add(ring(46,15,27,'x'),'silver',[side*37,0,0])
    }
    drive.sides.push({pivot,shaft,label})
  }
  drive.update=angle=>{
    if(!model.chain(['crankshaft','flywheel','clutch','input-shaft']))return
    input.turn(angle)
    for(const {primary,secondary,shaft,gearA,gearB} of drive.pairs)if(model.chain([gearA.id,gearB.id]))shaft.turn(-angle*primary/secondary+pi/secondary)
    const selected=drive.pairs[drive.gear-1]
    if(!model.chain([selected.gearA.id,selected.gearB.id,'output-shaft']))return
    const outputAngle=-angle*selected.primary/selected.secondary
    output.turn(outputAngle)
    if(!model.chain(['differential']))return
    const wheelAngle=-outputAngle/finalRatio;differential.turn(wheelAngle)
    for(const {pivot,shaft,label} of drive.sides){
      if(!model.chain(['cv-inner-'+label,shaft.id,'cv-outer-'+label]))continue
      pivot.turn(wheelAngle)
      if(model.chain(['R'+label+'-axle','R'+label+'-bearing']))model.wheels['R'+label].spin.turn(wheelAngle)
    }
    for(const key of ['FL','FR'])if(model.chain([key+'-axle']))model.wheels[key].spin.turn(wheelAngle*357/346)
  }
}
