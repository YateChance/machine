import { BufferGeometry, Float32BufferAttribute } from 'three'
import { add, cross, dot, mul, sub } from '../kin.js'

export const blend = (from,to,amount)=>from+(to-from)*amount
export const patch = (map,left,bottom,right,top)=>(across,up,depth)=>map(blend(left,right,across),blend(bottom,top,up),depth)

function solid(map,points,faces,edges,thickness) {
  const outer = points.map(point=>map(...point,0)), inner = points.map(point=>map(...point,-thickness))
  const vertices = [...outer,...inner], count = points.length, indices = []
  for (const [first,second,third] of faces) indices.push(first,second,third,third+count,second+count,first+count)
  for (const edge of edges) {
    for (const [index,start] of edge.entries()) {
      const end = edge[(index+1)%edge.length], offset = vertices.length
      vertices.push(outer[start],inner[start],outer[end],inner[end])
      indices.push(offset,offset+1,offset+2,offset+2,offset+1,offset+3)
    }
  }
  let volume = 0
  for (let index=0;index<indices.length;index+=3) volume+=dot(vertices[indices[index]],cross(vertices[indices[index+1]],vertices[indices[index+2]]))
  if (volume<0) indices.reverse()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(vertices.flat(),3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function panel(map,columns=12,rows=12,thickness=7) {
  const points=[],faces=[],border=[],stride=columns+1
  for (let row=0;row<=rows;row++) for (let column=0;column<=columns;column++) {
    const first=points.length
    points.push([column/columns,row/rows])
    if (column<columns&&row<rows) faces.push([first,first+1,first+stride],[first+1,first+stride+1,first+stride])
  }
  for (let index=0;index<columns;index++) border.push(index)
  for (let index=0;index<rows;index++) border.push(stride*index+columns)
  for (let index=columns;index>0;index--) border.push(stride*rows+index)
  for (let index=rows;index>0;index--) border.push(stride*index)
  return solid(map,points,faces,[border],thickness)
}

export function outline([left,bottom,right,top,radius=0],steps=20) {
  const points=[]
  for (let edge=0;edge<4;edge++) for (let index=0;index<steps;index++) {
    const amount=index/steps
    const [horizontal,vertical]=[[amount,0],[1,amount],[1-amount,1],[0,1-amount]][edge]
    const corner = value=>Math.max(radius,Math.min(1-radius,value))
    const center=[corner(horizontal),corner(vertical)],delta=sub([horizontal,vertical],center)
    const [across,up]=radius?add(center,mul(delta,radius/Math.hypot(...delta))):[horizontal,vertical]
    points.push([blend(left,right,across),blend(bottom,top,up)])
  }
  return points
}

export function surround(map,outside,inside,gauge,rows=4,steps=20) {
  const outer=outline(outside,steps),count=outer.length,points=[],faces=[],edges=[outer.map((_,index)=>index)]
  const center=[(outside[0]+outside[2])/2,(outside[1]+outside[3])/2]
  const inner=inside?outline(inside,steps):outer.map(()=>center)
  for (let row=0;row<=rows;row++) {
    const ratio=row/(rows+(inside?0:1))
    for (let index=0;index<count;index++) {
      const start=points.length,next=row*count+(index+1)%count
      points.push(add(outer[index],mul(sub(inner[index],outer[index]),ratio)))
      if (row<rows) faces.push([start,next,start+count],[next,next+count,start+count])
      else if (!inside) faces.push([start,next,(rows+1)*count])
    }
  }
  if (inside) edges.push(inner.map((_,index)=>rows*count+index).reverse())
  else points.push(center)
  return solid(map,points,faces,edges,gauge)
}

export function windowSet(frame,seal,pane,map,opening,edge=[.022,.022],steps=20,grille=false) {
  const [left,bottom,right,top,radius]=opening
  const inset = gap=>[left+gap*edge[0],bottom+gap*edge[1],right-gap*edge[0],top-gap*edge[1],radius]
  frame.mesh(surround(map,[0,0,1,1],opening,10,4,steps))
  const offset = amount=>(across,up,depth)=>map(across,up,depth+amount)
  seal.mesh(surround(offset(2),inset(.035),inset(1),14,2,steps))
  if (!grille) pane.mesh(surround(offset(-1),inset(1.035),null,6,10,steps))
  else {
    const inner=inset(1.32)
    pane.mesh(surround(offset(-1),inset(1.035),inner,6,2,steps))
    for (let index=0;index<14;index++) {
      const height=(index+.5)/14,corner=Math.max(0,radius-Math.min(height,1-height))
      const margin=radius-Math.sqrt(radius**2-corner**2)
      pane.mesh(panel((along,up,depth)=>map(blend(inner[0],inner[2],blend(margin+.003,.997-margin,along)),blend(inner[1],inner[3],height+.022*(up-.5)),depth-2),10,1,4))
    }
  }
}
