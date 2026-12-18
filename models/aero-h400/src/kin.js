export const tau = 2 * Math.PI
export const rad = Math.PI / 180
export const clamp = (value, lower = 0, upper = 1) => Math.min(upper, Math.max(lower, value))
export const smooth = value => clamp(value) ** 2 * (3 - 2 * clamp(value))
export const add = (first, second) => first.map((value, axis) => value + second[axis])
export const sub = (first, second) => first.map((value, axis) => value - second[axis])
export const mul = (vector, scalar) => vector.map(value => value * scalar)
export const dot = (first, second) => first.reduce((sum, value, axis) => sum + value * second[axis], 0)
export const length = vector => Math.hypot(...vector)
export const unit = vector => mul(vector, 1 / length(vector))
export const cross = ([ax,ay,az], [bx,by,bz]) => [ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx]
export const axisQ = (axis, angle) => [...mul(axis, Math.sin(angle / 2)), Math.cos(angle / 2)]
export const rx = angle => axisQ([1,0,0], angle)
export const ry = angle => axisQ([0,1,0], angle)
export const rz = angle => axisQ([0,0,1], angle)
export const identity = [0,0,0,1]
export const composeQ = (left, right) => {
  const first = left.slice(0,3), second = right.slice(0,3)
  return [...add(add(mul(first,right[3]), mul(second,left[3])),cross(first,second)),left[3]*right[3]-dot(first,second)]
}
export const rotate = (rotation, point) => {
  const vector = rotation.slice(0,3), twice = mul(cross(vector,point),2)
  return add(point,add(mul(twice,rotation[3]),cross(vector,twice)))
}
export function align(first, second) {
  const from = unit(first), to = unit(second), cosine = dot(from,to)
  if (cosine < -.999999999) return axisQ(unit(cross(from, Math.abs(from[0]) < .9 ? [1,0,0] : [0,1,0])),Math.PI)
  return unit([...cross(from,to),1+cosine])
}
export const polar = (radius, angle, height = 0) => [radius*Math.cos(angle),height,-radius*Math.sin(angle)]
export const at = (position, quaternion = identity) => ({position,quaternion})
export const transform = (frame, point) => add(frame.position, rotate(frame.quaternion,point))
export const attach = (frame, offset, rotation = identity) => at(transform(frame,offset),composeQ(frame.quaternion,rotation))
export const dimensions = Object.freeze({radius:5400, head:3020, hinge:255, swash:2605, servoRadius:248, servoBase:2260,
  linkLower:[228,63,102], linkUpper:[135,-84,155], linkSpan:[162,268,53], tail:[0,1790,-7050], engine:1910})
export const limits = {rotorRpm:[0,420],n1Pct:[0,105],n2Pct:[0,105],collective:[-.2,1],cyclicPitch:[-1,1],cyclicRoll:[-1,1],pedal:[-1,1],leftDoor:[0,1],rightDoor:[0,1],slidingDoor:[0,1]}
export const defaults = {rotorAngle:0, ...Object.fromEntries(Object.keys(limits).map(key=>[key,0]))}
export const cabin = Object.freeze({hingeX:964,hingeZ:2224,swing:72*rad,slide:1090})
export const initialInput=Object.freeze({rotorAngle:.35,rotorRpm:386,n1Pct:94,n2Pct:386/4.2,collective:.62,cyclicPitch:.39,cyclicRoll:-.56,pedal:.2,leftDoor:0,rightDoor:0,slidingDoor:0})
export function demoInput(value) {
  const time=value===1?0:clamp(value),opening=Math.sin(Math.PI*time)**2
  return {...initialInput,rotorAngle:initialInput.rotorAngle+tau*time,n1Angle:tau*91*time,n2Angle:-tau*15*time,
    collective:.62+.16*Math.sin(tau*time),leftDoor:opening,rightDoor:opening,slidingDoor:opening}
}
export function doorFrame(side, opening) {
  const hinge = [side*cabin.hingeX,0,cabin.hingeZ], quaternion = ry(-side*cabin.swing*opening)
  return at(sub(hinge,rotate(quaternion,hinge)),quaternion)
}
export const gear = {sun:24, planet:36, ring:96, bevel:3, tailPinion:16,tailWheel:40}
export const linkLength = length(dimensions.linkSpan)
export const servoAngles = [0,1,2].map(index => (index / 3 + 1/12) * tau)
export const phaseFrame = (angle, height = dimensions.head) => at([0,height,0],ry(angle))

