# 砖缝、碎块、颗粒和裂纹

## 起步练习 · 砖面少量开裂

从[最小编写框架](../first-pass.md)开始。假设 2 × 2 米、1024² 像素的烧结砖墙，6 列 16 行、10 mm 灰缝，裂纹只出现在砖面。先写出判断依据。灰缝应低于砖面，旧砖边缘圆钝，裂纹在砖边消退。检查这些结构后，再给砖和砂浆添加各自的中小尺度细节。

在 `generate.ts` 顶部增加导入。构造采样器和整图遮罩的语句放在 `generate(ctx)` 内、循环前。

```ts
import { tileSampler, recursiveCracks } from './patterns.ts'

const bricks = tileSampler(ctx, {
  cols:6, rows:16, stagger:.5, gapM:.010, radiusM:.006, jitter:.1
})
const lines = recursiveCracks(ctx, {
  count:12, lengthM:.16, widthM:.005, depth:5, branchChance:.35
})
```

保留循环中的 `u,v`，用这段替换示范波纹和通道赋值。返回值中的 `debug:{shape,coverage}` 用于检查砖面与受限裂纹。这里的调色只供检查形状，交付时需要根据实物重定线性色值、粗糙度与高差。

```ts
const b = bricks(u,v)
const face = shape[i] = b.mask
const crown = smooth(-.002,.006,-b.distanceM)
const cut = coverage[i] = lines[i] * smooth(.002,.009,-b.distanceM)
const tint = 1 + .28*(b.variation-.5)
heightM[i] = .004*crown - .00075*cut
roughness[i] = clamp(.86 - .15*face + .09*cut)
metallic[i] = 0
baseColorLinear.set([
  .23*(1-face) + .27*face*tint,
  .20*(1-face) + .083*face*tint,
  .16*(1-face) + .045*face*tint
],3*i)
```

`shape` 应显示错缝和圆角。`coverage` 应能看到细裂纹止于砖内。若裂纹像在每排同一位置反复续接，可用 `b.variation` 限制参与的砖。若需贯穿灰缝的沉降裂缝，去掉砖面限制，明确它对砂浆和砖的深度差异。换种子和观察 3 × 3 平铺后再决定是否加下一层。

## 挑选结构

所有函数从同目录的 `./patterns.ts` 导入。以像素中心 `u=(x+.5)/w, v=(y+.5)/h` 取样，向右、向下为正。后缀 `M` 的值用米。布局由 `ctx.seed` 和可选的字符串 `key` 决定，用两个不同的键分开大孔与小孔。整图算子输出行优先 Float32Array。不要在像素循环内重新排布。

| 目标 | 循环前创建 | 选择与限制 |
| --- | --- | --- |
| 砖、板、瓦片 | `const tiles=tileSampler(ctx,{cols:6,rows:16,stagger:.5,gapM:.01,radiusM:.006,jitter:.1})` | 每行错开 `stagger` 个列距。半砖错缝用偶数行以维持节奏。`phase:[du,dv]` 按归一化坐标偏移采样。`jitter` 在 0 至 .95 之间，左右移动共享接缝，行高不变。圆角直径加缝宽应小于最小砖宽及行高。 |
| 密铺碎石、龟裂土 | `const cells=worley(ctx,{cols:9,rows:8,jitter:.92})` | 每格一个种子，`jitter` 为 0 时居中，1 时在全格内随机。按实际宽高选列数行数，近方格更快。极细长的格子会被拒绝。 |
| 独立砂粒、气孔 | `const points=poissonDisk(ctx,{minDistanceM:.055})` | 以米控制中心间最小间距，包括平铺边界。默认每轮 `attempts:24`，最多 `limit:100000` 个点。点数由可用空间决定。间距不超过贴图物理短边。 |
| 球冠、凹坑 | `const dots=rasterDisks(ctx,points,{radiusM:.024,jitter:.4})` | 逐点绘制局部包围盒，避免逐像素查所有点。半径乘 `1-jitter*point.variation`，抖动范围 0 至 1。半径上限为物理短边一半。 |
| 分叉裂纹 | `const cracks=recursiveCracks(ctx,{count:6,lengthM:.8,widthM:.007,depth:6})` | 递归中点偏移。每张图 `count` 条主干，`lengthM` 为主干两端直线距离，`widthM` 为起点全宽。`depth` 每加一层，主干段数翻倍。 |

### 有符号距离组合

`tiles(u,v)` 返回稳定的 `id`、每块独立的 `variation`、中心偏移 `dxM,dyM`、半宽高 `hxM,hyM`、边界距离 `distanceM` 和带抗锯齿的 `mask`。距离在内部为负，外部为正。`sdfUnion(a,b,k)` 做并集，`sdfIntersect` 做交集，`sdfCut` 从 a 中挖去 b。可选 `k` 同距离单位，默认 0 为硬边，正值可平滑连接，也会改变局部厚度。先合成距离，再转遮罩。

```ts
const b = tiles(u,v)
const hole = Math.hypot(b.dxM,b.dyM) - .008
const d = sdfCut(b.distanceM,hole,.001)
const aa = .5*Math.max(ctx.sizeM[0]/w,ctx.sizeM[1]/h)
shape[i] = 1-smooth(-aa,aa,d)
```

### 控制破碎与磨蚀

`cells(u,v)` 返回 `id,secondId`、最近种子的 `variation` 与相对位置 `dxM,dyM`、最近和次近距离 `f1M,f2M`，以及至最近 Voronoi 边的垂距 `edgeM`。ID 按整张图重复，一格贴图的两个周期副本可以同 ID。等宽裂隙用 `edgeM`，如 `1-smooth(.002,.005,cells(u,v).edgeM)`。`f2M-f1M` 在不同交角下变化，适合宽度不均的脉纹。过于笔直时先试[周期坐标变形](signals.md)，并给裂隙乘上局部侵蚀遮罩，避免整片蜂窝。

`points` 是带 `id,u,v,variation` 的点列，可按沉积区筛选。`dots.mask[i]` 是覆盖率，`dots.profile[i]` 为 0 至 1 的球冠，`dots.variation[i]` 来自最高球冠。试用 `heightM[i] -= .0009*dots.profile[i]` 表达凹坑。若不想半径与色差相关，按点 ID 独立生成颜色随机数。大面积空隙可减小间距，避免让等尺寸圆盘挤满表面。

`cracks[i]` 是 0 至 1 的遮罩。角度 `angleRad` 从右向下旋转，`spreadRad` 为正负偏转上限，默认 π。控制折线起伏的 `roughness` 在 0 至 .48 之间，独立于 PBR 粗糙度。`branchChance` 在 0 至 1 之间，改变分支概率会保留主干。若线段已经短于一两个像素，减少 `depth`。裂纹尖端和微粒都有近似抗锯齿，仍需在实际游戏分辨率与掠射光下复查闪烁、接缝和凹凸方向。
