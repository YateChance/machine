import { Cube, initialPattern, pitch } from '../kinematics/cube.js'
import { node, vec } from '../spec/bom-schema.js'
import { box, cable, cylinder, ellipsoid, plate, ring, tau } from './parts-factory.js'

export function buildRubik(bom,mat,hand) {
  const root = node(hand,[116,10,0],'Rubik 3×3×3')
  const cube = new Cube(root)
  const sub = 'rubiks_cube'
  const coreCell = cube.cells.find(cell => !cell.home.some(Boolean))
  const core = bom.part(sub,coreCell.group,'cube_core',['RC-001','六轴十字轴芯','Six-axis spider','frame','plastic',[35,35,35],8.2],[0,0,0],
    {chain:'cube',stage:5,travel:0,mate:'Spherical',locks:[]})
  ellipsoid(core.object,[8.5,8.5,8.5],mat.plastic)
  const names = ['','中心块','棱块','角块'], types = ['','Center','Edge','Corner']
  for(const [index,cell] of cube.cells.entries()) {
    if (cell === coreCell) continue
    const {home,group} = cell, degree = home.filter(Boolean).length, direction = vec(home).normalize().toArray()
    const id = 'cubie_'+String(index+1).padStart(2,'0')
    const tile = bom.part(sub,group,id,['RC-10'+degree,names[degree]+' '+(index+1),types[degree],'cubie','plastic',[pitch,pitch,pitch],2.73],[0,0,0],
      {host:core.id,chain:'cube',axis:direction,stage:degree===3?2:3,travel:degree*9,locks:[],mate:'Spherical'})
    box(tile.object,[18.53,18.53,18.53],1.62,mat.plastic)
    for (const [axis,sign] of home.entries()) {
      if (!sign) continue
      const normal = [0,0,0]
      normal[axis] = sign
      const color = mat.stickers[axis*2+(sign<0 ? 1:0)]
      plate(tile.object,[[-8,-8],[8,-8],[8,8],[-8,8]],[],.78,1.85,.25,color,vec(normal).multiplyScalar(9.36).toArray(),normal)
      if (degree !== 1) continue
      cylinder(core.object,2.75,10.5,mat.steel,vec(normal).multiplyScalar(11.6).toArray(),normal)
      const spring = bom.part(sub,group,'cube_spring_'+index,['RC-201','中心预压弹簧','Center spring','spring','spring',[7,7,9],.84],
        vec(normal).multiplyScalar(-8.8).toArray(),{host:core.id,chain:'cube',axis:normal,stage:4,travel:9,locks:[id],mate:'Prismatic'})
      core.meta.blockedBy.push(spring.id)
      const wound = Array.from({length:65},(_,step)=>[3.4*Math.cos(step*tau/10),3.4*Math.sin(step*tau/10),step/8-4])
      const helix = cable(spring.object,wound,.46,mat.steel,86,6)
      helix.quaternion.setFromUnitVectors(vec([0,0,1]),vec(normal))
      ring(spring.object,4.4,2.8,1.4,mat.brass,vec(normal).multiplyScalar(4).toArray(),normal)
    }
    core.meta.blockedBy.push(id)
  }
  for(const cell of cube.cells) {
    const part = bom.parts.get(cell.group.children[0].children[0].name)
    if (part === core) continue
    const degree = cell.home.filter(Boolean).length
    for(const other of cube.cells) {
      if (other.home.filter(Boolean).length !== degree+1) continue
      if (cell.home.every((value,index)=>!value || value===other.home[index])) part.meta.blockedBy.push(other.group.children[0].children[0].name)
    }
  }
  cube.reset(initialPattern)
  return cube
}