function finite(value, name) {
  if (!Number.isFinite(value)) throw new RangeError(`Invalid ${name}`)
  return value
}

function knee(start, end, outward, size) {
  const delta = sub(end,start), direction = unit(delta)
  const heightSquared = size ** 2 - dot(delta,delta) / 4
  if (heightSquared < 0) throw new RangeError('Scissor stop')
  const normal = unit(sub(outward,mul(direction,dot(outward,direction))))
  return add(mul(add(start,end),.5),mul(normal,Math.sqrt(heightSquared)))
}

export function bladeAt(swash, angle, cone) {
  const arm = phaseFrame(angle), hinge = attach(arm,[dimensions.hinge,0,0],rz(cone))
  const lower = transform(attach(swash,[0,0,0],ry(angle)),dimensions.linkLower)
  const center = sub(transform(hinge,[135,0,0]),lower)
  const cosineVector = rotate(hinge.quaternion,[0,-84,155]), sineVector = rotate(hinge.quaternion,[0,155,84])
  const cosine = dot(center,cosineVector), sine = dot(center,sineVector)
  const value = (linkLength ** 2 - dot(center,center) - dot(cosineVector,cosineVector)) / (2*Math.hypot(cosine,sine))
  if (Math.abs(value)>1) throw new RangeError('Pitch link unreachable')
  const pitch = Math.atan2(sine,cosine) - Math.acos(value)
  if (pitch < -16*rad || pitch > 27*rad) throw new RangeError('Pitch stop')
  const grip = attach(hinge,[0,0,0],rx(-pitch))
  const upper = transform(grip,dimensions.linkUpper), span = sub(upper,lower)
  const link = at(lower,composeQ(align(rotate(arm.quaternion,dimensions.linkSpan),span),arm.quaternion))
  return {angle, pitch, pitchDeg:pitch/rad, arm, hinge, grip, lower, upper, link,
    errorMm:length(sub(transform(link,dimensions.linkSpan),upper)), lengthMm:length(span)}
}

