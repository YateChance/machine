type Context = {width:number,height:number,seed:number,params:Record<string,number>}

export default function generate({width,height,seed,params}:Context) {
  const {family,red,green,blue,gain,rough,metal,grain} = params
  const count=width*height
  const baseColorLinear=new Float32Array(count*3), roughness=new Float32Array(count)
  const metallic=new Float32Array(count), heightM=new Float32Array(count)
  const tau=Math.PI*2
  const noise=(index:number)=>{
    let bits=Math.imul(index+seed,0x45d9f3b)
    bits=Math.imul(bits^(bits>>>16),0x45d9f3b)
    return ((bits^(bits>>>16))>>>0)/4294967296-.5
  }
  for(let row=0;row<height;row++) for(let col=0;col<width;col++) {
    const index=row*width+col, across=(col+.5)/width, down=(row+.5)/height
    const fine=noise(index), lathe=noise(row+count), cross=noise(col+count*2)
    const flow=Math.sin(tau*(across*3+down*2))*.5+Math.cos(tau*(across*2-down*5))*.3
    let relief=fine, gloss=fine, tone=fine, depth=.000004, tint=0
    if(family===0){
      const pearl=Math.pow(fine+.5,11)
      relief=fine*.25+flow*.4; tone=pearl*.24+flow*.05; gloss=pearl*.6
    }else if(family===1){
      const warp=(across+down)*10, weft=(across-down+1)*10
      const over=(Math.floor(warp)-Math.floor(weft)+40)%4<2
      const bundle=over?warp:weft
      const crown=Math.sin(Math.PI*(bundle-Math.floor(bundle)))**.55
      const tow=Math.sin(tau*4*bundle)*.12+fine*.29
      relief=crown*.83+tow*.21; tone=(over?.49:-.28)*crown+tow-.43*(1-crown)
      gloss=tone*-.65+fine*.3; depth=.000065
    }else if(family===2||family===3){
      const toolMark=lathe*.82+fine*.25+Math.sin(tau*down*45)*.1
      relief=family===2?toolMark:.55*fine+.1*toolMark; gloss=relief; tone=relief*.42
      depth=family===2?.000009:.000004
    }else if(family===4){
      tint=Math.sin(tau*across+.4*flow)*.19; roughness[index]=rough
      relief=cross*.45+fine*.46; gloss=relief; tone=relief*.33+flow*.21
    }else{
      relief=fine+.16*flow; gloss=fine; tone=fine*.8+flow*.14; depth=.000023
    }
    const scale=gain*(1+grain*tone)
    baseColorLinear[index*3]=Math.min(1,red*scale*(1+tint))
    baseColorLinear[index*3+1]=Math.min(1,green*scale*(1-.25*Math.abs(tint)))
    baseColorLinear[index*3+2]=Math.min(1,blue*scale*(1-tint*1.65))
    heightM[index]=depth*relief
    roughness[index]=Math.min(.98,Math.max(.04,rough+gloss*.12))
    metallic[index]=metal
  }
  return {baseColorLinear,roughness,metallic,heightM}
}
