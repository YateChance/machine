export const clamp = (value, low, high) => Math.min(high,Math.max(low,value))
export const rad = Math.PI/180
export const corners = [true,false].flatMap(front => [1,-1].map(side => ({
  id:`${front?'F':'R'}${side>0?'L':'R'}`,front,side, axle:front?1800:-1800,
  pivot:front?680:620,anchor:front?200:170, center:front?130:170, width:front?305:405,
  inner:front?234.5:204.5, spread:front?260:245, dir:front?1:-1
})))

export function ease(value, start=0, end=1) {
  const ratio=clamp((value-start)/(end-start),0,1)
  return ratio*ratio*(3-2*ratio)
}
export function travel(steps,progress) {
  const result=[0,0,0]
  for (const [start,end,across,up,forward] of steps) {
    const portion=ease(progress,start,end)
    result[0]+=portion*across; result[1]+=portion*up; result[2]+=portion*forward
  }
  return result
}
function rootOf(residual,low,high) {
  const sign=Math.sign(residual(low))
  if (sign===Math.sign(residual(high))) throw RangeError('Joint closure outside stops')
  for (let step=0;step<54;step++) {
    const mid=(low+high)/2
    if (Math.sign(residual(mid))===sign) low=mid
    else high=mid
  }
  return (low+high)/2
}
const pickup=(side,yaw)=>[-35*Math.cos(yaw)-112*side*Math.sin(yaw),35*Math.sin(yaw)-112*side*Math.cos(yaw)]
function rackFor(side,angle,jump) {
  const [across,depth]=pickup(side,angle), run=445.5
  return side*(234.5+Math.sqrt(run**2-jump**2)+across-Math.sqrt(335**2-jump**2-(depth+112*side)**2)-310)
}
function solveCorner(corner,steer,jump,rack,spin) {
  const {front,side,pivot,inner,anchor,dir}=corner
  const length=pivot-inner
  const reach=Math.sqrt(length**2-jump**2), hub=inner+reach
  const yaw=front&&(rack||jump)?rootOf(angle=>rackFor(side,angle,jump)-rack,-.43,.43):0
  const [across,depth]=pickup(side,yaw)
  const tieStart=[310+side*rack,0,-112*side],tieEnd=[hub+across,jump,depth]
  const rocker=[anchor+58,166*dir,0],armAngle=Math.asin(jump/length)
  const foot=[inner+(length-51)*Math.cos(armAngle),-110*dir+(length-51)*Math.sin(armAngle),0]
  const stemLength=Math.hypot(pivot-51-rocker[0]-52,298)
  const crank=angle=>[rocker[0]+52*Math.cos(angle)-dir*22*Math.sin(angle),rocker[1]+52*Math.sin(angle)+dir*22*Math.cos(angle),0]
  const error=angle=>Math.hypot(foot[0]-crank(angle)[0],foot[1]-crank(angle)[1])-stemLength
  const rockerAngle=rootOf(error,-1,1), head=crank(rockerAngle)
  const shockEye=[rocker[0]-dir*33*Math.sin(rockerAngle),rocker[1]+dir*33*Math.cos(rockerAngle),0]
  const shockBase=[42,dir*213,0]
  const lateral=shockEye[0]-shockBase[0],vertical=shockEye[1]-shockBase[1]
  const shockLength=Math.sqrt(lateral**2+vertical**2-14**2)
  const tilt=Math.atan2(vertical,lateral)+Math.atan2(dir*14,shockLength)
  const shockEnd=[shockBase[0]+shockLength*Math.cos(tilt),shockBase[1]+shockLength*Math.sin(tilt),0]
  const shockError=Math.hypot(shockEnd[0]+dir*14*Math.sin(tilt)-shockEye[0],shockEnd[1]-dir*14*Math.cos(tilt)-shockEye[1])
  const springStart=front?37:shockLength-131,springSpan=(front?shockLength-35.5:122)-springStart
  return {...corner,hub,yaw,spin:spin*side,jump,foot,head,rocker,rockerAngle,armAngle,tieStart,tieEnd,shockBase,shockEnd,shockEye,shockError,shockLength,springStart,springSpan,
    tieError:front?Math.abs(Math.hypot(...tieEnd.map((value,index)=>value-tieStart[index]))-335):0,
    armError:Math.abs(Math.hypot(reach,jump)-length),pushError:Math.abs(error(rockerAngle))}
}
export function solveKinematics(input={}) {
  const read=(key,limit)=>{
    const number=Number(input[key]??0)
    if (!Number.isFinite(number)) throw TypeError(`Invalid ${key}`)
    return clamp(number,-limit,limit)
  }
  const steerAngle=read('steerAngle',20),rideHeight=read('rideHeight',18),wheelSpin=read('wheelSpin',Infinity)
  const inner=Math.sign(steerAngle)||1
  const neutral=rideHeight?rootOf(angle=>rackFor(inner,angle,rideHeight),-.03,.03):0
  const requestedYaw=steerAngle*rad+neutral*(1-Math.abs(steerAngle)/20)
  const rack=steerAngle?rackFor(inner,requestedYaw,rideHeight):0
  const state=corners.map(corner=>solveCorner(corner,steerAngle,rideHeight,corner.front?rack:0,wheelSpin))
  const drsOpen=Math.max(0,read('drsOpen',38)),drsAngle=-drsOpen*rad
  const drsLink=[0,995-102*Math.cos(drsAngle)-166*Math.sin(drsAngle),-2590-102*Math.sin(drsAngle)+166*Math.cos(drsAngle)]
  return {steerAngle,rideHeight,wheelSpin,rack,handwheel:-steerAngle*rad*5.4,corners:state,drsOpen,drsAngle,drsLink,
    rain:Math.max(0,read('rain',1)),vanityOpen:Math.max(0,read('vanityOpen',1)),
    maxError:Math.max(...state.flatMap(corner=>[corner.tieError,corner.armError,corner.pushError,corner.shockError])),travelMm:360*wheelSpin}
}
export function drivePose(time) {
  const phase=time*2*Math.PI
  return {wheelSpin:phase*7,steerAngle:6.8*Math.sin(phase),rideHeight:6+3*Math.sin(phase*2),drsOpen:38,rain:Math.sin(phase*12)>.68?1:0}
}
export function reel(time) {
  const progress=time===1?0:clamp(time,0,1)
  const orbit=ease(progress,0,.675)
  const lift=ease(progress,.62,.79)-ease(progress,.855,1)
  const ride=Math.sin(Math.PI*ease(progress,0,.61))
  const sweep=ease(progress,.12,.32)-ease(progress,.46,.6)
  return {kit:lift,input:lift?{}:{steerAngle:ride*7,drsOpen:38*sweep,rideHeight:ride*5,wheelSpin:ease(progress,0,.61)*Math.PI*4,rain:sweep*(Math.sin(progress*96)>.6?1:0)},
    azimuth:51+360*orbit+39*lift,elevation:20+10*Math.sin(orbit*Math.PI)+69.9*lift,
    height:3410+380*Math.sin(orbit*2*Math.PI)**2+lift*2470+400*Math.sin(lift*Math.PI),target:[0,337+lift*57,565-805*lift]}
}
