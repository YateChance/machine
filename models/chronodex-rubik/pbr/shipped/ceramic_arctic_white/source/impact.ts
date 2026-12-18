/** Sparse edge fractures on a periodic grid of rectangular pieces. Supply the
 * host's own layout and surface response. Use this profile for brittle breaks.
 * Broad abrasion, soft dents and free-form interior delamination need other profiles. */
import {type Context,clamp,noise,smooth,stream,wrap} from './kit.ts'

/** Row-major piece ID. Sides 0..3 are left, right, top, bottom. Along is
 * the offset from the edge centre in half-spans, increasing right or down. */
export type ImpactSite={tileId:number;side:number;along:number;rank:number}
export type ImpactPoint={id:number;dxM:number;dyM:number;hxM:number;hyM:number}
type Placement={
 cols:number;rows:number;stagger?:number;positionSeed?:number;key?:string
 /** Fraction of pieces struck. A nonzero value selects at least one piece. */
 density?:number
}
type Profile={
 shapeSeed?:number;key?:string
 /** Opacity and depth multiplier in 0..1. Zero keeps sites but disables all damage. */
 strength?:number
 /** Nonnegative depth multiplier. Zero retains all masks. */
 depthScale?:number
 /** Inward offsets from the torn outline at which the section starts and
  * reaches full coverage. [0,0] exposes the entire cut. */
 sectionInsetM?:readonly [number,number]
}
export type ImpactOptions=Placement & Profile & {
 jitter?:number;samples?:number
 /** Nominal half-length of a major break. Smaller nicks are drawn in proportion. */
 sizeM?:number
}
type Facet={x:number;y:number;cos:number;sin:number;rx:number;ry:number;a:number;b:number;c:number;d:number;tip:number}
type Line={x:number;y:number;dx:number;dy:number;inv:number;width:number}

// Each physical joint can receive an impact from only one side. For staggered
// rows, reserve both neighbours that could overlap the struck edge.
export function placeImpacts({cols,rows,stagger=0,positionSeed=0,density=.36,key='impact'}:Placement){
 if(!Number.isInteger(cols)||!Number.isInteger(rows)||cols<1||rows<1||cols*rows>65536)
   throw RangeError('Use a positive integer grid of at most 65536 pieces')
 if(!Number.isFinite(stagger)||!Number.isSafeInteger(positionSeed))throw RangeError('Check stagger and integer positionSeed')
 if(!Number.isFinite(density)||density<0||density>1)throw RangeError('density must be in 0..1')
 const random=stream(positionSeed,key+'/locations')
 const order=Uint32Array.from({length:cols*rows},(_,i)=>i)
 const count=density===0?0:Math.max(1,Math.round(order.length*density))
 if(!count)return []
 const used=new Int8Array(order.length).fill(-1)
 const index=new Int32Array(order.length)
 const sites:ImpactSite[]=[]
 const majorSides=[0,0,0,0]
 function blocked(id:number,side:number){
   const x=id%cols,y=Math.floor(id/cols)
   if(side<2)return used[wrap(x+(side?1:-1),cols)+y*cols]===(side^1)
   const row=wrap(y+(side===2?-1:1),rows)
   const offset=(stagger%cols)*(row-y)
   for(let k=Math.floor(offset);k<=Math.ceil(offset);k++){
     if(used[wrap(x+k,cols)+row*cols]===(side^1))return true
   }
   return false
 }
 for(let i=0;i<order.length;i++){
   const j=i+Math.floor(random()*(order.length-i)),tileId=order[j]
   order[j]=order[i];order[i]=tileId
   const first=Math.floor(random()*4)
   let side=-1
   // Spread the most recognisable impacts over different edge directions.
   for(let z=0;z<4;z++){
     const next=(first+z)%4
     if(!blocked(tileId,next)&&(side<0||i%4===0&&majorSides[next]<majorSides[side]))side=next
   }
   if(side<0){
     // With a full ring of neighbours, shift the contiguous run of left-facing
     // strikes to the right. The run must end before this unassigned piece.
     // Solve the entire grid once, so changing density only takes a prefix.
     const rowStart=tileId-tileId%cols
     for(let j=1;j<cols;j++){
       const next=rowStart+(tileId+j)%cols
       if(used[next]!==0)break
       sites[index[next]].side=1
       used[next]=1
     }
     side=1
   }
   index[tileId]=i
   if(i%4===0)majorSides[side]++
   used[tileId]=side
   const nearCorner=random()<.28
   const along=(random()>.5?1:-1)*(nearCorner?.74+.18*random():.72*random())
   sites.push({tileId,side,along,rank:i})
 }
 return sites.slice(0,count)
}

