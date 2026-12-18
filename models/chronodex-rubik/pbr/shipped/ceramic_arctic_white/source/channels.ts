/** Typed operators for material fields. Never use an 8-bit diagnostic image as input. */
import {clamp,wrap,type Context} from './kit.ts'
import {warpField} from './fields.ts'

function size(c:Context){
  if(![c.width,c.height].every(d=>Number.isInteger(d)&&d>0&&d<=4096)||
     !c.sizeM.every(d=>Number.isFinite(d)&&d>0))throw RangeError('Invalid field grid')
  return c.width*c.height
}
function check(a:Float32Array,n:number){
  if(!(a instanceof Float32Array)||a.length!==n)throw RangeError('Expected matching Float32Array')
  for(let i=0;i<n;i++)if(!Number.isFinite(a[i]))throw RangeError('Nonfinite field sample')
}

/** Apply one metric offset to many channels, without touching the originals.
 * axis() resamples undirected material labels modulo π. It does not transform
 * a tangent through the Jacobian. Use the resulting height for normals. */
export function pullback(ctx:Context,offset:{dxM:Float32Array,dyM:Float32Array}){
  const n=size(ctx),{width:w,height:h,sizeM:[sx,sy]}=ctx
  const {dxM,dyM}=offset
  check(dxM,n);check(dyM,n)
  let moving=false
  for(let i=0;i<n;i++){
    if(Math.abs(dxM[i])>sx*8||Math.abs(dyM[i])>sy*8)throw RangeError('Displacement exceeds eight tile periods')
    if(dxM[i]||dyM[i])moving=true
  }
  function nearest(i:number){
    const x=Math.round(i%w+dxM[i]*w/sx),y=Math.round(Math.floor(i/w)+dyM[i]*h/sy)
    return wrap(y,h)*w+wrap(x,w)
  }
  function scalar(v:Float32Array){
    check(v,n)
    return moving?warpField(ctx,v,dxM,dyM,1):v.slice()
  }
  function rgb(v:Float32Array){
    check(v,n*3)
    if(!moving)return v.slice()
    const result=new Float32Array(3*n)
    for(let c=0;c<3;c++){
      const plane=scalar(Float32Array.from({length:n},(_,i)=>v[3*i+c]))
      for(let i=0;i<n;i++)result[3*i+c]=plane[i]
    }
    return result
  }
  function labels(ids:Uint32Array){
    if(!(ids instanceof Uint32Array)||ids.length!==n)throw RangeError('Expected matching Uint32Array labels')
    return moving?ids.map((_,i)=>ids[nearest(i)]):ids.slice()
  }
  function axis(v:Float32Array){
    check(v,n)
    if(!moving)return v.slice()
    const a=scalar(v.map(t=>Math.cos(2*t))),b=scalar(v.map(t=>Math.sin(2*t)))
    return v.map((t,i)=>{
      if(!dxM[i]&&!dyM[i])return t
      if(a[i]**2+b[i]**2<1e-12)return v[nearest(i)]
      return .5*Math.atan2(b[i],a[i])
    })
  }
  return {scalar,rgb,labels,axis}
}

/** Adapter for a legacy 0..1 layer. Declare the range for any dimensioned
 * signal. Only this copy is mapped to [0,1], without quantizing the source. */
export function selectField<T extends object>(ctx:Context,fields:T,key:keyof T,range?:readonly [number,number]){
  const v=fields[key],n=size(ctx)
  if(!(v instanceof Float32Array))throw TypeError('Select a scalar field. Convert integer labels with labelMask.')
  check(v,n)
  if(!range){
    for(let i=0;i<n;i++)if(v[i]<0||v[i]>1)throw RangeError('Specify a finite range for an unnormalized field')
    return v.slice()
  }
  const [lo,hi]=range
  if(!(Number.isFinite(hi-lo)&&hi>lo))throw RangeError('Use a finite increasing range')
  return v.map(x=>clamp((x-lo)/(hi-lo)))
}
export function labelMask(ctx:Context,ids:Uint32Array,id:number){
  if(!(ids instanceof Uint32Array)||ids.length!==size(ctx)||!Number.isInteger(id)||id<0||id>0xffffffff)
    throw RangeError('Use matching Uint32Array labels and a valid integer ID')
  return Float32Array.from(ids,x=>Number(x===id))
}
