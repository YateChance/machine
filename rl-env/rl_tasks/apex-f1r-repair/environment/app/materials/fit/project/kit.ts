/** Surface contract. Pixel centres; row zero corresponds to v=1. SI units. */
export type Context = {
  width:number; height:number; sizeM:[number,number]; seed:number; params:Record<string,number>
}
export type Surface = {
  baseColorLinear:Float32Array; heightM:Float32Array; roughness:Float32Array; metallic:Float32Array
  ao?:Float32Array; detailNormalTS?:Float32Array; debug?:Record<string, Float32Array>
}
export type Generate = (ctx:Context)=>Surface|Promise<Surface>
export const wrap = (i:number,n:number) => ((i % n) + n) % n
export const clamp = (x:number)=>Math.max(0,Math.min(1,x))
export function smooth(lo:number,hi:number,t:number) {
  const s = clamp((t-lo)/(hi-lo))
  return s*s*(3-2*s)
}
export function roundedBox(x:number,y:number,hx:number,hy:number,r:number) {
  const a=Math.abs(x)-hx+r, b=Math.abs(y)-hy+r
  return Math.sqrt(Math.max(0,a)**2+Math.max(0,b)**2)+Math.min(Math.max(a,b),0)-r
}
/** Optional linear-light pigment calibration. Only four global scalars are needed
 * to rebuild the colour response. Geometry and physical maps remain independent. */
export function tintPigment(rgb:Float32Array,p:Record<string,number>){
  const {tintR=1,tintG=1,tintB=1,tintS=1}=p
  if(tintR===1&&tintG===1&&tintB===1&&tintS===1)return rgb
  for(let i=0;i<rgb.length;i+=3){
    const r=rgb[i],g=rgb[i+1],b=rgb[i+2],grey=.2126*r+.7152*g+.0722*b
    rgb[i]=clamp(tintR*(grey+tintS*(r-grey)))
    rgb[i+1]=clamp(tintG*(grey+tintS*(g-grey)))
    rgb[i+2]=clamp(tintB*(grey+tintS*(b-grey)))
  }
  return rgb
}
function mix32(v:number) {
  v=Math.imul(v^(v>>>16),0x7feb352d)
  v=Math.imul(v^(v>>>15),0x846ca68b)
  return (v^(v>>>16))>>>0
}
export function stream(seed:number,name:string){
  let s = seed|0
  for(let i=0;i<name.length;i++) s = mix32(s ^ name.charCodeAt(i))
  return () => mix32(s=(s+0x9e3779b9)|0)/4294967296
}
function lattice(ix:number,iy:number,seed:number) {
  return mix32(Math.imul(ix,0x35a2d97b)^Math.imul(iy,0x63d83595)^seed)/4294967296
}
/** nx, ny are positive integer cells per tile. */
export function noise(x:number,y:number,nx:number,ny:number,seed:number) {
  const a=x*nx,b=y*ny,i=Math.floor(a),j=Math.floor(b)
  const x0=wrap(i,nx),y0=wrap(j,ny),x1=(x0+1)%nx,y1=(y0+1)%ny
  const u=smooth(0,1,a-i),v=smooth(0,1,b-j)
  return (lattice(x0,y0,seed)*(1-u)+lattice(x1,y0,seed)*u)*(1-v)
       + (lattice(x0,y1,seed)*(1-u)+lattice(x1,y1,seed)*u)*v
}
export function fbm(x:number,y:number,nx:number,ny:number,seed:number,octaves=4,gain=.5) {
  let f=0,total=0,weight=1
  for(let o=0;o<octaves;o++,nx*=2,ny*=2,weight*=gain){
    f+=noise(x,y,nx,ny,seed+o*13007)*weight
    total+=weight
  }
  return f/total
}
/** Separable circular sliding sum. */
export function blur(src:Float32Array,w:number,h:number,r:number) {
  if (!Number.isInteger(r)||r<0||w*h!==src.length) throw Error('invalid blur radius or size')
  const tmp=new Float32Array(src.length), out=new Float32Array(src.length)
  function pass(a:Float32Array,b:Float32Array,n:number,lines:number,stride:number,step:number){
    for (let j=0;j<lines;j++) {
      const k=j*step
      let sum=0
      for(let i=-r;i<=r;i++)sum+=a[k+wrap(i,n)*stride]
      for(let i=0;i<n;i++){
        b[k+i*stride]=sum/(2*r+1)
        sum+=a[k+wrap(i+r+1,n)*stride]-a[k+wrap(i-r,n)*stride]
      }
    }
  }
  pass(src,tmp,w,h,1,w); pass(tmp,out,h,w,w,1)
  return out
}
/** Signed normalized RGB. Optional detail is a signed tangent-space normal, combined by slope. */
export function normals(a:Float32Array,c:Context,detail?:Float32Array) {
  const {width:w,height:h,sizeM:[sx,sy]}=c
  const rgb=new Float32Array(w*h*3)
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    const j=k*3
    let nx=(a[x===0?k+w-1:k-1]-a[x===w-1?k-w+1:k+1])*w/(2*sx)
    let ny=(a[y===h-1?x:k+w]-a[y===0?k+w*(h-1):k-w])*h/(2*sy)
    if(detail){
      if(!(detail[j+2]>0) || Math.abs(Math.hypot(detail[j],detail[j+1],detail[j+2])-1)>.02)
        throw Error('invalid detail normal at pixel '+k)
      nx+=detail[j]/detail[j+2]; ny+=detail[j+1]/detail[j+2]
    }
    const z=1/Math.sqrt(nx*nx+ny*ny+1)
    rgb[j]=nx*z; rgb[j+1]=ny*z; rgb[j+2]=z
  }
  return rgb
}
/** Height-field horizon estimate. Only local self-occlusion, 1 = open. */
export function occlusion(a:Float32Array,c:Context,radiusM=.035) {
  const {width:w,height:h,sizeM:[sx,sy]}=c
  const out=new Float32Array(a.length)
  const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]]
  for(const [dx,dy] of dirs){
    const step=Math.hypot(dx*sx/w,dy*sy/h)
    const horizon=new Float32Array(a.length)
    for(let r=1;r*step<=radiusM;r*=2) {
      const offset=wrap(dx*r,w),dist=r*step
      for(let y=0,k=0;y<h;y++) {
        let q=wrap(y+r*dy,h)*w+offset
        for(let x=0;x<w;x++,q++,k++) {
          if(x+offset===w)q-=w
          const slope=(a[q]-a[k])/dist
          if (slope>horizon[k]) horizon[k]=slope
        }
      }
    }
    for(let k=0;k<a.length;k++){
      const m=horizon[k]
      out[k]+=(1-.86*m/Math.sqrt(1+m*m))/dirs.length
    }
  }
  return out
}
