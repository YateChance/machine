# 公共材质算子

需要可直接移植的皮革、釉面砖、干泥与树皮机制时，参见[单层替换](mechanisms.md)。

先确定一件能从画面核对的事，例如「只让局部木纹弯曲」或「磨薄漆层但不露底」。选一个相关算子，保留原响应，用同一幅面、种子和相机对照。算法能独立使用，不要求切换到某种成品材质。

木节像孤立黑点或规则靶纹时，可选用 `src/knot.ts` 的 `branchSection` 局部调整节芯与纤维绕流。已有自然节芯时保留原稿。完整工具包见[接线与取景](branch.md)。

## 在手写工程试用

`node src/cli.ts ops --common --json` 列出公共算子。用 `node src/cli.ts init work/test --example oak` 得到可改写工程。

`ops --install` 只对已有可编辑工程使用，只补缺失文件，保留作者已有版本。若既有同名文件导出不同，请核对差异。新建普通工程会自动安装。专项工程按依赖复制，可按需再安装。单独摘取源码时，按 `ops --common --json` 的 files 列表保留同级依赖。本包包含 `src/modules.ts`，可查看完整依赖表。

## 六个入口的最小调用

以下片段在工程根目录的 `generate.ts` 或自写层使用，`ctx` 为已有的 Context。图像向右为 x 正向，向下为 y 正向。宽高按像素、物理幅面及高度按米，方向角用弧度。每张单场数组大小为 width × height。带 ID 的数据用 Uint32Array 保留原始编号。

### 1　非均匀胞元　cells.ts

```ts
import {ellipticalCells} from './cells.ts'
const at = ellipticalCells(ctx,{cols:18,rows:18,seed:23,maxAspect:2})
const {id,secondId,f1M,f2M,gapM,angleRad} = at(.21,.42,Math.PI/6,1.5)
```

在像素循环外创建采样器。第三、第四个参数可逐像素变化。长宽比 1 为等向，上限 3。F1 与 F2 是变形度量下到最近和次近站点的距离，gapM 为 F2−F1。ID 按行优先从零开始，周期副本共享 ID。不要将 gapM 当作精确边界距离。角度、扁长比和查询偏移也应在图幅上连续平铺。

### 2　周期轨迹与位移　paths.ts

```ts
import {periodicPaths,pathFields} from './paths.ts'
const tracks = periodicPaths(ctx,{widthM:.012,angleRad:.3,count:4,seed:12})
const d = pathFields(ctx,tracks,.7)
```

widthM 不超过短边的 16%。默认有分支和伴随线，forks、companions 可分别关闭。轨迹阶段产出坐标与走向，pathFields 接受挤压强度 0–1。传 0 会关闭位移并保留轨迹。返回 dxM、dyM、support、tangent、core、shoulder、branch 及 guard。第四个参数可换横截面函数，按归一化横距 z、朝向符号 side 和像素半径 aa 返回 0–1 的 core 与 ridge。沟深、染色和材料身份由作者决定。

### 3　多场回采与旧层适配　channels.ts

```ts
import {pullback,selectField,labelMask} from './channels.ts'
const map = pullback(ctx,d)
const movedHeight = map.scalar(heightM)
const movedColor = map.rgb(baseColorLinear)
const movedAxis = map.axis(tangentRad)
const movedId = map.labels(pieceId)
const region = labelMask(ctx,movedId,17)
const shiftView = selectField(ctx,d,'dxM',[-.004,.004])
```

输入是上一步的 d 和作者的原始场。连续数值与线性 RGB 用周期双线性回采，整数 ID 取最近邻。axis 只对模 π 的无向角做双角插值，方向相消时回退到最近样本。该操作不执行切向量的雅可比变换。位移范围限定为各轴最多八个周期。上例 shiftView 是显示副本。

旧工作台用自写层选择一个通道即可。以下可作为完整 `layer.ts` 交给 `study PROJECT --layer LAYER --source layer.ts --out NEW_DIR`。选定后用 pick 取回。向量、有单位的值和 ID 保留在算法内部，避免从显示图反推。

```ts
import type {Context} from './kit.ts'
import {pathFields,periodicPaths} from './paths.ts'
import {selectField} from './channels.ts'
export function sample(ctx:Context){
  const widthM = .04*Math.min(...ctx.sizeM)
  const paths = periodicPaths(ctx,{widthM,angleRad:.25})
  return selectField(ctx,pathFields(ctx,paths,0),'core')
}
```

### 4　边缘破损　impact.ts

```ts
import {tileSampler} from './patterns.ts'
import {edgeImpacts} from './impact.ts'
const grid = {cols:4,rows:6,jitter:.2,stagger:.5,gapM:.006,radiusM:.003}
const cut = edgeImpacts(ctx,{...grid,density:.4,positionSeed:34,shapeSeed:51,
  strength:1,depthScale:1,sectionInsetM:[.0006,.0013]},tileSampler(ctx,grid))
```

示例适用约 1 m 方形幅面。布局与传入的采样器须一致。fractureDepthM 是从原高度中扣除的正切深，pieceId 保留整块编号。impactMask、chipMask、sectionMask 和 split 分别指示撞击、缺损、断面与裂线。strength 为零时保留落点，density 为零时不放置撞击，depthScale 只缩放切深。需要自写形状或作用域时，从 placeImpacts、impactShape 或 impactSampler 开始。

### 5　压力、接触与覆盖　exposure.ts

```ts
import {pressureField,contactFromPressure,coatingResponse} from './exposure.ts'
const pressure = pressureField(ctx,79)
const contact = contactFromPressure(ctx,heightM,pressure)
const film = coatingResponse(contact[0],.00014,.00019)
```

将 heightM 换成目标材质磨耗前的米制高度。跨底材时优先共享 pressure，按各自几何重算 contact，防止皮纹复印到漆面。涂层逐点输入接触值、厚度和全接触磨深，返回实际磨深 depthM、磨耗 wear、穿透 penetration 与剩余覆盖 coverage。默认磨耗过渡为厚度比 0–1，穿透过渡为 1–1.05。独立把 wear 或 penetration 设为 false 可关掉该响应，coverage 设为 false 会保持满覆盖用于排查。响应不自带金属度判定。

### 6　方向足迹与细节过滤　footprint.ts

```ts
import {pixelFootprint,detailFilter} from './footprint.ts'
const pitchPx = .0012/pixelFootprint(ctx,Math.PI/4)
const fine = detailFilter(ctx,pitchPx,'coverage',4)
const mask = fine.sample(0,0,(u,v)=>.5+.5*Math.cos(2*Math.PI*(80*u-80*v)))
```

传入的是图像平面上的条纹切线角，不传角度时使用较粗的像素轴。实际应用要将 1.2 mm 改为真实记号宽度，并提供自己的周期覆盖函数。steps 为每轴 1–4 次采样。coverage 与 fade 采用不同的衰减区间，off 直接返回零。需要带方向载波时沿用 signals.ts 的 gabor 和 angleAt，不要重复衰减同一细节。

## 判断是否保留

先看原始场和失效区，再看 Three.js 的近景、掠光、平铺和移动。每次只改一个控制量。偏差仅限局部时检查区域外未量化的高度、底色、粗糙度和金属度。法线与 AO 会响应邻域变化，分别检查。新题若无可辨识的对应结构，可以跳过全部候选或局部手写。