type ShapeOptions=Profile & {sizeM:number;pitchM:number;aaM:number}
function profile({shapeSeed=0,key='impact',sizeM,pitchM,aaM,strength=1,depthScale=1,sectionInsetM=[0,0]}:ShapeOptions){
 if(!Number.isSafeInteger(shapeSeed))throw RangeError('Use an integer shapeSeed')
 if(!Number.isFinite(strength)||strength<0||strength>1)throw RangeError('strength must be in 0..1')
 if(!Number.isFinite(depthScale)||!Number.isFinite(Math.fround(depthScale))||depthScale<0)
   throw RangeError('Use a finite nonnegative depthScale')
 if(!(sizeM>0&&sizeM<=pitchM*.3&&aaM>0)||!Number.isFinite(sizeM+pitchM+aaM)||sizeM**4===0||!Number.isFinite(sizeM**4))
   throw RangeError('Use a positive aaM and sizeM up to 30% of the narrowest pitchM')
 const [inner,full]=sectionInsetM
 if(sectionInsetM.length!==2||!Number.isFinite(inner+full)||inner<0||full<inner)
   throw RangeError('sectionInsetM must contain two ordered nonnegative offsets')
 return {shapeSeed,key,sizeM,pitchM,aaM,strength,depthScale,inner,full}
}

/** Sample one chosen edge without a grid. Supply the local piece coordinates,
 * two centred texture values (typically ±0.5) and a coverage weight in 0..1.
 * A null result contributes zero. Distance to the host silhouette and clipping
 * are the caller's responsibility. aaM is the half-width of the filter. */
export function impactShape(site:ImpactSite,options:ShapeOptions){
 if(!Number.isSafeInteger(site.tileId)||site.tileId<0||!Number.isInteger(site.side)||site.side<0||site.side>3||
    !Number.isSafeInteger(site.rank)||site.rank<0||!Number.isFinite(site.along)||Math.abs(site.along)>1)
   throw RangeError('Invalid impact site')
 return makeShape(site,profile(options))
}

