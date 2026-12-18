import { CatmullRomCurve3, Vector3 } from 'three'
import { vec } from '../spec/bom-schema.js'
import { clamp, smooth } from '../assembly/state-machine.js'
import { cubeDistance, fingerData, padRadius } from './solver.js'
import { initialPattern, undo, decode } from './cube.js'

const cycle = ['U',"F'",'X','R',"U'",'Z','L','D',"Y'",'F']
const held = ['rubik','auto','cube','scramble','solve','manual']
const phaseNames = ['托举定位','指尖接触','拨层拧转','抬指退位','托举归位']
const driver = {U:1,D:3,L:0,R:2,F:1,B:4,X:2,Y:1,Z:1}
const upperStroke = new CatmullRomCurve3([
  [23,14],[23,14],[23,14],[24,14],[22.5,14],[19,14],[15,14],
  [12,14],[9.5,16],[10.7,19.5],[11,20],[13.5,20],[17,17],[17,15]
].map(([horizontal,level])=>new Vector3(horizontal,level,0)),false,'catmullrom')
const outward = point => {
  const axis = point.toArray().map(Math.abs).indexOf(Math.max(...point.toArray().map(Math.abs)))
  return new Vector3().setComponent(axis,Math.sign(point.getComponent(axis)))
}
function grip(index,cube,progress,lift,avoid) {
  const {rest} = fingerData[index], action = cube.active
  const point = vec(rest), normal = outward(point), radius = padRadius(index)
  const on = smooth(progress,0,.235)*(1-smooth(progress,.765,1))
  let release = 0
  if (action) {
    const {move,sign,angle,roll} = action
    const phase = Math.sin(angle-sign*Math.PI/4)*Math.SQRT2
    const target = driver[move[0]]
    const stroke = phase*on
    point.y -= lift*[.55,1.18,1.6,1.48,.76][index]
    if(move[0]==='D' && index===1) point.x-=on*6
    if(action.index===1 && action.side!==1 && index===4) point.x-=on*8
    if (index===target || (roll && index===0)) {
      release = 3*Math.sin(Math.PI*on)
      switch (move[0]) {
        case 'U': {
          const travel = clamp((progress-.235)/.53)
          point.lerp(upperStroke.getPoint(sign<0?travel:1-travel),on)
          break
        }
        case 'Y': point.y+=on*8;point.x+=stroke*4;break
        case 'D': point.y-=on*9;point.z-=stroke*5;break
        case 'X': case 'R': case 'L':
          point.y-=stroke*(index===0?11:5)
          point.z+=stroke*(index===0?9:6)
          break
        case 'B': point.y+=stroke*6;point.x+=stroke*2;break
        case 'Z': case 'F': point.y+=stroke*9;point.x+=stroke*4;break
      }
    }
  }
  point.y = Math.max(-26,Math.min(26,point.y))
  point.addScaledVector(normal,-point.dot(normal))
  point.applyMatrix4(cube.root.matrixWorld)
  normal.transformDirection(cube.root.matrixWorld)
  const probe = new Vector3()
  let low = 0, high = 56
  for(let step=0;step<17;step++) {
    const mid = (low+high)/2
    if(avoid(probe.copy(point).addScaledVector(normal,mid))<radius+.025+release) low=mid
    else high=mid
  }
  point.addScaledVector(normal,high)
  return {point,normal}
}

