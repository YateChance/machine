# 频谱和向量场

先用 **field** 取像素中心，避免端点重复。横纵整周的周期函数、周期格噪声和下述频谱都能在边界连续。普通单调斜坡跨边界时会跳变。图像坐标 u、v 向右、向下，与 Three.js 的纹理 v 方向相反。

## 从大斑块开始

```ts
import { field, spectral, warpField } from './fields.ts'
import { perlin } from './signals.ts'
import type { Context } from './kit.ts'
export function stains(ctx:Context) {
  const sheet = spectral(ctx,{ minM:.035, maxM:.55, beta:2.4, angle:Math.PI/2, stretch:2 })
  const dx = field(ctx,(u,v)=>2*perlin(u,v,4,4,ctx.seed+4)-1)
  const dy = field(ctx,(u,v)=>2*perlin(u,v,5,5,ctx.seed+9)-1)
  return warpField(ctx,sheet,dx,dy,.03)
}
```

先把 stains(ctx) 放到 debug，再尝试用它调制已有剥落概率。若把一整张连续灰阶直接当金属度，会把大片面漆变成半金属。应先确定哪部分已露底，然后分出锈和裸钢。

- `field(ctx, fn)` 返回单通道 Float32Array。fn 收到 u、v 和线性索引 i。可返回有符号量，写入 debug 前自行映射至 0–1。
- `spectral(ctx,{minM,maxM,beta,stretch,angle,seed})` 直接在频域给周期波分配幅度与相位，用二维逆 FFT 合成。minM 和 maxM 是未拉伸前的波长下限和上限，单位为米，取正值且前者更小。功率随频率的负 beta 次方衰减，beta 在 0–8，默认 2。提高 beta 强调大斑块。stretch 至少为 1，默认 1。angle 从图像横轴顺时针，以弧度计。seed 默认 ctx.seed。结果以 0.5 为中心，±3.5 倍标准差之外截断到 0–1。
- 宽、高各自必须是至少为 2 的二次幂。去除直流和奈奎斯特边界，带内没有离散频率时会报错。先核对幅面，再增大 maxM、减小 stretch 或提高分辨率。最短波长建议至少跨四个像素。相位由频率编号和种子决定，同一可表示频带在不同尺寸保持对齐。改变频带会重算总能量。
- `fft(real,imaginary,inverse=false)` 一维原地变换，输入等长、独立的 Float64Array。正变换采用负指数，逆变换除以 N。2048² 频谱的实、虚数组和输出约 80 MiB。仅需几层常规格噪声时直接用 signals。
- `warpField(ctx,src,dx,dy,amountM)` 是反向查找。输出位置向右、向下分别加 dx × amountM 和 dy × amountM 后双线性采样 src。dx、dy 是无量纲有符号场，三张图均为同尺寸单通道。RGB 先分通道，或在更早的结构场做一次变形。有折叠时先降低位移，再降低向量场频率。黑白硬遮罩插值后会得到分数覆盖率。