// A broad asymmetric break with oblique planes, torn satellites and short splits.
function makeShape(site:ImpactSite,settings:ReturnType<typeof profile>){
 const {shapeSeed,key,sizeM:nominal,pitchM:unit,aaM:aa,strength,depthScale,inner,full}=settings
 const {tileId,side,along}=site
 const r=stream(shapeSeed,key+'/fracture/'+tileId)
 const major=site.rank%4===0
 const length=nominal*(major?.94+.35*r():.28+.47*r())
 const reach=length*(.43+.32*r())
 const depth=Math.min(.00215,unit*.015,reach*(.19+.14*r()))
 const facets:Facet[]=[],splits:Line[]=[]
 function facet(x:number,y:number,rx:number,ry:number,angle:number){
   facets.push({x,y,rx,ry,cos:Math.cos(angle),sin:Math.sin(angle),
     a:.55+.38*r(),b:.45+.53*r(),c:.54+.4*r(),d:.55+.44*r(),tip:.68+.32*r()})
 }
 const tilt=(r()-.5)*.87
 facet(0,.17*reach,length,reach,tilt)
 for(let i=0;i<8;i++){
   const dx=(r()*2-1)*length*1.21,dy=reach*(.15+.56*r())+dx*tilt
   const scale=.08+.33*r()
   facet(dx,dy,scale*length,reach*(.13+.5*r()),tilt+(r()-.5)*1.3)
 }
 // A few secondary flakes separated from the main shoulder.
 for(let i=0;i<4;i++){
   const t=(r()>.5?1:-1)*(.75+r()*.98)
   facet(t*length,r()*.45*reach,length*(.06+r()*.15),reach*(.08+r()*.23),r()-.5)
 }
 let extent=2.2*length
 function trace(x:number,y:number,angle:number,n:number,width:number,branch:boolean){
   const heading=angle
   for(let i=0;i<n;i++){
     angle+=.26*(heading-angle)+(r()-.5)*1.06
     const step=length*(.15+.31*r()),dx=step*Math.sin(angle),dy=step*Math.cos(angle)
     splits.push({x,y,dx,dy,inv:1/(step*step),width:width*(1-.86*i/n)})
     x+=dx;y+=dy;extent=Math.max(extent,Math.abs(x),Math.abs(y))
     if(branch&&i===3)trace(x,y,angle+(r()<.5?-1:1)*1.18,4,width*.64,false)
   }
 }
 if(major||r()<.3)trace((r()-.5)*length,.24*reach,(r()-.5)*1.82,major?10:6,Math.min(.00054,.054*reach),true)
 if(major)trace(.67*length,.23*reach,tilt+.64,5,.00033,false)
 extent+=.002
 return (p:ImpactPoint,pore=0,chipGrain=0,weight=1)=>{
   if(!strength||p.id!==tileId)return null
   if(!(p.hxM>0&&p.hyM>0)||!Number.isFinite(p.dxM+p.dyM+p.hxM+p.hyM+pore+chipGrain+weight)||weight<0||weight>1)
     throw RangeError('Expected positive half-spans, finite coordinates and grain, and weight in 0..1')
   const vertical=side<2
   const tangent=vertical?p.dyM:p.dxM,span=vertical?p.hyM:p.hxM
   const a=tangent-along*span
   const b=(vertical?p.hxM:p.hyM)-(side%2?1:-1)*(vertical?p.dxM:p.dyM)
   if(Math.abs(a)>extent||b>extent)return null
   // Measure impact exposure separately from the final cutout.
   const A=a/length,B=b/reach
   const impactMask=weight*strength*(1-smooth(.75,3,A*A+.75*B*B))
   let best=-Infinity,plane=0
   if(Math.abs(A)<2.25&&B<2.5){
     for(const f of facets){
       const du=a-f.x,dv=b-f.y
       const X=(du*f.cos+dv*f.sin)/f.rx,Y=(dv*f.cos-du*f.sin)/f.ry
       const signed=(1-Math.max(Math.abs(X),Math.abs(Y), f.a*X+f.b*Y, -f.c*X+f.d*Y,
            -.78*X-.73*Y,.67*X-.88*Y))*Math.min(f.rx,f.ry)
       if(signed>best){
         best=signed
         plane=f.tip*clamp(.69+.2*X-.43*Y+.35*Math.min(1,f.rx/length))
       }
     }
   }
   const torn=best+(.76*pore+.61*chipGrain)*Math.min(.0018,reach*.27)
   const cut=smooth(-aa,aa,torn)
   const core=smooth(-aa+inner,aa+full,torn)
   let line=0
   for(const l of splits){
     const x0=a-l.x,y0=b-l.y,t=clamp((x0*l.dx+y0*l.dy)*l.inv)
     const X=x0-l.dx*t,Y=y0-l.dy*t
     const dist2=X*X+Y*Y
     if(dist2<(l.width+aa)**2)line=Math.max(line,Math.min(1,l.width/aa)*smooth(0,l.width+aa,l.width+aa-Math.sqrt(dist2)))
   }
   const fractureDepthM=weight*strength*(depth*cut*clamp(.27+.72*plane+.21*pore)+.00019*line*(1-cut))*depthScale
   return {impactMask,chipMask:weight*strength*cut,sectionMask:weight*strength*core,
     split:weight*strength*line*(1-cut),fractureDepthM}
 }
}

/** Build once when the host already has a supersampling loop. The lookup
 * uses integer piece IDs and local metric coordinates, never rasterised IDs. */
