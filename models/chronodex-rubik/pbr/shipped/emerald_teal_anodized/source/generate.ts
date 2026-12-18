import type {Context,Surface} from './kit.ts'

export default function generate(ctx:Context):Surface {
  const {width,height,params,seed}=ctx
  const {kind,grain,gloss,exposure,metal,red,green,blue}=params
  const size=width*height, tau=2*Math.PI
  const baseColorLinear=new Float32Array(size*3),roughness=new Float32Array(size)
  const heightM=new Float32Array(size),metallic=new Float32Array(size).fill(metal)
  const linear=[red,green,blue].map(value=>value<=10?value/3294.6:((value/255+.055)/1.055)**2.4)
  const hash=(col:number,row:number)=>{
    let bits=Math.imul(col+seed,374761393)^Math.imul(row,668265263)
    bits=Math.imul(bits^(bits>>>13),1274126177)
    return ((bits^(bits>>>16))>>>0)/4294967296-.5
  }
  for(let row=0;row<height;row++) for(let col=0;col<width;col++) {
    const pixel=row*width+col,along=((col+.5)*4/width)%1,across=((row+.5)*4/height)%1
    const small=hash(Math.floor(along*128),Math.floor(across*128))
    const tooth=hash(Math.floor(along*64),Math.floor(across*64))
    const line=hash(3,Math.floor(across*128)),radius=Math.hypot(along-.5,across-.5)
    const tool=Math.sin(tau*across*32+Math.sin(tau*along)*.27)
    let signal=0,depth=0,variation=0
    if(kind===0){
      const scratch=Math.max(0,Math.cos(tau*(across*3+along))-.994)*90*Math.max(0,Math.cos(tau*along))
      signal=.5*small+.27*tooth-scratch;depth=1.9;variation=.018
    }else if(kind===1){
      signal=.88*line+.16*small+.15*tool+.25*hash(Math.floor(along*4),Math.floor(across*64));depth=4.8;variation=.18
    }else if(kind===2){
      signal=small*.44+tool*.26+line*.32;depth=3.1;variation=.08
    }else if(kind===3){
      signal=Math.sin(tau*radius*36)*.48+small*.24;depth=3.6;variation=.09
    }else if(kind===4){
      signal=small*.56+tooth*.29;depth=2.6;variation=.105
    }else{
      const dist=Math.hypot(along*6%1-.5,across*6%1-.5)
      signal=-(Math.max(0,1-(dist/.285)**2)**2)+small*.034;depth=46;variation=.13
    }
    heightM[pixel]=signal*depth*grain*1e-6
    roughness[pixel]=gloss-signal*.045*grain
    for(let channel=0;channel<3;channel++) baseColorLinear[pixel*3+channel]=Math.min(1,linear[channel]*exposure*(1+signal*variation*grain))
  }
  return {baseColorLinear,roughness,metallic,heightM}
}
