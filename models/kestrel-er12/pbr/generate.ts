type Context = { width:number, height:number, seed:number, params:Record<string, number> }

export default function generate({width,height,seed,params}:Context) {
  const {family,red,green,blue,rough,metal,grain,reliefUm}=params
  const size=width*height
  const baseColorLinear=new Float32Array(size*3),roughness=new Float32Array(size)
  const metallic=new Float32Array(size),heightM=new Float32Array(size)
  const noise=(index:number)=>{
    let bits=Math.imul(index+seed,0x45d9f3b)
    bits=Math.imul(bits^(bits>>>16),0x45d9f3b)
    return ((bits^(bits>>>16))>>>0)/4294967296-.5
  }
  const brushed=[0,2,4].includes(family)
  for(let row=0;row<height;row++) for(let col=0;col<width;col++) {
    const index=row*width+col, dust=noise(index), band=noise(size+row)
    const offset=col/32, segment=Math.floor(offset),fraction=offset-segment
    const scratch=(number:number)=>noise(size*2+row*16+number%16)
    const line=scratch(segment)*(1-fraction)+scratch(segment+1)*fraction
    const fleck=dust*.7+noise((row>>1)*(width>>1)+(col>>1)+size*3)*.3
    let relief=brushed ? band*.45+line*.45+fleck*.32 : fleck
    if(family===3) {
      const across=col/width*46,down=row/height*50
      let nearest=1
      for(let vertical=Math.floor(down)-1;vertical<=Math.floor(down)+1;vertical++) {
        for(let horizontal=Math.floor(across)-1;horizontal<=Math.floor(across)+1;horizontal++) {
          const cell=((vertical+50)%50)*46+(horizontal+46)%46
          const deltaX=horizontal+.25+.5*(vertical&1)+noise(cell+size*4)*.39-across
          const deltaY=vertical+.5+noise(cell+size*5)*.36-down
          nearest=Math.min(nearest,deltaX*deltaX+deltaY*deltaY)
        }
      }
      relief=.69*Math.max(0,1-nearest*5.7)**1.6+fleck*.42-.095
    }
    const gain=1+grain*(relief*.68+fleck*.45)
    const patina=family===2 ? .014*Math.sin((row*3+col*2)*2*Math.PI/width) : 0
    baseColorLinear.set([red*gain*(1-patina),green*gain,blue*gain*(1+patina)],index*3)
    heightM[index]=relief*reliefUm*1e-6
    roughness[index]=rough+(brushed?.073:.103)*relief+.02*dust
    metallic[index]=metal
  }
  return {baseColorLinear,roughness,metallic,heightM}
}
