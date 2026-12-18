// A weighted cell in the torus is clipped in its site's local frame. Split a
// few larger cells, dress each piece separately and preserve its frame on wrap.
import { stream, type Context } from './kit.ts'
import { lattice } from './lattice.ts'

type Point={x:number,y:number}
type Site=Point & {weight:number}
type Line={nx:number,ny:number,offset:number}
type Face=Point & {id:number,lines:Line[]}

function clip(poly:Point[],nx:number,ny:number,offset:number) {
  const out:Point[]=[]
  if(poly.length<3)return out
  let a=poly[poly.length-1],da=offset-nx*a.x-ny*a.y
  for(const b of poly){
    const db=offset-nx*b.x-ny*b.y
    if((da>0)!==(db>0)){
      const t=da/(da-db)
      out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
    }
    if(db>0)out.push(b)
    a=b; da=db
  }
  return out
}
function area(poly:Point[]){
  let sum=0
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length]
    sum+=a.x*b.y-b.x*a.y
  }
  return .5*sum
}

// A short best-candidate search keeps the smallest slabs usable. It neither
// assumes regular courses nor places a privileged starting point at a corner.
function sites(seed:number,n:number){
  const next=stream(seed,'slab sites'),points:Site[]=[]
  for(let k=0;k<n;k++){
    let best=-1,x=0,y=0
    for(let trial=0;trial<7;trial++){
      const u=next(),v=next()
      let nearest=1
      for(const q of points){
        const a=Math.abs(u-q.x),b=Math.abs(v-q.y)
        nearest=Math.min(nearest,Math.min(a,1-a)**2+Math.min(b,1-b)**2)
      }
      if(nearest>best){best=nearest;x=u;y=v}
    }
    points.push({x,y,weight:.13*(next()-.5)/n})
  }
  return points
}

function cell(p:Site,sites:Site[]){
  let poly=[{x:-.55,y:-.55},{x:.55,y:-.55},{x:.55,y:.55},{x:-.55,y:.55}]
  for(const q of sites)for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
    if(p===q&&!u&&!v)continue
    const x=q.x+u-p.x,y=q.y+v-p.y
    if(x*x+y*y>1.2)continue
    const nx=1.08*x-.13*y,ny=.92*y-.13*x
    poly=clip(poly,nx,ny,.5*(x*nx+y*ny+p.weight-q.weight))
  }
  return poly
}

function split(poly:Point[],next:()=>number){
  const angle=next()*Math.PI,nx=Math.cos(angle),ny=Math.sin(angle)
  const proj=poly.map(p=>p.x*nx+p.y*ny)
  const cut=Math.min(...proj)+(Math.max(...proj)-Math.min(...proj))*(.33+.29*next())
  return [clip(poly,nx,ny,cut),clip(poly,-nx,-ny,-cut)]
}

// Blunt corners before applying the joint allowance. Changing the allowance
// then moves the sides without re-rolling the piece's colour or bedding.
function dress(poly:Point[],next:()=>number){
  let out=poly
  for(let i=0;i<poly.length;i++){
    const a=poly[(i+poly.length-1)%poly.length],b=poly[i],c=poly[(i+1)%poly.length]
    const r=Math.hypot(a.x-b.x,a.y-b.y),s=Math.hypot(c.x-b.x,c.y-b.y)
    if(Math.min(r,s)<.0001)continue
    const chip=.005+.024*next()**1.5+(next()<.22?.035*next():0)
    const t=Math.min(chip/r,.44),f=Math.min(chip*(.46+next())/s,.38)
    const px=b.x+(a.x-b.x)*t,py=b.y+(a.y-b.y)*t
    const dx=b.x+(c.x-b.x)*f-px,dy=b.y+(c.y-b.y)*f-py
    out=clip(out,dy,-dx,dy*px-dx*py)
  }
  return out
}

export function createLayout(ctx:Context){
  const {seed,params:p,sizeM:[sx,sy]}=ctx
  const count=Math.max(6,Math.min(96,Math.round(p.stoneCount??24)))
  const halfGap=.0005*(p.jointMm??18)
  const numSplits=Math.round(count*.21),points=sites(seed,count-numSplits)
  const cells=points.map((point,index)=>({point,index,poly:cell(point,points)}))
  const splitIds=new Set(cells.slice().sort((a,b)=>area(b.poly)-area(a.poly))
    .slice(0,numSplits).map(c=>c.index))
  const grid=32, bins=Array.from({length:grid*grid},()=>[] as Face[])
  function place(poly:Point[],origin:Site,id:number){
    const next=stream(seed,'dressing/'+id)
    const outline=dress(poly,next)
    if(area(outline)<1e-5)return
    const xs=outline.map(p=>p.x),ys=outline.map(p=>p.y)
    const cx=xs.reduce((s,x)=>s+x,0)/xs.length,cy=ys.reduce((s,y)=>s+y,0)/ys.length
    const allowance=.75+.42*next(),lines:Line[]=[]
    for(let k=0;k<outline.length;k++){
      const a=outline[k],b=outline[(k+1)%outline.length]
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
      if(len<1e-6)continue
      const nx=dy/len,ny=-dx/len
      const inset=halfGap*Math.hypot(nx/sx,ny/sy)*allowance*(.68+.60*next())
      lines.push({nx,ny,offset:nx*(a.x-cx)+ny*(a.y-cy)-inset})
    }
    const x0=Math.min(...xs)-.07,x1=Math.max(...xs)+.07
    const y0=Math.min(...ys)-.07,y1=Math.max(...ys)+.07
    for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
      const x=origin.x+u,y=origin.y+v
      const left=Math.max(0,Math.floor((x+x0)*grid)),right=Math.min(grid-1,Math.floor((x+x1)*grid))
      const top=Math.max(0,Math.floor((y+y0)*grid)),bottom=Math.min(grid-1,Math.floor((y+y1)*grid))
      const face={id,x:x+cx,y:y+cy,lines}
      for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++)bins[j*grid+i].push(face)
    }
  }
  for(const {point,index,poly} of cells){
    const parts=splitIds.has(index)?split(poly,stream(seed,'cleave/'+index)):[poly]
    parts.forEach((part,j)=>place(part,point,index*2+j))
  }
  const lowX=lattice(ctx,8,9,17),midX=lattice(ctx,33,29,19),fineX=lattice(ctx,117,126,23)
  const lowY=lattice(ctx,10,8,27),midY=lattice(ctx,29,36,29),fineY=lattice(ctx,122,113,31)
  const spall=lattice(ctx,74,67,109)
  const result={id:0,distance:0,cx:0,cy:0}
  return (u:number,v:number)=>{
    const a=u+.022*lowX(u,v)+.008*midX(u,v)+.0027*fineX(u,v)
    const b=v+.020*lowY(u,v)+.007*midY(u,v)+.0029*fineY(u,v)
    const x=a-Math.floor(a),y=b-Math.floor(b)
    let best=-.05
    for(const face of bins[Math.floor(y*grid)*grid+Math.floor(x*grid)]){
      const dx=x-face.x,dy=y-face.y
      let d=Infinity
      for(const line of face.lines){
        d=Math.min(d,line.offset-line.nx*dx-line.ny*dy)
        if(d<=best)break
      }
      if(d<=best)continue
      d-=.003*(.5+spall(u+face.id*.113,v-face.id*.057))**2
      if(d<=best)continue
      best=d
      result.id=face.id;result.cx=dx;result.cy=dy
    }
    result.distance=best
    return result
  }
}
