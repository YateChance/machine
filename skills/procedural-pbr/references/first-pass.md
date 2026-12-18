# 从空项目写出自己的第一个生成器

先在 brief.json 填入实际需求、米制尺寸、种子、参数。用自己的文字补全三句话，“玩家认它靠……”，“同一结构同时控制……”，“只改……时必须保持……”。下方只演示如何写数组。按 guide 把主场、调色与属性替换成需求对应的计算，不要交付这张测试波纹。

```ts
import type { Context, Surface } from './kit.ts'
import { fbm, smooth, noise, wrap, stream, roundedBox, blur, clamp } from './kit.ts'
export default function generate(ctx:Context):Surface {
  const {width:w,height:h,seed:s,sizeM,params}=ctx
  const plane=()=>new Float32Array(w*h)
  const baseColorLinear=new Float32Array(3*w*h)
  const roughness=plane(), metallic=plane(), heightM=plane()
  const shape=plane(), coverage=plane()
  // 在这里预排布局，按名称独立创建随机流，避免改变参数后重排。
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w, v=(y+.5)/h
    // 以下是接口演示。换成需求对应的结构和状态。
    const a=shape[i]=.5+.5*Math.cos(2*Math.PI*6*u)
    const b=coverage[i]=smooth(.35,.65,noise(u,v,4,4,s+1))
    const tone=.12+.18*a
    baseColorLinear.set([tone,tone*.7,tone*.45],3*i)
    roughness[i]=clamp(.75-.25*b*(params.polish??1))
    metallic[i]=0
    heightM[i]=.001*a
  }
  return {baseColorLinear,heightM,roughness,metallic,debug:{shape,coverage}}
}
```

若需要邻域滤波，先填完整个场，再作第二次遍历。模糊半径取对应米数乘像素数除以该轴物理长度，再取整。只有矩形像素间距相同才可对两轴直接使用同一半径。先验收 shape 与 coverage，再验收颜色与反射。失败时记录“哪张图、哪个区域、哪个原因、改哪个参数、哪张图复测”。
