import {noise,wrap,smooth,type Context} from './kit.ts'

// Rotate the whole coordinate frame for vertical planks. Compare both flows at the same knots.
export function structure(ctx:Context,straight=false){
 const {width:w,height:h,seed:s}=ctx,n=w*h
 const board=new Float32Array(n),knot=new Float32Array(n),grain=new Float32Array(n),waxable=new Float32Array(n)
 const vertical=ctx.params.vertical===1
 const count=Math.max(2,Math.round(ctx.sizeM[vertical?0:1]/.18))
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
   const u=vertical?(y+.5)/h:(x+.5)/w,v=vertical?(x+.5)/w:(y+.5)/h
   const t=v*count,b=Math.floor(t),z=t-b-.5
   const k=noise(0,b/count,1,count,s+4),dx=wrap(u-k+.5,1)-.5,dz=z-.35*(k-.5)
   const r=Math.hypot(dx*count*5,dz*8)
   const bend=straight?0:dz*(1-smooth(.3,2.8,r))*.94
   const phase=z+bend+.07*(noise(u,v,3,count,s+1)-.5)
   const ring=Math.hypot(phase,.21+.09*Math.sin(2*Math.PI*(u+k)))
   const face=1-smooth(.47,.5,Math.abs(z))
   board[i]=face*(.3+.7*k)
   knot[i]=1-smooth(.35,1,r)
   grain[i]=face*(.5+.5*Math.sin(2*Math.PI*ring*18))
   waxable[i]=face*(1-.28*grain[i])*(1-.4*knot[i])
 }
 return {board,knot,grain,waxable}
}
