import {fbm,noise,smooth,clamp,type Context} from './kit.ts'

// A field study. equalSpacing=true removes irregular deposition only.
export function structure(ctx:Context,equalSpacing=false){
 const {width:w,height:h,sizeM:[sx,sy],seed:s}=ctx,n=w*h
 const bedding=new Float32Array(n),hardness=new Float32Array(n),joint=new Float32Array(n),susceptibility=new Float32Array(n)
 const count=Math.max(3,Math.round(sy/.086)),breaks=Math.max(2,Math.round(sx/.39))
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
   const u=(x+.5)/w,v=(y+.5)/h
   const folded=v+(fbm(u,v,2,3,s,4)-.5)*.086
   const t=count*folded+(equalSpacing?0:(noise(u,folded,2,Math.ceil(count/2),s+2)-.5)*1.25)
   const layer=Math.floor(t),a=t-layer
   bedding[i]=a
   hardness[i]=clamp(.16+.60*noise(u,layer/count,3,count,s+5)+.2*smooth(.35,.76,a))
   const q=breaks*u+(fbm(u,v,6,5,s+6)-.5)*.53
   const width=Math.max(.006,breaks/w)
   joint[i]=(1-smooth(0,width*2,Math.abs(q-Math.round(q))))*smooth(.28,.6,noise(u,v,6,4,s+8))
   susceptibility[i]=clamp((1-smooth(.29,.8,hardness[i]))*(.5+.5*noise(u,v,9,12,s+3))+.35*joint[i])
 }
 const editZone=susceptibility.map(x=>x>0?1:0)
 return {bedding,hardness,joint,susceptibility,editZone}
}