export function solveKinematics(input = {}) {
  const values = {...defaults,...input}
  for (const [name, bounds] of Object.entries(limits)) values[name] = clamp(finite(values[name],name),...bounds)
  const {rotorAngle, rotorRpm, n1Pct, n2Pct, collective, cyclicPitch, cyclicRoll, pedal} = values
  finite(rotorAngle,'rotorAngle')
  const rpmFraction = rotorRpm/420, omega = rotorRpm*tau/60
  const elapsed = finite(input.time ?? (omega ? rotorAngle/omega : 0),'time')
  const pitch = -.044*cyclicPitch, roll = .044*cyclicRoll, tilt = Math.hypot(pitch,roll)
  const normalQ = tilt ? axisQ([pitch/tilt,0,roll/tilt],tilt) : identity
  const height = dimensions.swash + 30*collective
  const lower = at([0,height,0],normalQ), upper = attach(lower,[0,0,0],ry(rotorAngle))
  const servos = servoAngles.map(angle=>{
    const base = polar(dimensions.servoRadius,angle,dimensions.servoBase)
    const top = transform(lower,polar(dimensions.servoRadius,angle,-64))
    const span = sub(top,base), travel = length(span)-281
    if (travel < -26 || travel > 49) throw new RangeError('Hydraulic stop')
    const frame=at(base,composeQ(align([0,1,0],span),ry(angle)))
    const port=transform(frame,[50.08,87,0])
    return {base,top,travel,frame,port,length:length(span)}
  })
  const scissors = [0,1,2].map(index=>{
    const angle = index === 0 ? Math.PI/2 : rotorAngle + (index === 1 ? .88 : .88+Math.PI)
    const start = polar(index ? 80 : 155,angle,index ? 2860 : 2268)
    const end = transform(lower,polar(index ? 125 : 155,angle,index ? 52 : -58))
    const elbow = knee(start,end,polar(1,angle),index ? 130 : 170)
    return {start,elbow,end,angle}
  })
  const coningAngle = rad*rpmFraction**2*(.5+Math.max(0,collective)*2.7)
  const blades = [0,1,2,3].map(index=>bladeAt(lower,rotorAngle + index*tau/4,coningAngle))
  const sunAngle = rotorAngle*(1+gear.ring/gear.sun)
  const planetSpin = rotorAngle-(sunAngle-rotorAngle)*gear.sun/gear.planet
  const inputAngle = -sunAngle*gear.bevel
  const n1Rpm = 46300*n1Pct/100, n2Rpm = 6300*n2Pct/100
  const n1Angle = finite(input.n1Angle ?? n1Rpm*elapsed*tau/60,'N1')
  const n2Angle = finite(input.n2Angle ?? -n2Rpm*elapsed*tau/60,'N2')
  const removed = new Set(input.removed ?? [])
  const tailBroken = !!input.tailDisconnected || [...removed].some(id=>/^tail-(shaft|coupling|pinion|wheel|pto|spindle)/.test(id))
  const tailDriveAngle = tailBroken ? finite(input.holdTail ?? 0,'holdTail') : inputAngle
  const tailAngle = -tailDriveAngle*gear.tailPinion/gear.tailWheel
  const tailSlider = 14*pedal, tailArm = 102-tailSlider
  const tailPitch = Math.asin((102**2-tailArm**2-2*57**2)/(114*Math.hypot(tailArm,57))) + Math.atan2(57,tailArm)
  const tailFrame = at(dimensions.tail,rx(tailAngle))
  const tailBlades = [1,-1].map(sign=>{
    const pivot = attach(tailFrame,[270,0,0],composeQ(rz(sign*Math.PI/2),rx(tailPitch)))
    const from = transform(tailFrame,[168+tailSlider,sign*96,sign*57])
    const to = transform(pivot,[96,0,sign*57])
    return {pivot,from,to,link:at(from,align([1,0,0],sub(to,from)))}
  })
  const tipSpeed = omega*dimensions.radius/1000, tipMach = tipSpeed/340.3
  const liftKN = 1.225*Math.PI*5.4**2*tipSpeed**2*(.00105+.0044*collective)/1000
  const powerKW = 535*(n1Pct/100)**2 * n2Pct/100
  const torqueNm = omega > .01 ? powerKW*1000*.945/omega : 0
  const brokenChains = tailBroken ? ['Anti-Torque Loss · 尾传断链，反扭矩失衡'] : []
  const doors = {left:doorFrame(1,values.leftDoor),right:doorFrame(-1,values.rightDoor),slide:at([0,0,-values.slidingDoor*cabin.slide])}
  return {input:values,doors,rotorAngle,rotorRpm,omega,coningAngle,head:phaseFrame(rotorAngle),blades,
    bladePitches:blades.map(blade=>blade.pitch), links:blades.map(({lower,upper,errorMm,lengthMm})=>({lower,upper,errorMm,lengthMm})),
    swashplate:{height,pitch,roll,lower,upper,normal:rotate(normalQ,[0,1,0]),servos,scissors},servoStrokes:servos.map(servo=>servo.travel),
    sunAngle,planetOrbit:rotorAngle,planetSpin,ringAngle:0,inputAngle,n1Angle,n2Angle,n1Rpm,n2Rpm,
    freewheel:Math.abs(n2Rpm-rotorRpm*15)>.01,tailDriveAngle,tailAngle,tailSlider,tailPitch,tailFrame,tailBlades,brokenChains,
    liftKN,tipMach,powerKW,torqueNm,tailThrustN:tailBroken ? 0 : torqueNm/7.05,
    maxBallErrorMm:Math.max(...blades.map(blade=>blade.errorMm))}
}

export function pitchCurve(snapshot, samples = 120) {
  return Array.from({length:samples+1},(_,index)=>bladeAt(snapshot.swashplate.lower,index*tau/samples,snapshot.coningAngle).pitchDeg)
}

export function speedTrace(snapshot, samples=72) {
  return [snapshot.n1Rpm,snapshot.n2Rpm,snapshot.rotorRpm].map((speed,index)=>{
    const onset=[0,1.1,1.65][index],duration=[3.6,4.05,4.35][index]
    return Array.from({length:samples+1},(_,sample)=>speed*smooth((6*sample/samples-onset)/duration))
  })
}
