# 高度加工与材质分层

先定位缺陷。轮廓像硬切纸片时改剖面，磨损像白描时补接触条件，两层互相穿帮时统一覆盖权重，松散颗粒悬在陡坡时才考虑侵蚀。一次只改一种成因。

## 起步练习 · 涂漆防滑钢板

将下面的代码放入带有 `kit.ts` 和 `surface.ts` 的 `generate.ts`。练习用 `sizeM: [0.48, 0.48]` 和 512² 起步。先压出交错凸条，再让磨掉的漆只在凸缘的部分区域露出钢。实际任务要按接触位置、压纹尺寸、底材和表面处理重写这些假设。

```ts
import { noise, roundedBox, smooth, type Context, type Surface } from './kit.ts'
import { signedDistance, edgeWear, heightBlend, blendMask } from './surface.ts'

export default function generate(ctx: Context): Surface {
  const {width:w, height:h, sizeM:[sx,sy], seed} = ctx
  const n = w*h, plane = () => new Float32Array(n)
  const stamp = plane(), contact = plane()
  const paint = new Float32Array(3*n), steel = new Float32Array(3*n)
  for (let y=0,i=0; y<h; y++) for (let x=0; x<w; x++,i++) {
    const u=(x+.5)/w, v=(y+.5)/h
    const a=(u*6%1-.5)*sx/6, b=(v*6%1-.5)*sy/6
    const sign=(Math.floor(u*6)+Math.floor(v*6))%2 ? 1 : -1
    const along=(a+sign*b)/Math.SQRT2, across=(b-sign*a)/Math.SQRT2
    stamp[i]=Number(roundedBox(along,across,.029,.007,.005)<0)
    contact[i]=smooth(.44,.61,noise(u,v,13,17,seed+7))
    paint.set([.039,.112,.135],3*i)
    steel.set([.52,.53,.54],3*i)
  }
  const distanceM=signedDistance(ctx,stamp)
  const bareM=distanceM.map(d=>.002*smooth(-.003,.003,-d))
  const paintedM=bareM.map(z=>z+.00012)
  const exposed=edgeWear(ctx,bareM,{radiusM:.004,depthM:.00035})
  const damage=exposed.map((e,i)=>e*contact[i])
  const wear=heightBlend(ctx,paintedM,bareM,damage,.0004)
  return {
    heightM:blendMask(ctx,paintedM,bareM,wear),
    baseColorLinear:blendMask(ctx,paint,steel,wear),
    roughness:blendMask(ctx,plane().fill(.51),plane().fill(.32),wear),
    metallic:wear,
    debug:{stamp,contact,exposed,wear}
  }
}
```

用 `bake --debug` 查看四张遮罩。先看 `stamp` 方向和接缝，再看 `exposed` 是否偏向凸缘。若 `wear` 沿每条边完整描线，先换掉 `contact`，让接触集中在踩踏或抓握处。若露出的钢仍像灰色漆，检查换光图和金属度，确认高光跟随光源移动。这里假设磨损直达洁净金属。只磨亮漆层时保持金属度为零，另做抛光遮罩改变粗糙度。锈蚀需引入独立的非金属层。

## 根据问题选接口

所有函数以 `ctx` 为首参，按 `sizeM` 分别计算横纵像素间距，邻域跨边界回绕。先填完整个输入场再调用。默认输入输出是长度为宽乘高的 `Float32Array`，输入保持不变。遮罩在 0 到 1，高度和距离用米，彩色或法线按每像素三个数交错排列。这里的周期采样不会自动消除输入图像中已有的断层。

| 目标 | 调用和判断 |
|---|---|
| 给任意遮罩加倒角、内缩或扩张 | `signedDistance(ctx, mask, .5)` 将大于等于阈值的像素矩形视为内部，返回到边界的欧氏距离，内负外正。全空或全满时以正负半幅对角线代替无穷大。扩张 2 mm 用 `d < .002`。若已有解析距离，直接使用它可保留亚像素轮廓。 |
| 顺坡破碎、拖曳或填坑 | `slopeBlur(ctx, z, guideM, {radiusM:.005,steps:4,mode:'min',fullSlope:.35})` 从原点沿局部下坡直线采样，坡度达到 fullSlope 才走满半径。min 保留低值，max 保留高值，mean 取平均。用独立细节高度作引导可打破均匀倒角。三者都不守恒。 |
| 分开高点和沉积处 | `relief(ctx, z, .01)` 返回坡度 `slope`、负拉普拉斯 `curvature`（凸为正，单位 1/m）和高出或低于四邻均值的 `convexity`、`cavity`（均为非负米数）。探测距离分别取整到各轴的 1 像素至半幅。积尘可用 `smooth(0,.001,cavity[i])*(1-smooth(.15,.55,slope[i]))`，坡度按高差除以水平距离计算。 |
| 控制可磨损位置 | `edgeWear(ctx, z, {radiusM:.01,depthM:.001})` 对 convexity 做平滑阈值映射。半径决定观察尺度，depthM 是达到满权重所需的凸起量。先用未叠加微粒的高度检测凸缘，再乘接触遮罩。 |
| 混合两层 | `heightBlend(ctx, baseM, topM, mask, .002)` 返回上层权重。两层需共用高度基准，0 和 1 不变，过渡区域向较高层偏移，最后一个参数控制高差影响。用 `blendMask(ctx,a,b,weight)` 把同一权重用于高度、线性 RGB 和物性。硬遮罩先羽化。 |
| 叠加微法线 | `blendNormals(ctx, aXYZ, bXYZ, mask)` 叠加同一切线系的斜率，遮罩可省，只缩放第二组细节。输入有符号、单位长、+Y、Z 为正。已在高度中出现的坡度由烘焙器计算，`detailNormalTS` 只放额外细节。 |

## 侵蚀的适用边界

- `thermalErode(ctx, z, {steps:8,talus:.6,rate:.35})` 用八邻域模拟松散物质塌落，仅当坡度超过 talus 时交换超额高度。适合砂土、碎屑。硬质砖块和加工金属通常保留原剖面。
- `hydraulicErode(ctx, z, {steps:16,rainM:.0005,rate:.2,evaporation:.18})` 每步均匀加水，按床面加水深的差向四邻流动。坡度和流量决定携沙能力，结束时沉降剩余泥沙。适合地面冲刷试验。竖墙的沿重力流痕需独立的方向场。该近似不处理外部排水、真实时间和流体惯性，步数过多可能出现轴向痕迹。
- 两种方法输出米制高度，闭合平铺域内保持固体总体积，允许浮点舍入。可用 `after.map((z,i)=>smooth(0,.0004,z-before[i]))` 观察堆积，反向差值观察侵蚀。把不同区域的输出再用遮罩拼回会改变总量。
- `steps` 取 1 至 512 的整数，`rate`、`evaporation` 取 0 至 1，`rainM`、`talus` 非负。迭代每步只在相邻像素间传递，分辨率改变会影响传播距离。先做 512²、固定种子的有无侵蚀对照，再按目标尺寸检查轮廓和掠射高光。水蚀临时数组约每像素 48 字节，2048² 约 192 MiB。

更多取舍见[分层与通道](../mechanisms/layers.md)和[高度与法线](../mechanisms/relief.md)。推导思路对应[机制索引](../mechanisms/index.md)的 03、04、05，以上接口为本地实现。
