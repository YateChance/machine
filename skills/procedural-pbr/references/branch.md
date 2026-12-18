# 在作者原稿上试一处改动

**先确认值得改的地方。** 主视图上能指出孤立的黑点、重复的靶纹、穿过节芯的直纤维，才考虑替换木节局部。木节已经有细节、纹理长缓转弯时，沿用原稿。实测曾把这样的好稿改出重复的黑色钩纹。没有木节、只允许调整粗糙度或明确锁定该处形状时，保持几何不动。

## 任何可重建构建都可以先留原版

在工具包根目录运行。OLD 是一个已经 bake 的工程或构建，NEW 和 VIEW 是各自独立的新目录，替换示例中的路径。手写和分层工程都可用。

```sh
node src/cli.ts fork OLD --out NEW --with-knot
```

- fork 复制最近一次烘焙的源码快照，不读取未烘焙的编辑，不继承预览。先确认输出的 buildId 对应想要的原稿。OLD 有其他工作时，后续比较请直接用返回的 base 路径。只运行可信源码。
- 仅在木节实验时加 --with-knot。它只加入一个局部函数，未改变画面。其他试验可省略。相同文件名的自写模块不会被覆盖。原始照片不随工程复制，采样输入保留当次烘焙所需的数据。
- 改 NEW 中的源码，按返回的 bakeArgs 用原尺寸和种子重新烘焙。分层工程检查 plan.json 与实际连接的层。手写工程保留原始粒度、方向和材质响应。若放弃新版本，直接继续使用 OLD。

```sh
node src/cli.ts bake NEW --size 512 --seed 37 --debug
node src/cli.ts focus OLD NEW --mask knot --out VIEW
```

这里 512 和 37 仅为示例。NAME 使用 OLD 的 review/fields/ 中实际存在的非空调试图名，省略 .png。focus 在周期图上选最大的四连通非黑区，用外接框中心给两个构建取景，v 从上向下。看 VIEW/index.html 的主视、双向光照、掠光、平铺和底色。遮罩连成整面时，改用更有辨识度的调试场再试。差图是局部渲染 RGB 变化，不是几何遮罩。需要严格保护时另用 [repair](repair.md) 并检查原始场和派生邻域。

## 纵切木板的局部函数

`branchSection(x,y,key,edgeMm,texture)` 接受单个枝节的局部坐标。x 是沿板方向的有符号周期距离除以纵向半轴。y 是相对节芯扣除倾斜后的横向距离除以横向半轴。key 在同一节内固定，edgeMm 为到板边的毫米数，texture 为已有的居中微扰，典型值约 −0.5 至 0.5。坐标、切面、节中心和配色都由作者决定。

```ts
import {branchSection} from './knot.ts'
// dxMm 为最短周期差，tMm 为横向位置，rxMm、ryMm 必须为正
const x = dxMm / rxMm
const y = (tMm - centerMm - dxMm * tilt) / ryMm
const cut = branchSection(x, y, branchKey, edgeMm, texture)
const w = strength * cut.support  // strength 在 0 到 1 之间
const bendMm = oldBendMm + w * (ryMm * cut.shift - oldBendMm)
const acrossMm = tMm - bendMm
const knot = oldKnot + w * (cut.core - oldKnot)
```

- 先单试轮廓或绕流。共享 acrossMm 给年轮、长纤维和导管重新取样。替换旧偏转，避免两次叠加。仅在有明确定义的单个枝节附近求值，多个节影响区重叠时限制总权重。
- core 是局部节芯覆盖。rim、check、light 分别给出断续边缘、细裂和芯内明暗线索。press 是局部挤压权重，适合调低密纹的对比度或调节局部带状变化。所有输出都须由 support 限定，strength=0 应恢复原始数值。不要把亮度直接复制到高度或粗糙度。
- 样例以约 200 mm 宽的木板观察，离板边 16 mm 内关闭，32 mm 后完整生效，归一化半径 3.2 到 6 淡出。窄板、端面、贴边节和低分辨率微节请重新设计或跳过。

在分层工程中可直接改写受影响的层，另参见[分层试验](workbench.md)。