export class MotionStudy {
  preset = 'auto'
  running = true
  speed = 1
  time = 0
  elapsed = 0
  duration = 1.8
  queue = cycle.slice()
  auto = true
  phase = 0
  steps = 0
  target = ''
  fault = []
  tensions = [0,0,0,0,0]
  overrides = new Map()
  constructor(model) {
    this.model = model
    this.cube = model.cube
    this.pose()
  }
  pose(continuous=false) {
    const {fingers,wrist,drum,palm,state} = this.model
    const cube = this.cube, action = cube.active, phase = this.progress
    const pulse = Math.sin(Math.PI*phase)**2
    this.phase = phase<.08 ? 0:phase<.235 ? 1:phase<.765 ? 2:phase<.93 ? 3:4
    const broken = state.broken()
    cube.root.visible = this.holding
    if (!broken.includes('wrist')) {
      wrist.pitch.rotation.set(0,0,this.holding ? -.025+pulse*(action?.roll ? .145 : .075):0)
      wrist.hand.rotation.set(0,this.holding ? .015+pulse*(action?.sign||0)*.085:0,0)
    }
    const lift = action && action.index!==1 ? 28.55*(Math.abs(Math.sin(action.angle))+Math.cos(action.angle)-1):0
    const cradle = action?.index===1 && action.side!==1 ? Math.abs(Math.sin(action.angle*2))*4:0
    const upper = action?.move[0]==='U' ? Math.abs(Math.sin(action.angle*2)):0
    cube.root.position.set(119-2*pulse,19.2+lift+cradle+1.5*pulse,1+1.25*pulse-6*upper)
    cube.root.rotation.set(.085+.035*pulse,.12-.07*pulse,.015+.03*pulse)
    const avoid = cubeDistance(cube)
    for (const [index,finger] of fingers.entries()) {
      if (broken.includes(finger.key)) continue
      const override = this.overrides.get(finger.key)
      let target
      if (override!==undefined) target = {amount:override}
      else if (this.holding) target = grip(index,cube,phase,lift+cradle,avoid)
      else if (this.preset==='precision_pinch' && index<2) {
        const point = wrist.hand.localToWorld(new Vector3(index?121:106,24,32))
        target = {point,normal:new Vector3()}
      } else target = {amount:this.preset==='finger_wave' ? (1+Math.sin(this.time*3.2-index*1.15))*.5 :
        this.preset==='open_rest'?0 :this.preset==='precision_pinch'?.17:.93}
      this.tensions[index] = finger.drive(target,this.holding ? avoid:null,continuous)
    }
    palm(this.tensions)
    const connector = vec([36,-36,15]).applyQuaternion(wrist.hand.quaternion).applyQuaternion(wrist.pitch.quaternion).add(vec([23,0,0]))
    drum(this.tensions,connector)
  }
  get phaseName() { return this.cube.active?.roll && this.phase===2 ? '掌内翻面':phaseNames[this.phase] }
  get holding() { return held.includes(this.preset) }
  get progress() { return clamp(this.elapsed/this.duration) }
  check() {
    const missing = this.model.state.broken()
    this.fault = missing.filter(key=>['thumb','index','wrist','cube'].includes(key) || key === this.target)
    if (this.fault.length) this.running = false
    return !this.fault.length
  }
  reset(sequence = []) {
    this.cube.reset(sequence)
    this.preset='manual'
    this.running=this.auto=false
    this.queue=[]
    this.fault=[]
    this.overrides.clear()
    this.elapsed=this.time=this.steps=this.phase=0
    this.target=''
    this.pose()
  }
  setPreset(name) {
    this.overrides.clear()
    this.cube.finish(false)
    this.elapsed=this.phase=0
    this.preset=name
    this.target=''
    this.fault=[]
    this.auto = ['auto','rubik','cube'].includes(name)
    this.queue = this.auto ? cycle.slice():[]
    this.running = name !== 'manual'
    if(this.holding) this.check()
    this.pose()
  }
  enqueue(moves) {
    const commands = moves.map(code=>decode(code).move)
    if(this.auto || !this.holding) {
      this.auto=false
      this.queue=[]
      this.preset='manual'
    }
    if (!this.cube.active) this.target=''
    if (!this.check()) return false
    this.queue.push(...commands)
    this.running=true
    if (!this.cube.active && this.queue.length) return this.start()
    return true
  }
  start() {
    if (!this.queue.length && this.auto) {
      this.queue = this.cube.history.length ? undo(this.cube.history) : [...initialPattern,...cycle]
    }
    if(!this.queue.length) { this.running=false; return false }
    const action = decode(this.queue[0])
    this.target = this.model.fingers[driver[action.move[0]]].key
    if(!this.check()) return false
    this.cube.begin(this.queue.shift())
    this.duration = action.roll ? 2.12:1.8
    this.elapsed=0
    return true
  }
  advance(seconds) {
    if(!Number.isFinite(seconds) || seconds<0) throw Error('Expected nonnegative seconds')
    if(!this.holding) { this.time+=seconds; this.pose(); return }
    if(!this.check()) return
    let remaining = seconds
    while (remaining>1e-9) {
      if(!this.cube.active && !this.start()) break
      const delta = Math.min(remaining,this.duration-this.elapsed)
      this.elapsed+=delta
      remaining-=delta
      this.time+=delta
      this.cube.turn(smooth(this.progress,.235,.765))
      if(this.progress>=1-1e-9) {
        this.cube.finish()
        this.steps++
        this.elapsed=0
        if (!this.auto && !this.queue.length) this.running=false
      }
    }
    this.pose(seconds<.12)
  }
}
