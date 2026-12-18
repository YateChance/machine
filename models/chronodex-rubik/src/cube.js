import * as THREE from 'three'
import {axis,cyl,extrude,helix,mesh,node,PI,plate,rad,rect,rounded,sleeve,unit,vec} from './geometry.js'
import {smooth} from './assembly.js'

export const pitch=18.6,half=27.9,center=vec(114,32,0)
export const moves={U:['y',1],D:['y',-1],R:['x',1],L:['x',-1],F:['z',1],B:['z',-1],X:['x',0],Y:['y',0],Z:['z',0]}
export const inverse=move=>move.endsWith("'")?move[0]:move+"'"
export const scramble=['U','R',"F'",'X',"U'",'Y','R','Z','L']
export const sequence=[...scramble,...scramble.toReversed().map(inverse)]
export const moveAngle=move=>(move.endsWith("'")?1:-1)*(moves[move[0]][1]||1)*PI/2
export function beat(time){
  const phase=Math.min(1,Math.max(0,time))*sequence.length
  if(phase===sequence.length)return {index:sequence.length,history:sequence.slice(),move:null,progress:0}
  const index=Math.min(sequence.length-1,Math.floor(phase))
  return {index,history:sequence.slice(0,index),move:sequence[index],progress:phase-index}
}
export const turning=progress=>smooth((progress-.19)/.62)
const colors={x:'red',nx:'orange',y:'white',ny:'yellow',z:'green',nz:'blue'}
const directions=Object.keys(colors)
const startCells=[]
for(let along=-1;along<=1;along++)for(let up=-1;up<=1;up++)for(let front=-1;front<=1;front++)startCells.push([along,up,front])
const orientation=new THREE.Matrix4(),turn=new THREE.Matrix4()
export function permutation(history=[]){
  const state=startCells.map(coord=>({coord:vec(...coord),matrix:new THREE.Matrix4()}))
  for(const move of history){
    const [key,layer]=moves[move[0]]
    turn.makeRotationAxis(vec(...unit[key]),moveAngle(move))
    for(const cell of state)if(!layer||cell.coord[key]===layer){
      cell.coord.applyMatrix4(turn).round();cell.matrix.premultiply(turn)
      cell.matrix.elements=cell.matrix.elements.map(value=>Math.round(value)||0)
    }
  }
  return state
}
export class Speedcube {
  constructor(assembly,hand){
    const {registry,materials:mats}=assembly,make=registry[9]
    this.root=node(hand,center.toArray());this.slice=node(this.root);this.slice.name='activeSlicePivot'
    this.cubies=[];this.historyKey=null;this.active=[];this.matrices=[]
    const core=make(this.root,'cube_spider','SC-000','六轴十字轴芯|Six-axis spider','structure','carbon',[0,0,0],'z',5,0,directions.map(face=>'spring_'+face),'palm_pad')
    mesh(core,rounded(13,13,13,3,3),mats.carbon)
    for(const face of directions){
      const hub=node(this.root,[0,0,0],axis[face])
      const shaft=mesh(core,cyl(2,15),mats.steel,unit[face].map(value=>value*12.5),axis[face])
      shaft.name='spider_'+face
      const spring=make(hub,'spring_'+face,'SC-SP6','中心预紧弹簧|Preload spring','spring','steel',[0,0,13.9],'z',4,12,['center_'+face],'cube_spider','Prismatic')
      mesh(spring,helix(11,3.25,.49,6,24),mats.steel)
      mesh(spring,sleeve(4.42,2.05,1),mats.bronze,[0,0,-5.7])
    }
    startCells.forEach((coord,index)=>{
      const cubie=node(this.root,coord.map(value=>value*pitch))
      const faces=directions.filter(face=>vec(...unit[face]).dot(vec(...coord))===1)
      const count=faces.length,id=count===1?'center_'+faces[0]:'cubie_'+index
      const entry={cubie,coord:vec(...coord),id:count?id:'cube_spider',initial:coord,index}
      this.cubies.push(entry)
      if(!count){cubie.add(core.parent);return}
      const locks=faces.map(face=>`tile_${index}_${face}`)
      const casepart=make(cubie,id,'SC-C0'+count,['','弹簧中心块|Centre block','双面棱块|Edge block','三面角块|Corner block'][count],'cubie','carbon',[0,0,0],faces[0],2,36,locks,'cube_spider','Revolute')
      const record=assembly.parts.get(id)
      record.cubeDirection=vec(...coord)
      if(count===1){
        mesh(casepart,plate(18.42,18.42,17.99,2.1,[[0,0,4.87]],.85),mats.carbon)
        const cap=make(cubie,'cap_'+faces[0],'SC-K06','中心调节盖|Centre cap','cover','carbon',unit[faces[0]].map(value=>value*7.2),faces[0],2,45,[locks[0]],id)
        mesh(cap,cyl(3.95,3.2),mats.carbon)
        record.meta.blockedBy.push('cap_'+faces[0])
      }else mesh(casepart,rounded(18.42,18.42,18.42,1.38,4),mats.carbon)
      faces.forEach((face,side)=>{
        const tile=make(cubie,locks[side],'SC-P'+directions.indexOf(face),'微凹彩色嵌片|Inset face tile','inlay',colors[face],unit[face].map(value=>value*9.27),face,1,16,[],id)
        mesh(tile,plate(16.46,16.46,.48,2.2,[],.195),mats[colors[face]])
        const tag=assembly.parts.get(locks[side]);tag.cubeDirection=vec(...coord);tag.face=face
      })
      if(count===1)assembly.parts.get('cap_'+faces[0]).cubeDirection=vec(...coord)
    })
    this.pose([],null,0)
  }
  pose(history,move,progress){
    const key=history.join(' ')+':'+move
    if(key!==this.historyKey){
      this.historyKey=key
      this.slice.rotation.set(0,0,0);this.slice.updateMatrixWorld(true)
      for(const entry of this.active)this.root.attach(entry.cubie)
      this.active=[]
      const cells=permutation(history)
      this.solved=cells.every((cell,index)=>cell.coord.equals(vec(...startCells[index]))&&cell.matrix.equals(orientation))
      const [keyAxis,layer]=move?moves[move[0]]:[null,null]
      this.turnAxis=keyAxis
      for(const entry of this.cubies){
        const {coord,matrix}=cells[entry.index]
        entry.coord.copy(coord);entry.cubie.position.copy(coord).multiplyScalar(pitch);entry.cubie.quaternion.setFromRotationMatrix(matrix).normalize()
        if(move&&(!layer||coord[keyAxis]===layer)){
          this.slice.add(entry.cubie);this.active.push(entry)
        }
      }
    }
    this.progress=progress;this.move=move;this.angle=move?moveAngle(move)*turning(progress):0
    this.slice.rotation.set(0,0,0)
    if(this.turnAxis)this.slice.rotation[this.turnAxis]=this.angle
    this.slice.updateMatrix()
    this.boxes=this.cubies.map(entry=>{
      const spinning=entry.cubie.parent===this.slice
      const origin=entry.coord.clone().multiplyScalar(pitch)
      if(spinning)origin.applyMatrix4(this.slice.matrix)
      return {entry,origin,spinning}
    })
  }
  distance(point,activeOnly=false){
    const local=point.clone().sub(center),moving=local.clone().applyQuaternion(this.slice.quaternion.clone().invert())
    let best=Infinity
    for(const box of this.boxes){
      if(activeOnly&&!box.spinning)continue
      const position=box.spinning?moving:local,coord=box.entry.coord
      const along=Math.abs(position.x-coord.x*pitch)-8.24,up=Math.abs(position.y-coord.y*pitch)-8.24,front=Math.abs(position.z-coord.z*pitch)-8.24
      const distance=Math.hypot(Math.max(0,along),Math.max(0,up),Math.max(0,front))+Math.min(Math.max(along,up,front),0)-1.18
      best=Math.min(best,distance)
    }
    return best
  }
  getState(){
    return {move:this.move,angleDeg:this.angle/rad,activeCount:this.active.length,solved:this.solved&&Math.abs(this.angle)<1e-7,cubies:this.cubies.map(entry=>({coord:entry.coord.toArray(),quaternion:entry.cubie.quaternion.toArray()}))}
  }
}
