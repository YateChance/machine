/** Sampling of fine scalar coverage masks. Image coordinates: +u right, +v down. */
import {smooth,type Context} from './kit.ts'

export type DetailMode='coverage'|'fade'|'off'

/** Metres per pixel across a mark. Its tangent is in radians clockwise from
 * image +x, using the same projection as Gabor. Omit it for the coarser axis. */
export function pixelFootprint(ctx:Context,angleRad?:number){
  const {width:w,height:h,sizeM}=ctx
  if(![w,h].every(n=>Number.isInteger(n)&&n>=1&&n<=4096)||
     sizeM.length!==2||!sizeM.every(n=>Number.isFinite(n)&&n>0)||
     (angleRad!==undefined&&!Number.isFinite(angleRad)))
    throw RangeError('Use 1..4096 pixels per axis, positive sizeM and a finite tangent.')
  const px=sizeM[0]/w,py=sizeM[1]/h
  if(!(px>0&&py>0))throw RangeError('Pixel size underflow')
  return angleRad===undefined?Math.max(px,py):Math.hypot(px*Math.sin(angleRad),py*Math.cos(angleRad))
}

/** Build once for a nominal detail width (metres / pixelFootprint). Coverage
 * preserves smaller features, fade suppresses them earlier. Both integrate a
 * regular subpixel grid. Off and fully attenuated masks skip the callback.
 * For a signed signal, filter a normalized mask or use Gabor's own band limit. */
export function detailFilter(ctx:Context,detailPx:number,mode:DetailMode='coverage',steps=4,strength=1){
  pixelFootprint(ctx)
  if(!Number.isFinite(detailPx)||detailPx<0||!['coverage','fade','off'].includes(mode)||
     !Number.isInteger(steps)||steps<1||steps>4||!Number.isFinite(strength)||strength<0||strength>1)
    throw RangeError('Use a nonnegative width in pixels, coverage/fade/off, 1..4 steps and strength 0..1.')
  const gain=strength*(mode==='off'?0:mode==='fade'?smooth(.85,2.3,detailPx):smooth(.25,.9,detailPx))
  const {width:w,height:h}=ctx
  const sample=(x:number,y:number,mask:(u:number,v:number)=>number)=>{
    if(!Number.isInteger(x)||x<0||x>=w||!Number.isInteger(y)||y<0||y>=h)
      throw RangeError('Expected an integer pixel inside the image')
    if(!gain)return 0
    let sum=0
    for(let j=0;j<steps;j++)for(let i=0;i<steps;i++){
      const value=mask((x+(i+.5)/steps)/w,(y+(j+.5)/steps)/h)
      if(!Number.isFinite(value)||value<0||value>1)throw RangeError('Coverage must be in 0..1')
      sum+=value
    }
    return gain*sum/(steps**2)
  }
  return {gain,steps,sample}
}