export function impactSampler(ctx:Context,options:ImpactOptions){
 const {width:w,height:h,sizeM:[sx,sy],seed}=ctx
 const {cols,rows,jitter=0,positionSeed=seed,shapeSeed=seed,samples=Math.max(w,h)<=512?3:2}=options
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>4096||h>4096||
    !Number.isFinite(sx+sy)||sx<=0||sy<=0||!Number.isSafeInteger(seed))throw RangeError('Check dimensions and seed')
 if(!Number.isInteger(samples)||samples<1||samples>4)throw RangeError('Use 1..4 subsamples per axis')
 if(!Number.isFinite(jitter)||jitter<0||jitter>.95)throw RangeError('jitter must be in 0..0.95')
 const sites=placeImpacts({...options,positionSeed})
 const pitchM=Math.min(sx/cols*(1-jitter),sy/rows),sizeM=options.sizeM??Math.min(.019,pitchM*.1)
 const aaM=.62*Math.min(sx/w,sy/h)/samples
 const settings=profile({...options,shapeSeed,sizeM,pitchM,aaM})
 const shapes=new Array<ReturnType<typeof makeShape>>(cols*rows)
 if(settings.strength)for(const site of sites)shapes[site.tileId]=makeShape(site,settings)
 function sample(p:ImpactPoint,pore=0,chipGrain=0,weight=1){
   if(!Number.isInteger(p.id)||p.id<0||p.id>=shapes.length)throw RangeError('Invalid piece ID')
   return shapes[p.id]?.(p,pore,chipGrain,weight)??null
 }
 return {sites,samples,aaM,sample}
}

/** Standalone raster path. For example, edgeImpacts(ctx,grid,tileSampler(ctx,grid)).
 * The sampler must repeat in UV and return a signed distance negative inside.
 * pieceId is the centre sample. Masks and positive penetration depth in metres
 * integrate subsamples, so a boundary texel can include adjacent pieces. */
export function edgeImpacts(ctx:Context,options:ImpactOptions,pieceAt:(u:number,v:number)=>ImpactPoint & {distanceM:number}){
 const {width:w,height:h}=ctx,seed=options.shapeSeed??ctx.seed
 const {sites,samples:S,aaM:aa,sample}=impactSampler(ctx,options)
 const inv=1/(S*S),buf=()=>new Float32Array(w*h)
 const pieceId=new Uint32Array(w*h),impactMask=buf(),chipMask=buf(),sectionMask=buf(),fractureDepthM=buf(),split=buf()
 function point(u:number,v:number){
   const p=pieceAt(u,v)
   if(!Number.isInteger(p.id)||p.id<0||p.id>=options.cols*options.rows||
      !(p.hxM>0&&p.hyM>0)||!Number.isFinite(p.dxM+p.dyM+p.hxM+p.hyM+p.distanceM))
     throw RangeError('Expected an integer piece ID, positive half-spans and finite metric coordinates')
   return p
 }
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
   const u=(x+.5)/w,v=(y+.5)/h,centre=point(u,v)
   pieceId[k]=centre.id
   if(!sites.length||options.strength===0)continue
   const pore=noise(u,v,463,469,seed+440)-.5,grain=noise(u,v,237,245,seed+597)-.5
   let impact=0,chipped=0,section=0,depth=0,crack=0
   for(let j=0;j<S;j++)for(let i=0;i<S;i++){
     const p=S===1?centre:point((x+(i+.5)/S)/w,(y+(j+.5)/S)/h)
     if(p.distanceM>=aa)continue
     const hit=sample(p,pore,grain,inv*smooth(-aa,aa,-p.distanceM))
     if(!hit)continue
     impact+=hit.impactMask;chipped+=hit.chipMask;section+=hit.sectionMask
     depth+=hit.fractureDepthM;crack+=hit.split
   }
   impactMask[k]=clamp(impact);chipMask[k]=clamp(chipped);sectionMask[k]=clamp(section)
   fractureDepthM[k]=depth;split[k]=clamp(crack)
 }
 return {pieceId,sites,impactMask,chipMask,sectionMask,fractureDepthM,split}
}
