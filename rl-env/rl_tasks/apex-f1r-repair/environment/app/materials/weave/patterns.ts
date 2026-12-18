/** Periodic patterns in metres. (u,v) increases right and down, sampled at texel centres.
 * Build a sampler or a layout once per material, outside the pixel loop. */
import { clamp, smooth, stream, wrap, roundedBox, type Context } from './kit.ts'

export type PatternPoint = {id:number, u:number, v:number, variation:number}
type GridOptions = {cols:number, rows:number, jitter?:number, key?:string}
type TileOptions = GridOptions & {
  stagger?:number, gapM?:number, radiusM?:number, phase?:[number,number]
}
type ScatterOptions = {minDistanceM:number, attempts?:number, limit?:number, key?:string}
type DiskOptions = {radiusM:number, jitter?:number}
type CrackOptions = {
  count?:number, lengthM?:number, widthM?:number, depth?:number, roughness?:number,
  branchChance?:number, angleRad?:number, spreadRad?:number, key?:string
}

function integer(n:number,max:number,field:string,min=1) {
  if(!Number.isInteger(n)||n<min||n>max)throw RangeError(field+' out of range')
}
function range(n:number,min:number,max:number,field:string){
  if(!Number.isFinite(n)||n<min||n>max)throw RangeError(field+' out of range')
}
function dimensions(c:Context) {
  const [sx,sy]=c.sizeM
  if(!Number.isFinite(sx+sy)||sx<=0||sy<=0||!Number.isSafeInteger(c.seed))throw RangeError('invalid sizeM or seed')
  integer(c.width,4096,'width'); integer(c.height,4096,'height')
  // Squared distances are compared in physical units. Reject numeric overflow
  // and underflow before they can invalidate neighbor tests or raster bounds.
  const lo=Math.min(sx/c.width,sy/c.height),hi=Math.max(sx,sy)
  if(lo**4===0||!Number.isFinite((8*hi)**4))throw RangeError('invalid physical scale')
  return {sx,sy,w:c.width,h:c.height,aa:.5*Math.max(sx/c.width,sy/c.height)}
}
function rasterBudget(w:number,h:number){
  let remaining=Math.min(256e6,64*w*h+1e6)
  return (width:number,height:number)=>{
    remaining-=width*height
    if(!(remaining>=0))throw RangeError('excessive raster coverage: check metre units and density')
  }
}
function grid(c:Context,cols:number,rows:number) {
  const d=dimensions(c)
  integer(cols,65536,'cols'); integer(rows,65536,'rows')
  if(cols*rows>2_000_000)throw RangeError('too many cells')
  return {...d,dx:d.sx/cols,dy:d.sy/rows}
}

/** All SDFs are negative inside. k is a nonnegative rounding width in the input units. */
export function sdfUnion(a:number,b:number,k=0){
  if(!Number.isFinite(a)||!Number.isFinite(b)||!Number.isFinite(k)||k<0)throw RangeError('invalid SDF')
  const h=Math.max(0,k-Math.abs(a-b))
  return Math.min(a,b)-(h>0?h*h/(4*k):0)
}
export const sdfIntersect=(a:number,b:number,k=0)=>-sdfUnion(-a,-b,k)
export const sdfCut=(a:number,b:number,k=0)=>-sdfUnion(-a,b,k)

/** One jittered site per cell. Distances are to the first and second sites in the
 * infinite repeated pattern. Edge distance is the closest half-plane boundary,
 * not the F2-F1 approximation. IDs identify sites modulo the tile period. */
