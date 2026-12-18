# 细节的尺度、过滤和粗糙度

先找一个具体风险。近景像砂纸就单独关闭细颗粒，远景发亮就分别关闭微法线和窄高光。固定种子、曝光、视距和移动路径，检查哪一步改变了现象。大块重复的岩层、木结和锈斑需要调整布局或周期，降低高频通常无法消除它们。

## 先把一个细节换算成像素

以一块宽 1.6 m 的砂岩为例，3 mm 的纹理周期在 512² 草稿上只有 0.96 个采样点，2048² 时有 3.84 个。若整块岩石远看只占 400 个屏幕像素，显示时每周期又降为 0.75 个像素。保持每米纹理分辨率时，把幅面扩大两倍就要把每轴尺寸也扩大两倍。

使用项目中的 `scales.ts`。旧项目可用 `node src/cli.ts ops --install PROJECT` 补充本地模块。下例在生成器的像素循环之前计算增益。

```ts
import {detailWeight,compensateRoughness} from './scales.ts'

// ctx 取项目中的 Context。当前示例以 3 mm 为颗粒周期。
const gain=detailWeight(ctx,.003)
const farGain=detailWeight(ctx,.003,{screenPx:[400,400]})
// 顺纹延展的细孔。两轴的周期为 1.4 mm 和 12 mm。
const poreGain=detailWeight(ctx,[.0014,.012],{angleRad:0,transition:[2,5]})
```

- `screenPx` 取一整张贴图在目标位置的局部投影宽高，单个数字代表相同宽高。缺省只按烘焙分辨率估算。掠射时应单独估算被压缩的方向。恒定数值只代表一个视距，换机位后重新判断。
- `periodM` 是细节重复的最短尺度，单位米。方向纹理可按两个主轴分别指定，`angleRad` 从图像右方向下顺时针转。近似把频率范围视为椭圆，投影到两个采样轴，取约束更紧的一个。
- `transition` 的默认范围是每周期 2–4 个采样点。2 点及以下关掉该层，4 点及以上保留，中间平滑过渡。尖锐台阶、窄缝和扭曲后的波形还会引入更短周期。优先用像素覆盖率或多次子采样处理这些边。单一增益不能消除所有混叠。
- 先把各级噪声分开，分别按周期衰减。对于均值约为 0.5 的噪声，用 `gain * (noiseValue - .5)` 叠加到主场。直接衰减整块颜色会连平均亮度一起改变。需要锁定裂隙或贴花时，使用独立的布局坐标和随机流，避免可关闭的微细节反过来移动主结构。

## 只补偿被削弱的微起伏

提高粗糙度可以让削弱微起伏后的反射不至于变得过窄。以下近似适合由微起伏造成的局部反射展宽。不要把颜料、材质 ID、木板高度落差或孤立深裂隙当成微表面斜率。

```ts
import {detailSlopeRms,detailWeight,compensateRoughness} from './scales.ts'
import type {Context} from './kit.ts'

// fineHeightM 是同一物理范围、充分采样的独立细节高度，单位米。
// 预先标定一次并记录结果。mask 选中同一种表面的内侧。
function calibrate(high:Context,fineHeightM:Float32Array,mask:Float32Array){
  return detailSlopeRms(high,fineHeightM,mask)
}

function filtered(ctx:Context,roughness:Float32Array,detailM:Float32Array,
                  slopeRms:number,strength=1){
  const gain=detailWeight(ctx,.003)
  return {
    heightDelta:detailM.map(h=>h*gain),
    roughness:roughness.map(r=>compensateRoughness(r,slopeRms,gain,strength))
  }
}
```

上例只对一种均匀的材料和一个频带生效。多层时分别测量并按表面身份限制补偿。若本来已过滤微法线，或运行时有补偿，先将 `strength` 设为 0 做对照，避免双重处理。不要把用于远距实验的 `farGain` 固化到近景母版。

`detailSlopeRms` 用周期中心差分计算两个方向的坡度，减去加权平均坡度后取向量长度的均方根。每个差分位置的权重取中心和四邻域遮罩的最小值。遮罩太窄时会报无可用样本。接近采样极限的交替值，中心差分可能恰好为零，必须先在更高分辨率校准。只有推测值时在 brief 中标明假设。

补偿公式为 `r' = min(1, (r⁴ + strength × slopeRms² × (1 − gain²) / 2)^(1/4))`。这是将未保留的斜率方差平均分给两个方向的近似。只处理标量粗糙度，不能模拟完整的各向异性反射。gain 为 1 或 strength 为 0 时保持原值。

## 拆开现有结果检查

```ts
import {decompose,scaleStats} from './scales.ts'
import type {Context} from './kit.ts'

function inspect(ctx:Context,baseColorLinear:Float32Array){
  const luma=Float32Array.from({length:ctx.width*ctx.height},(_,i)=>
    .2126*baseColorLinear[3*i]+.7152*baseColorLinear[3*i+1]+.0722*baseColorLinear[3*i+2])
  const stats=scaleStats(ctx,luma,{minSd:1e-4})
  const {fine,mid,coarse}=decompose(ctx,luma)
  return {stats,fine,mid,coarse}
}
```

也可传入米制高度、粗糙度或一个有符号的切线法线分量。底色先解码到线性空间。对法线 X、Y 分开统计，不要把 RGB 交错数组直接传入。显示残差时另做有符号映射，保留原始数组用于重建。

| 量 | 解释与使用条件 |
| --- | --- |
| `fineM`、`coarseM` | 两个平滑尺度，默认按较粗轴间距的 4 和 16 倍。比较同一物理范围的不同分辨率时显式指定相同米数，且前者至少为最粗间距的 2 倍，后者更大。 |
| `fine`、`mid`、`coarse` | 两次周期低通产生两个有符号残差和最终低频场。低通沿各轴先正向再反向滑动平均，窗口约为指定周期的一半，允许分数端点。三个场相加恢复输入，平均值留在 coarse。 |
| `shares` | 从原场到第一次低通、再到第二次低通分别损失的方差比例，以及最后剩余的比例。过渡带有重叠，不能直接把三个残差的平方当作方差分摊。与参考图分析器的缩小网格统计分开解读。 |
| `rms` | 各残差和去均值低频场的均方根，保持输入单位。对比前先检查整体标准差 sd。 |
| `nearNyquist`、`nearRms` | 在原分辨率上估算接近采样极限的分量。每个方向的低通振幅响应为 `1 − sin⁴(πf)`，f 为每个采样点的周期数。原场减去双轴低通得到残差，分别报告残差方差占比和均方根。高比值配极低幅度可能只是量化。 |
| `measurable` | sd 不高于 minSd（默认 1e-7）时为 false，shares 和 nearNyquist 为 null。常量金属度和纯色漆可合理出现，缺少变化不能据此判断画质。 |

先用交替像素与平滑波纹测试度量，再看真实通道。规则排布、合法锐边、细纱线都可能触发复核。静态统计无法知道最终相机的投影、运行时 mipmap、各向异性过滤或真实闪烁。按[验证与返修](mechanisms/validation.md)固定镜头路径，依次查看未过滤、关闭微起伏和补偿粗糙度三种版本，记录近景损失与远景改善。
