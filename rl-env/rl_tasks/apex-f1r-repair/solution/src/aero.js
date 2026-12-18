import { BufferGeometry, Float32BufferAttribute, Raycaster, Vector3 } from 'three'
import { mount } from './assembly.js'
import { cylinder, ring, vec, skin, units } from './geometry.js'
import { multiSectionLoft, naca4Airfoil } from '../templates/kit/hs/surfaces.js'

export const sides=[-1,1]
export const hand=side=>side>0?'L':'R'
export const phase2='P2 / fitted to P1 datums'
export const addTo=(model,system,parent=model.root)=>(id,name,path,position,rotation,options={})=>model.part(parent,system,id,name,path,position,rotation,{source:phase2,...options})
export const samples=(count,fn)=>Array.from({length:count+1},(_,index)=>fn(index/count,index))
export function level(mesh,across,depth,fromAbove=true) {
  mesh.updateWorldMatrix(true,true)
  const ray=new Raycaster(new Vector3(across,fromAbove?2400:-800,depth),new Vector3(0,fromAbove?-1:1,0))
  const result=ray.intersectObject(mesh,true)[0]
  if (!result) throw Error(`No mounting face on ${mesh.name}: ${across} / ${depth}`)
  return result.point.y
}
export function wing(span,count,section,code='2412') {
  const foil=naca4Airfoil(code,28,1)
  const rows=samples(count,fraction=>{
    const across=(2*fraction-1)*span
    const [depth,base,chord,rise]=section(Math.abs(across)/span)
    const profile2D=foil.map(([along,up])=>[base+rise*(along+.25)-up*chord,depth-(along+.25)*chord])
    return {point:vec([across,0,0]),profile2D}
  })
  const shape=multiSectionLoft(rows,{...units,initialNormal:vec([0,1,0])})
  shape.userData.airfoil={code,sections:count+1,span:span*2}
  return shape
}
export function stud(frame,axis,radius=4,finish='titanium') {
  mount(frame,ring(radius,radius*.46,1.5,axis,20,.3),finish)
  mount(frame,cylinder(radius*.45,1.4,axis,6),'graphite')
}
export function interpolate(values,position) {
  const index=Math.max(0,Math.min(values.length-2,Math.floor(position)))
  const fraction=position-index
  const previous=values[Math.max(0,index-1)],first=values[index],last=values[index+1],next=values[Math.min(values.length-1,index+2)]
  return first.map((value,column)=>{
    const tangent=(last[column]-previous[column])*.5,exit=(next[column]-value)*.5,difference=last[column]-value
    return value+fraction*(tangent+fraction*(3*difference-2*tangent-exit+fraction*(tangent+exit-2*difference)))
  })
}
export const spline=(stations,steps=5)=>samples((stations.length-1)*steps,portion=>interpolate(stations,portion*(stations.length-1)))
export function panel(rows,thickness,vertical=false) {
  const backs=rows.map(row=>{
    return row.map(([across,up,depth],index)=>{
      if (vertical) return [across,up-thickness,depth]
      const prev=row[Math.max(index-1,0)],next=row[Math.min(row.length-1,index+1)]
      const acrossRun=next[0]-prev[0],rise=next[1]-prev[1],factor=thickness/Math.hypot(acrossRun,rise)
      return [across+rise*factor,up-acrossRun*factor,depth]
    })
  })
  const vertices=[]
  const quad=(first,second,third,fourth)=>vertices.push(...first,...second,...third,...third,...fourth,...first)
  for (let row=1;row<rows.length;row++) {
    const last=rows[row-1],next=rows[row],under=backs[row-1],back=backs[row]
    for (let column=1;column<next.length;column++) {
      quad(last[column-1],last[column],next[column],next[column-1])
      quad(under[column-1],back[column-1],back[column],under[column])
      if(row===1) quad(under[column-1],under[column],last[column],last[column-1])
      if(row===rows.length-1) quad(next[column-1],next[column],back[column],back[column-1])
    }
    quad(last[0],next[0],back[0],under[0])
    quad(under.at(-1),back.at(-1),next.at(-1),last.at(-1))
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3))
  return geometry
}
