# 手工砌体、吸水与返盐

**先选需要替换的部分。** 想做高低不齐的手工砖，取 `masonryCourses` 的形状和表面场。已有满意的砂岩、灰泥或混凝土，只给原高度接上 `capillaryWeathering`。两个函数都在 `src/craft.ts`，手写工程可将该文件放到 `kit.ts` 旁边。它们只用本地计算，按烘焙尺寸各调用一次。完整接线见 [kiln 的 generate.ts](../examples/kiln/generate.ts)。

```sh
node src/cli.ts init work/kiln --example kiln
node src/cli.ts bake work/kiln --size 512 --debug
node src/cli.ts preview work/kiln --suite draft
```

## 先看干墙

以宽 1.44 米、高 1.08 米的墙段为例。这里的尺寸、颜色和强度均为创作起点。坐标从图像左上向右、向下增加。命名以 `M` 结尾的长度使用米。

```ts
import {masonryCourses} from './craft.ts'

const wall = masonryCourses(ctx, {
  cols: 6, rows: 14, stagger: .5, jointM: .011, depthM: .0048,
  irregularity: .54, wear: .64
})
```

每条水平缝与竖缝各有一个共享分割点。按扰动后的同一组坐标计算砖号、到边缘的距离和砖内位置。灰浆沿缝局部漫出，抹压的浅槽和砖面斜坡分别成形。剥落把部分边肩削成斜切面，保留露出的砖芯。直角机切砖或整块脱落需要另选截面。

| 控制 | 调法 |
|---|---|
| `cols`、`rows`、`stagger` | 每皮块数、总皮数为正整数。每皮横移名义砖距的 0–1 倍。最终移量取最近的 `1 / rows` 倍数以闭合，严格半砖错缝用偶数皮 |
| `jointM`、`depthM` | 名义全缝宽与凹槽深度。令 P 为横纵名义节距中较小者。默认宽 0.13 P、深 0.068 P，宽度大于零且最大 0.3 P，深度范围 0 到 P。深度同步缩放所有起伏，实际槽底有局部差异 |
| `irregularity`、`wear` | 0–1，默认 0.45、0.55。前者调排砖偏差与灰浆堆积，后者只削弱局部表皮。固定布局调整剥落时保留前者 |
| `phase`、`seed` | `phase: [du,dv]` 按整幅比例平移所有砌体场。默认无平移，种子默认 `ctx.seed`。另算的水源要按创作意图决定是否跟移 |

每个场每像素一个值。除了 `id` 为 Uint32Array，其余均为 Float32Array。以下 0–1 场可直接放进 `debug`。

- 用 `face` 作为砖面覆盖，余量是灰浆。`firing` 每砖恒定，先在砖面分支中决定烧色，再按 `face` 混入灰浆。灰浆可以比砖浅，凹处遮蔽交给烘焙。`id` 是从零起的归属号，缝内也有值，别将它当覆盖率。
- `shoulder` 和 `spall` 分别标出转折肩及削开的内芯。两者已含砖面覆盖，允许重叠。在最终混合色上用 `spall` 局部偏向较生的陶土色，同时增加断口粗糙度。
- `grain` 以 0.5 为中性，砖面带压纹，灰浆带砂粒。`pore` 标出局部孔蚀。低分辨率下细带向均值衰减。优先让细颗粒影响底色和粗糙度。
- `heightM` 已含逐砖翘斜、凹缝、剥落和孔蚀。只加后续层的实际厚度，法线与局部遮蔽由最终高度导出。

## 在已有表面增加返潮

局部水源决定从哪里开始，透水度决定能走多远。下面的函数可直接用在手写工程中。传入与干面同尺寸的水源图、透水图，在灰浆上提高透水度，在密封区域设为零。墙脚水源要处理上下重复边界，可用最短周期距离 `d = v - v0 - Math.round(v - v0)` 来搭窄带。

```ts
import {capillaryWeathering, applyCapillary} from './craft.ts'
import type {Context, Surface} from './kit.ts'

function dampen(ctx: Context, dry: Surface, source: Float32Array, porosity: Float32Array) {
  const weather = capillaryWeathering(ctx, dry.heightM, {
    source, porosity, travelM: .035, amount: .8, crustM: .00018
  })
  return applyCapillary(ctx, dry, weather)
}
```

**如何传播。** 在八邻域中从多个水源向外搜索。每一步按横纵像素尺寸和表面高差求路径长度，再乘两端 `1 / sqrt(porosity)` 的平均值。每个位置保留所有来路中最大的剩余水分。零透水度连水源本身也会挡住，对角路径无法绕过密封的角。各位置的输入值和输出掩码都在 0–1。

- 省略 `source` 或 `porosity` 时分别生成周期斑块或透水场。两者都传入时，`seed` 只影响盐霜的颗粒分布。遇到已涂釉或金属部位，先将其透水度设为零。
- `travelM` 默认 0.028，是单位水源在平坦且完全透水区域的最大传播距离。让这段距离跨过几个像素，便于分辨过渡。调整 `amount` 只缩放效果，默认 1，设 0 可还原干面各贴图。
- `wet` 表示吸水，`bloom` 是只出现在干湿过渡带的断续盐霜。相同湿度覆盖整面时不会生成盐圈。`depositM = bloom × crustM`，默认最大厚度 0.00018 米。无盐材料只取 `wet`，忽略另外两个场。单独设置 `crustM: 0` 会保留盐色。
- `applyCapillary` 可选。它返回新的表面，湿处压暗并降低粗糙度，返盐处向浅色粗粝表面混合，加一次盐层厚度。保留金属度及输入细节法线，跳过裸金属。若高度有变，移除旧 AO 供烘焙重算。自己写响应时，直接使用三个场即可。

这是静态表面近似。重力方向、入水时间、积水膜和真实溶质质量需要单独建模。在光滑平面放单个点源，八邻域可能露出多边形等距线，优先使用有面积的自然水源与有变化的透水度。

## 验证时先关掉一层

1. 只看 `face`、`spall` 和掠光。将 `wear` 置零，砖序和灰缝应稳定。若灰缝像镶黑边，先查底色是否重复画入阴影，再改落差。
2. 用原干高度重算每个候选。把供水清零，检查盐霜与湿暗是否一起消失。已有保护区时把透水度也清零，单清水源仍允许邻区渗入。
3. 用目标分辨率看平铺和远景。水渍若像等距描边，先缩短供水段、改变渗透路径。若远处只剩高光闪动，减薄盐霜。高度改动会影响附近像素的法线和 AO。
