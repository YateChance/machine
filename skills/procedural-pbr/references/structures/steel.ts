import {fbm,smooth,clamp,noise,type Context} from './kit.ts'

// Compare contact-dependent damage with a uniform silhouette. Keep scratches independent.
export function structure(ctx:Context,uniform=false){
 const {width:w,height:h,sizeM:[sx,sy],seed:s}=ctx,n=w*h
 const joint=new Float32Array(n),scratch=new Float32Array(n),risk=new Float32Array(n),editZone=new Float32Array(n)
 const cols=Math.max(1,Math.round(sx/.75)),rows=Math.max(1,Math.round(sy/.55))
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
   const u=(x+.5)/w,v=(y+.5)/h
   const a=u*cols,b=v*rows
   const d=Math.min(Math.abs(a-Math.round(a))*sx/cols,Math.abs(b-Math.round(b))*sy/rows)
   joint[i]=1-smooth(.002,.008,d)
   const phase=u*5+v*27
   scratch[i]=(1-smooth(.01,.09,Math.abs(phase-Math.round(phase))))*smooth(.55,.79,noise(u,v,7,12,s+2))
   const pressure=uniform ? .72:smooth(.29,.69,fbm(u,v,5,5,s+7))
   risk[i]=clamp((1-joint[i])*(pressure*(1-smooth(.008,.05,d))+.62*scratch[i]))
   editZone[i]=smooth(.02,.34,risk[i])
 }
 return {joint,scratch,risk,editZone}
}