export function worley(c:Context,{cols,rows,jitter=.9,key='cells'}:GridOptions) {
  const {sx,sy,dx,dy}=grid(c,cols,rows)
  range(jitter,0,1,'jitter')
  const offsetRng=stream(c.seed,key+'/sites'), attrRng=stream(c.seed,key+'/values')
  // Every point is within D of a site. From a query at d1, walking straight
  // away from its site must meet a bisector within D-d1. A winning competitor
  // is thus at most 2D-d1 away. This also bounds the F2 search.
  const D=Math.hypot(dx,dy),mx=Math.ceil(2*D/dx),my=Math.ceil(2*D/dy)
  if(Math.max(mx,my)>128)throw RangeError('worley: use less elongated physical cells')
  const stride=cols+2*mx,span=stride*(rows+2*my)
  if(span>4_000_000)throw RangeError('worley: reduce grid or aspect ratio')
  const xs=new Float64Array(span),ys=new Float64Array(span),ids=new Uint32Array(span)
  const values=Float32Array.from({length:cols*rows},attrRng)
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const i=(y+my)*stride+x+mx
    xs[i]=(x+.5+(offsetRng()-.5)*jitter)*dx
    ys[i]=(y+.5+(offsetRng()-.5)*jitter)*dy
  }
  for(let y=-my;y<rows+my;y++)for(let x=-mx;x<cols+mx;x++){
    const ix=wrap(x,cols),iy=wrap(y,rows),i=(y+my)*stride+x+mx
    const base=(iy+my)*stride+ix+mx
    ids[i]=iy*cols+ix
    xs[i]=xs[base]+(x-ix)*dx;ys[i]=ys[base]+(y-iy)*dy
  }
  const neighbors:{offset:number,lower:number}[]=[]
  for(let y=-my;y<=my;y++)for(let x=-mx;x<=mx;x++){
    const lower=(Math.max(0,Math.abs(x)-1)*dx)**2+(Math.max(0,Math.abs(y)-1)*dy)**2
    if(lower<=4*D*D)neighbors.push({offset:y*stride+x,lower})
  }
  neighbors.sort((a,b)=>a.lower-b.lower)
  return (u:number,v:number)=>{
    if(!Number.isFinite(u)||!Number.isFinite(v))throw RangeError('invalid coordinates')
    const s=u-Math.floor(u),t=v-Math.floor(v),px=s*sx,py=t*sy
    const origin=(Math.min(rows-1,Math.floor(t*rows))+my)*stride+Math.min(cols-1,Math.floor(s*cols))+mx
    let a=-1,b=-1,d1=Infinity,d2=Infinity
    for(const item of neighbors){
      if(item.lower>d2)break
      const j=origin+item.offset, x=px-xs[j],y=py-ys[j],d=x*x+y*y
      if(d<d1||(d===d1&&ids[j]<ids[a])){d2=d1;b=a;d1=d;a=j}
      else if(d<d2||(d===d2&&ids[j]<ids[b])){d2=d;b=j}
    }
    const f1M=Math.sqrt(d1),f2M=Math.sqrt(d2)
    let edgeM=Math.max(0,D-f1M),stop2=(f1M+2*edgeM)**2
    for(const item of neighbors){
      if(item.lower>stop2)break
      const j=origin+item.offset
      if(j===a)continue
      const x=px-xs[j],y=py-ys[j],d=x*x+y*y
      if(d>stop2)continue
      const vx=xs[j]-xs[a],vy=ys[j]-ys[a],gap=d-d1
      const denom2=4*(vx*vx+vy*vy)
      if(gap*gap<edgeM*edgeM*denom2){
        edgeM=gap/Math.sqrt(denom2)
        stop2=(f1M+2*edgeM)**2
      }
    }
    return {id:ids[a],secondId:ids[b],variation:values[ids[a]],f1M,f2M,edgeM,dxM:px-xs[a],dyM:py-ys[a]}
  }
}

/** Staggered masonry or planks. Width jitter moves shared joints, never overlaps
 * adjacent pieces. phase is the UV offset, stagger is a fraction of the pitch. */
export function tileSampler(c:Context,{
  cols,rows,jitter=0,stagger=0,gapM=0,radiusM=0,phase=[0,0],key='tiles'
}:TileOptions){
  const {dx,dy,aa}=grid(c,cols,rows)
  range(jitter,0,.95,'jitter')
  if(![stagger,...phase].every(Number.isFinite)||phase.length!==2)throw RangeError('invalid tile phase or stagger')
  const minPitch=Math.min(dx*(1-jitter),dy)
  range(gapM,0,minPitch,'gapM')
  if(gapM===minPitch)throw RangeError('gapM consumes the tile')
  range(radiusM,0,.5*(minPitch-gapM),'radiusM')
  const seamRng=stream(c.seed,key+'/joints'),attrRng=stream(c.seed,key+'/values')
  const shifts=Float64Array.from({length:cols*rows},()=>jitter*(seamRng()-.5))
  const values=Float32Array.from({length:cols*rows},attrRng)
  const hyM=(dy-gapM)*.5,phaseX=phase[0]%1,phaseY=phase[1]%1
  function sampleRow(u:number,y:number,iy:number) {
    const row=wrap(iy,rows)
    const x=(u+phaseX)*cols+(stagger%cols)*row
    let ix=Math.floor(x)
    const joint=(i:number)=>i+shifts[row*cols+wrap(i,cols)]
    if(x<joint(ix))ix--
    else if(x>=joint(ix+1))ix++
    const left=joint(ix),right=joint(ix+1), id=row*cols+wrap(ix,cols)
    const dxM=(x-(left+right)*.5)*dx,dyM=(y-iy-.5)*dy
    const hxM=((right-left)*dx-gapM)*.5
    const distanceM=roundedBox(dxM,dyM,hxM,hyM,radiusM)
    return {id,variation:values[id],dxM,dyM,hxM,hyM,distanceM,mask:1-smooth(-aa,aa,distanceM)}
  }
  return (u:number,v:number)=>{
    if(!Number.isFinite(u)||!Number.isFinite(v))throw RangeError('invalid coordinates')
    const y=(v%1+phaseY)*rows,iy=Math.floor(y)
    const tile=sampleRow(u%1,y,iy)
    // A rounded corner beside a staggered joint may be farther than the
    // straight edge in the next row. Include it to keep the gap SDF continuous.
    if(tile.distanceM>dy-Math.abs(tile.dyM)-hyM){
      const other=sampleRow(u%1,y,iy+(tile.dyM<0?-1:1))
      if(other.distanceM<tile.distanceM)return other
    }
    return tile
  }
}

