import {clamp,wrap,type Context} from './kit.ts'

/** Sample at pixel centres. u,v increase to the right and down (image space). */
export function field(ctx:Context, fn:(u:number,v:number,i:number)=>number) {
  const {width:w,height:h}=ctx, out=new Float32Array(w*h)
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++)out[i]=fn((x+.5)/w,(y+.5)/h,i)
  return out
}

/** Backward sampling of a periodic scalar map. Signed vector components times amountM. */
export function warpField(ctx:Context,src:Float32Array,dx:Float32Array,dy:Float32Array,amountM:number) {
  const {width:w,height:h,sizeM:[sx,sy]}=ctx
  if(![src,dx,dy].every(a=>a.length===w*h)||!Number.isFinite(amountM))throw Error('Invalid warp field dimensions or amountM')
  const out=new Float32Array(w*h)
  for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i++){
    const x=k+dx[i]*amountM*w/sx,y=j+dy[i]*amountM*h/sy
    const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b
    const x0=wrap(a,w),x1=(x0+1)%w,y0=wrap(b,h)*w,y1=(y0+w)%(w*h)
    out[i]=(src[y0+x0]*(1-u)+src[y0+x1]*u)*(1-v)+(src[y1+x0]*(1-u)+src[y1+x1]*u)*v
  }
  return out
}

function check(n:number){
  if(!Number.isSafeInteger(n)||n<2||n>0x40000000||(n&(n-1)))throw Error('FFT size must be a power of two >= 2')
}
/** In-place radix-2 transform, inverse includes 1/N. */
export function fft(re:Float64Array,im:Float64Array,inverse=false){
  const n=re.length
  check(n)
  if(im.length!==n||im===re)throw Error('Expected separate real/imaginary arrays of equal length')
  for(let i=1,j=0;i<n;i++){
    let b=n>>1
    while(j&b){j^=b;b>>=1}
    j^=b
    if(j>i){
      const r=re[i],s=im[i]
      re[i]=re[j];im[i]=im[j];re[j]=r;im[j]=s
    }
  }
  for(let span=2;span<=n;span*=2){
    const phase=(inverse?2:-2)*Math.PI/span
    const c=Math.cos(phase),s=Math.sin(phase)
    for(let base=0;base<n;base+=span){
      let a=1,b=0
      for(let k=base;k<base+span/2;k++){
        const l=k+span/2
        const r=re[l]*a-im[l]*b,t=re[l]*b+im[l]*a
        re[l]=re[k]-r; im[l]=im[k]-t; re[k]+=r; im[k]+=t
        const next=a*c-b*s
        b=a*s+b*c;a=next
      }
    }
  }
  if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}
}

function phaseHash(x:number,y:number,seed:number) {
  let z=Math.imul(x,0x45d9f3b)^Math.imul(y,0x93e59a5b)^seed
  z=Math.imul(z^(z>>>16),0x7feb352d)
  z=Math.imul(z^(z>>>15),0x846ca68b)
  return ((z^(z>>>16))>>>0)/4294967296
}

/** Synthesize a stationary periodic field with power proportional to f^-beta.
 * stretch>1 lengthens motifs along angle, in radians clockwise from +x.
 * Half-pixel phase keeps samples aligned with field(). No DC or Nyquist bins. */
export function spectral(ctx:Context,options:{
  minM:number;maxM:number;beta?:number;stretch?:number;angle?:number;seed?:number
}){
  const {width:w,height:h,sizeM:[sx,sy]}=ctx
  const {minM,maxM,beta=2,stretch=1,angle=0,seed=ctx.seed}=options
  check(w);check(h)
  if(![minM,maxM,beta,stretch,angle,sx,sy].every(Number.isFinite)||
     !(maxM>minM&&minM>0&&stretch>=1&&beta>=0&&beta<=8&&sx>0&&sy>0&&Number.isInteger(seed)))
    throw Error('Expected 0 < minM < maxM, stretch >= 1, 0 <= beta <= 8 and integer seed')
  const re=new Float64Array(w*h),im=new Float64Array(w*h)
  const c=Math.cos(angle),s=Math.sin(angle)
  let power=0
  for(let y=0;y<h/2;y++)for(let x=y?1-w/2:1;x<w/2;x++){
    const a=x/sx,b=y/sy
    const f=Math.hypot((a*c+b*s)*stretch,b*c-a*s)
    if(f<1/maxM||f>1/minM)continue
    const amplitude=(f*maxM)**(-beta/2)
    const phase=Math.PI*(2*phaseHash(x,y,seed)+x/w+y/h)
    const i=y*w+wrap(x,w),j=wrap(-y,h)*w+wrap(-x,w)
    re[i]=re[j]=amplitude*Math.cos(phase)
    im[i]=amplitude*Math.sin(phase); im[j]=-im[i]
    power+=2*amplitude*amplitude
  }
  if(!power)throw Error('Empty spectral band. Increase maxM, reduce stretch or raise resolution.')
  for(let i=0;i<w*h;i+=w)fft(re.subarray(i,i+w),im.subarray(i,i+w),true)
  const col=new Float64Array(h),imag=new Float64Array(h),out=new Float32Array(w*h)
  const scale=w*h/(7*Math.sqrt(power))
  for(let x=0;x<w;x++){
    for(let y=0;y<h;y++){col[y]=re[y*w+x];imag[y]=im[y*w+x]}
    fft(col,imag,true)
    for(let y=0;y<h;y++)out[y*w+x]=clamp(.5+col[y]*scale)
  }
  return out
}
