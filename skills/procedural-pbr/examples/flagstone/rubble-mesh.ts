// A periodic Delaunay mesh gives triangular wedges. Remove shared sides
// until compact groups of wedges form the larger pieces of the paving.
import {stream, type Context} from './kit.ts'
import {lattice} from './lattice.ts'

type Vertex={x:number,y:number,id:number}
type Loop=Vertex[]
const cross=(a:Vertex,b:Vertex,c:Vertex)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
const length=(a:Vertex,b:Vertex)=>Math.hypot(b.x-a.x,b.y-a.y)
function dist2(x:number,y:number,p:Vertex){
  const u=x-p.x,v=y-p.y
  return (u-Math.round(u))**2+(v-Math.round(v))**2
}

function triangulate(seed:number,n:number){
  const next=stream(seed,'rubble/knots'),sites:Loop=[]
  for(let id=0;id<n;id++){
    let best=-1,x=0,y=0
    for(let trial=0;trial<5;trial++){
      const u=next(),v=next()
      let score=1
      for(const p of sites)score=Math.min(score,dist2(u,v,p))
      if(score>best){best=score;x=u;y=v}
    }
    sites.push({x,y,id})
  }
  // A bound on empty disk radii, even between grid samples. Only nearby
  // periodic images can lie on the same empty circle as the first vertex.
  let radius=0
  for(let j=0;j<12;j++)for(let i=0;i<12;i++){
    let d=1
    for(const p of sites)d=Math.min(d,dist2(i/12,j/12,p))
    radius=Math.max(radius,Math.sqrt(d)+Math.SQRT2/24)
  }
  const loops:Loop[]=[]
  for(const a of sites){
    const near:Loop=[]
    for(const p of sites)if(p.id>a.id){
      for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
        const b={x:p.x+i,y:p.y+j,id:p.id}
        if(length(a,b)<=2*radius)near.push(b)
      }
    }
    for(let i=0;i<near.length;i++)for(let j=i+1;j<near.length;j++){
      const b=near[i],c=near[j],det=2*cross(a,b,c)
      if(b.id===c.id||Math.abs(det)<1e-10)continue
      const x=b.x-a.x,y=b.y-a.y,u=c.x-a.x,v=c.y-a.y
      const s=x*x+y*y,t=u*u+v*v
      const dx=(v*s-y*t)/det,dy=(x*t-u*s)/det,r2=dx*dx+dy*dy
      if(r2>radius*radius||Math.abs(dx)>.5||Math.abs(dy)>.5)continue
      if(sites.some(p=>dist2(a.x+dx,a.y+dy,p)<r2-1e-10))continue
      loops.push(det>0?[a,b,c]:[a,c,b])
    }
  }
  return loops
}

// Opposite sides may belong to different copies of the tile. Translate
// the second loop into the first one's frame before comparing its shape.
function combine(a:Loop,i:number,b:Loop,j:number){
  const u=a[(i+1)%a.length].x-b[j].x,v=a[(i+1)%a.length].y-b[j].y
  const poly:Loop=[]
  for(let k=1;k<a.length;k++)poly.push(a[(i+k)%a.length])
  for(let k=1;k<b.length;k++){
    const p=b[(j+k)%b.length]
    poly.push({id:p.id,x:p.x+u,y:p.y+v})
  }
  return poly
}
function merge(loops:Loop[],count:number,seed:number){
  const next=stream(seed,'rubble/grouping')
  const weights=loops.map(()=>.58+.84*next())
  let left=loops.length
  while(left>count){
    const sides=new Map<string,{index:number,edge:number}>()
    let best=0,first=-1,second=-1,winner:Loop=[]
    for(let index=0;index<loops.length;index++){
      const a=loops[index]
      for(let i=0;i<a.length;i++){
        const p=a[i],q=a[(i+1)%a.length]
        const dx=Math.round((q.x-p.x)*1e6),dy=Math.round((q.y-p.y)*1e6)
        const other=sides.get(q.id+'/'+p.id+'/'+(-dx)+'/'+(-dy))
        if(!other){
          sides.set(p.id+'/'+q.id+'/'+dx+'/'+dy,{index,edge:i})
          continue
        }
        const b=loops[other.index]
        if(a.length+b.length>9||a===b)continue
        const poly=combine(a,i,b,other.edge)
        let area=0,perimeter=0,notch=0
        for(let k=0;k<poly.length;k++){
          const x=poly[k],y=poly[(k+1)%poly.length],len=length(x,y)
          area+=cross(poly[0],x,y)
          perimeter+=len
          for(const z of poly)notch=Math.max(notch,-cross(x,y,z)/len)
        }
        // Extremely concave unions would lose their tips when dressed.
        if(notch>.22/Math.sqrt(count))continue
        const compact=6*area/(perimeter*perimeter)
        const score=weights[index]*weights[other.index]*compact**2*length(p,q)
          /((poly.length-2)**.56*(1+40*notch)*(1+.032*(area*count)**2))
        if(score>best){best=score;first=index;second=other.index;winner=poly}
      }
    }
    if(first<0)break
    loops[first]=winner
    loops[second]=[]
    left--
  }
  return loops.filter(a=>a.length)
}