/** Bridson-style blue-noise placement on a physical torus. Distances do not
 * depend on output resolution. 'limit' is an upper bound, not a promised count. */
export function poissonDisk(c:Context,{minDistanceM:r,attempts=24,limit=100_000,key='poisson'}:ScatterOptions){
  const {sx,sy}=dimensions(c)
  range(r,Number.MIN_VALUE,Math.min(sx,sy),'minDistanceM')
  integer(attempts,256,'attempts');integer(limit,1_000_000,'limit')
  const nx=Math.ceil(Math.SQRT2*sx/r),ny=Math.ceil(Math.SQRT2*sy/r)
  if(nx*ny>8_000_000)throw RangeError('poissonDisk: increase minimum spacing')
  const bins=new Int32Array(nx*ny)
  const rx=Math.ceil(r*nx/sx),ry=Math.ceil(r*ny/sy)
  const random=stream(c.seed,key+'/position'),attr=stream(c.seed,key+'/values')
  const points:PatternPoint[]=[],active:number[]=[]
  function add(u:number,v:number){
    const x=Math.floor(u*nx),y=Math.floor(v*ny)
    for(let j=-ry;j<=ry;j++)for(let i=-rx;i<=rx;i++){
      const id=bins[wrap(y+j,ny)*nx+wrap(x+i,nx)]-1
      if(id<0)continue
      const du=Math.abs(u-points[id].u),dv=Math.abs(v-points[id].v)
      if((Math.min(du,1-du)*sx)**2+(Math.min(dv,1-dv)*sy)**2<r*r)return false
    }
    const id=points.length
    points.push({id,u,v,variation:attr()})
    active.push(id);bins[y*nx+x]=id+1
    return true
  }
  add(random(),random())
  while(points.length<limit&&active.length){
    const k=Math.floor(random()*active.length),center=points[active[k]]
    let found=false
    for(let attempt=0;attempt<attempts;attempt++){
      const a=random()*2*Math.PI,d=r*Math.sqrt(1+3*random())
      if(add(wrap(center.u+Math.cos(a)*d/sx,1),wrap(center.v+Math.sin(a)*d/sy,1))){found=true;break}
    }
    if(!found){active[k]=active[active.length-1];active.pop()}
  }
  return points
}

/** Draw antialiased circular grains by visiting only their boxes. The highest
 * visible cap wins overlapping pixels. profile is a unit hemisphere, not metres. */
export function rasterDisks(c:Context,points:readonly PatternPoint[],{radiusM,jitter=0}:DiskOptions){
  const {w,h,sx,sy,aa}=dimensions(c)
  range(radiusM,Number.MIN_VALUE,Math.min(sx,sy)/2,'radiusM')
  range(jitter,0,1,'jitter')
  const spend=rasterBudget(w,h)
  const mask=new Float32Array(w*h),profile=new Float32Array(w*h),variation=new Float32Array(w*h)
  for(const p of points){
    if(!Number.isFinite(p.u)||!Number.isFinite(p.v))throw RangeError('invalid point')
    range(p.variation,0,1,'variation')
    const cx=wrap(p.u,1)*sx,cy=wrap(p.v,1)*sy
    const r=radiusM*(1-jitter*p.variation)
    if(r*r===0)continue
    const left=Math.ceil((cx-r-aa)*w/sx-.5),right=Math.floor((cx+r+aa)*w/sx-.5)
    const top=Math.ceil((cy-r-aa)*h/sy-.5),bottom=Math.floor((cy+r+aa)*h/sy-.5)
    spend(right-left+1,bottom-top+1)
    for(let y=top;y<=bottom;y++){
      const y2=((y+.5)*sy/h-cy)**2,row=wrap(y,h)*w
      for(let x=left;x<=right;x++){
        const d2=((x+.5)*sx/w-cx)**2+y2
        if(d2>=(r+aa)**2)continue
        const a=(1-smooth(-aa,aa,Math.sqrt(d2)-r))*Math.min(1,r*r/(aa*aa))
        const z=Math.sqrt(Math.max(0,1-d2/(r*r)))*a
        const i=row+wrap(x,w)
        if(z>profile[i]||(z===0&&profile[i]===0&&a>mask[i])){
          profile[i]=z;variation[i]=p.variation
        }
        if(a>mask[i])mask[i]=a
      }
    }
  }
  return {mask,profile,variation}
}

