export const modes = ['convection','bake','broil','pyrolytic']
export const pivot = [18,278], fixed = [54,185], anchor = [25,10]
export const clamp = (value,lo=0,hi=1) => Math.min(hi,Math.max(lo,value))
export const radians = degrees => degrees*Math.PI/180
export function smooth(value, start, end) {
  const phase = clamp((value-start)/(end-start))
  return phase*phase*(3-2*phase)
}
export const distance = (first,second) => Math.hypot(first[0]-second[0],first[1]-second[1])
export const orientation = (first,second) => Math.atan2(second[1]-first[1],second[0]-first[0])
export function intersect(first,second,left,right) {
  const span = distance(first,second)
  if (!span || span > left+right || span < Math.abs(left-right)) throw RangeError('连杆无法闭合')
  const along = (left*left-right*right+span*span)/(2*span)
  const height = Math.sqrt(left*left-along*along)
  const across = (second[0]-first[0])/span, up = (second[1]-first[1])/span
  return [first[0]+along*across+height*up,first[1]+along*up-height*across]
}
export function linkage(angle) {
  const crank = [pivot[0]+34*Math.cos(angle)+8*Math.sin(angle),pivot[1]+34*Math.sin(angle)-8*Math.cos(angle)]
  const joint = intersect(fixed,crank,62,82)
  const length = distance(anchor,joint)
  return {pivot,fixed,anchor,crank,joint,springLength:length,springForceN:4.1*(length-202),
    rockerAngle:orientation(fixed,joint),couplerAngle:orientation(joint,crank),springAngle:orientation(anchor,joint),
    residualMm:Math.max(Math.abs(distance(crank,joint)-82),Math.abs(distance(fixed,joint)-62))}
}
const ratings = {convection:[0,0,2450],bake:[450,1850,0],broil:[2750,0,0],pyrolytic:[1300,1000,1050]}
export const thermalConstants = {ambient:22,capacityJPerK:6650,lossWPerK:3.55,glassTimeSec:110,blanketTimeSec:215}
function thermal(target,mode,time,open,faults) {
  const {ambient,capacityJPerK,lossWPerK,glassTimeSec,blanketTimeSec} = thermalConstants
  let cavity=ambient, shell=ambient, glass=ambient, middle=ambient, integral=0, rate=0, duty=0, power=0
  const rating = ratings[mode].reduce((sum,value)=>sum+value,0)
  const sampleEnd = Math.max(1200, Math.ceil(time/300)*300), curve=[]
  const step = sampleEnd/60
  let current
  for (let second=0;second<=sampleEnd;second++) {
    const error = target-cavity
    const exposure = second>=Math.floor(time)-18 ? open : 0
    const loss = lossWPerK*(faults.insulation ? 1.85 : 1)+12*exposure
    const proportional = .035*error + (target-ambient)*lossWPerK/rating - .65*rate
    if (proportional+integral<1 && proportional+integral>0) integral=clamp(integral+.00024*error,-.16,.16)
    duty=faults.stop || (mode==='pyrolytic' && open>0) ? 0 : clamp(proportional+integral)*(1-.68*exposure)
    power=duty*rating
    if (second===Math.floor(time)) current={cavityTempC:cavity,blanketTempC:shell,outerGlassTempC:glass,
      glassTempsC:[ambient+.84*(cavity-ambient),middle,glass],duty,powerW:power,elementPowerW:ratings[mode].map(watts=>watts*duty)}
    if (second%step===0) curve.push({timeSec:second,cavity,glass,middle,shell,power,duty})
    rate=(power-loss*(cavity-ambient))/capacityJPerK
    shell+=(ambient+(cavity-ambient)*(faults.insulation?.49:.125)-shell)/blanketTimeSec
    glass+=(ambient+.24*(middle-ambient)-glass)/glassTimeSec
    middle+=(ambient+.41*(cavity-ambient)-middle)/glassTimeSec
    cavity+=rate
  }
  return {...current,curve,sampleEnd}
}
export function solveKinematics(input={}) {
  const {mode='convection',doorOpen=0,rackSlide=0,targetTempC=220,timeSec=0,knobMode,knobTemp,removed=[],faults={}}=input
  if (!modes.includes(mode)) throw RangeError('未知加热模式')
  for (const value of [doorOpen,rackSlide,targetTempC,timeSec,knobMode??0,knobTemp??0,input.holdFan??0,input.holdBlower??0]) if (!Number.isFinite(value)) throw RangeError('输入必须为有限数')
  const target=clamp(targetTempC,50,480), seconds=clamp(timeSec,0,7200), open=clamp(doorOpen), doorDeg=88*open, doorAngle=radians(doorDeg)
  const slide=doorDeg>=70?320*clamp(rackSlide):0
  const missing = (...ids)=>ids.some(id=>removed.includes(id))
  const feed = !faults.detachedFeed && !missing('terminal','feed','pcb','limit','relay-0','power-plug')
  const probe = !faults.probe && !missing('probe','probe-lead')
  const cooling = feed && !faults.blockedAir && !missing('blower-shaft','blower-motor','blower-coil','blower-feed')
  const drive = feed && !faults.fan && !missing('fan-shaft','stator','winding','impeller','fan-feed')
  const convection = drive && (mode==='convection'||mode==='pyrolytic')
  const seal = !faults.sealGap && !missing('seal','lock','switch')
  const insulation = faults.insulation || removed.some(id=>id.startsWith('wool-'))
  const locked = target>300 && open===0 && seal && feed
  const alarms=[]
  if (!feed) alarms.push('供电断开')
  if (!probe) alarms.push('探头断路')
  if (!cooling) alarms.push('冷却风路中断')
  if (!drive && (mode==='convection'||mode==='pyrolytic')) alarms.push('对流传动断开')
  if (!seal) alarms.push('门封或锁止失效')
  if (target>300 && !locked) alarms.push('高温档须闭门')
  if (insulation) alarms.push('隔热层缺失')
  if (missing('broil','bake','ring-0','ring-1','heater-feed','cutoff-lead','oven-return','ring-jumper','ring-feed','ring-return','control-return')) alarms.push('加热回路断开')
  const temp=thermal(target,mode,seconds,open,{stop:alarms.length>0,insulation})
  const hinge=linkage(doorAngle)
  return {mode,targetTempC:target,timeSec:seconds,doorOpen:open,doorDeg,doorAngle,hinge,springLengthMm:hinge.springLength,
    rackSlide:slide/320,slideMm:slide,rails:[0,slide*.5,slide],rackBlocked:doorDeg<70,locked,lockAngle:locked?-.27:0,releaseAngle:input.release&&doorDeg>80?1.15:0,
    knobMode:knobMode??modes.indexOf(mode)*Math.PI/2,knobTemp:knobTemp??radians(-135+270*(target-50)/430),
    fanAngle:convection?seconds*1420*Math.PI/30:input.holdFan??0,blowerAngle:cooling?seconds*930*Math.PI/30:input.holdBlower??0,
    fanRpm:convection?1420:0,blowerRpm:cooling?930:0,alarms,...temp,
    surfaceTempC:temp.elementPowerW.map((watts,index)=>temp.cavityTempC+Math.sqrt(watts/[2750,1850,2450][index])*595),
    glow:temp.elementPowerW.map((watts,index)=>.94*Math.sqrt(watts/[2750,1850,2450][index])*clamp(target/260,.28,1))}
}