type Line={nx:number,ny:number,offset:number,round:number}
type Stone={x:number,y:number,id:number,lines:Line[]}
export function rubbleMesh(ctx:Context){
  const {seed,params:p,sizeM:[sx,sy]}=ctx
  const count=Math.max(8,Math.min(96,Math.round(p.stoneCount??24)))
  const slabs=merge(triangulate(seed,Math.round(count*1.14)),count,seed)
  const grid=24,bins=Array.from({length:grid*grid},()=>[] as Stone[])
  const gap=(p.jointMm??18)*.0005
  for(const [id,poly] of slabs.entries()){
    const next=stream(seed,'rubble/rim/'+id)
    const xs=poly.map(p=>p.x),ys=poly.map(p=>p.y)
    const cx=xs.reduce((a,b)=>a+b,0)/poly.length,cy=ys.reduce((a,b)=>a+b,0)/poly.length
    const lines:Line[]=[],inset=gap*(.66+.8*next())
    for(let k=0;k<poly.length;k++){
      const a=poly[k],b=poly[(k+1)%poly.length]
      const dx=(b.x-a.x)*sx,dy=(b.y-a.y)*sy,len=Math.hypot(dx,dy)
      const nx=dy/len,ny=-dx/len
      const offset=(a.x-cx)*sx*nx+(a.y-cy)*sy*ny-inset*(.73+.62*next())
      lines.push({nx,ny,offset,round:(.018+.067*next()**2)*Math.sqrt(24/count)})
    }
    const padX=Math.min(.5,.055/sx),padY=Math.min(.5,.055/sy)
    const x0=Math.min(...xs)-padX,x1=Math.max(...xs)+padX
    const y0=Math.min(...ys)-padY,y1=Math.max(...ys)+padY
    for(let j=-Math.floor(y1);j<=-Math.floor(y0);j++)for(let i=-Math.floor(x1);i<=-Math.floor(x0);i++){
      const stone={x:cx+i,y:cy+j,id,lines}
      const top=Math.max(0,Math.floor((y0+j)*grid)),bottom=Math.min(grid-1,Math.floor((y1+j)*grid))
      const start=Math.max(0,Math.floor((x0+i)*grid)),end=Math.min(grid-1,Math.floor((x1+i)*grid))
      for(let y=top;y<=bottom;y++)for(let x=start;x<=end;x++)bins[y*grid+x].push(stone)
    }
  }
  const broad=lattice(ctx,8,9,601),shear=lattice(ctx,11,7,602)
  const chip=lattice(ctx,37,41,604),cut=lattice(ctx,52,46,605)
  const tear=lattice(ctx,183,171,608),grain=lattice(ctx,373,329,609)
  const result={x:0,y:0,id:0,distance:0}
  return (u:number,v:number)=>{
    const a=broad(u,v),b=shear(u,v)
    const s=chip(u+.021*b,v+.017*a),t=cut(u-.018*a,v+.021*b)
    const x=u+(.042*a+.011*s)/sx,y=v+(.038*b+.01*t)/sy
    const q=x-Math.floor(x),r=y-Math.floor(y)
    let best=-.04
    for(const stone of bins[Math.floor(r*grid)*grid+Math.floor(q*grid)]){
      const dx=(q-stone.x)*sx,dy=(r-stone.y)*sy
      let d=Infinity
      for(const line of stone.lines){
        const edge=line.offset-line.nx*dx-line.ny*dy
        const e=Math.max(0,line.round-Math.abs(d-edge))
        d=Math.min(edge,d)-e*e/(4*line.round)
        if(d<=best)break
      }
      if(d<=best)continue
      const nick=tear(u+stone.id*.181+.004*s,v+.003*t)
      d-=.006*(.5+nick)**2+.0024*(.5+grain(u+.001*nick,v+stone.id*.252))
      if(d<=best)continue
      result.x=dx;result.y=dy;result.id=stone.id;best=d
    }
    result.distance=best
    return result
  }
}