/** Midpoint-displaced, tapering, branching polylines. Segment endpoints remain
 * unwrapped until rasterization, so crossing a seam never draws a long chord. */
export function recursiveCracks(c:Context,options:CrackOptions={}){
  const {w,h,sx,sy,aa}=dimensions(c)
  const scale=Math.min(sx,sy)
  const {count=6,lengthM=.4*scale,widthM=.003*scale,depth=6,roughness=.22,branchChance=.38,
    angleRad=0,spreadRad=Math.PI,key='cracks'}=options
  integer(count,2048,'count',0);integer(depth,11,'depth',0)
  range(lengthM,Number.MIN_VALUE,4*scale,'lengthM')
  range(widthM,Number.MIN_VALUE,scale/2,'widthM')
  range(roughness,0,.48,'roughness');range(branchChance,0,1,'branchChance')
  range(spreadRad,0,Math.PI,'spreadRad')
  if(!Number.isFinite(angleRad))throw RangeError('invalid angleRad')
  const spend=rasterBudget(w,h)
  const out=new Float32Array(w*h)
  function stroke(ax:number,ay:number,bx:number,by:number,r0:number,r1:number){
    const dx=bx-ax,dy=by-ay,len2=dx*dx+dy*dy
    const halo=Math.max(r0,r1)+aa
    const left=Math.ceil((Math.min(ax,bx)-halo)*w/sx-.5),right=Math.floor((Math.max(ax,bx)+halo)*w/sx-.5)
    const top=Math.ceil((Math.min(ay,by)-halo)*h/sy-.5),bottom=Math.floor((Math.max(ay,by)+halo)*h/sy-.5)
    spend(right-left+1,bottom-top+1)
    for(let y=top;y<=bottom;y++){
      const py=(y+.5)*sy/h-ay,row=wrap(y,h)*w
      for(let x=left;x<=right;x++){
        const px=(x+.5)*sx/w-ax
        const t=len2?clamp((px*dx+py*dy)/len2):0,r=r0+t*(r1-r0)
        const d=Math.sqrt((px-t*dx)**2+(py-t*dy)**2)
        if(d>=r+aa)continue
        const a=(1-smooth(-aa,aa,d-r))*Math.min(1,r/aa)
        const i=row+wrap(x,w)
        if(a>out[i])out[i]=a
      }
    }
  }
  for(let id=0;id<count;id++){
    const name=key+'/'+id,rng=stream(c.seed,name+'/layout')
    const u=sx*rng(),v=sy*rng(),ang=angleRad+(rng()*2-1)*spreadRad
    const dirX=Math.cos(ang)*lengthM,dirY=Math.sin(ang)*lengthM
    const fork=stream(c.seed,name+'/fork')
    let branchId=0
    function split(ax:number,ay:number,bx:number,by:number,ra:number,rb:number,level:number,detail:()=>number,branch:boolean){
      if(!level){stroke(ax,ay,bx,by,ra,rb);return}
      const dx=bx-ax,dy=by-ay,offset=(detail()*2-1)*roughness
      const mx=(ax+bx)*.5-dy*offset,my=(ay+by)*.5+dx*offset
      const radius=(ra+rb)*.5*(.88+.24*detail())
      split(ax,ay,mx,my,ra,radius,level-1,detail,branch)
      split(mx,my,bx,by,radius,rb,level-1,detail,branch)
      if(!branch&&level>=depth-2){
        const n=branchId++
        if(fork()>=branchChance)return
        const side=stream(c.seed,name+'/side/'+n)
        const theta=(side()>.5?1:-1)*(.55+side()*.85)
        const span=.32+.42*side(),cs=Math.cos(theta)*span,sn=Math.sin(theta)*span
        split(mx,my,mx+dx*cs-dy*sn,my+dy*cs+dx*sn,radius*.72,0,level-1,side,true)
      }
    }
    split(u,v,u+dirX,v+dirY,widthM*.5,widthM*.055,depth,stream(c.seed,name+'/detail'),false)
  }
  return out
}
