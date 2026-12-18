# 从需求到第一张结构图

先选一个最能决定外观的问题。是层状岩石的退蚀方向、木板中纤维怎样绕节，还是钢板表面到底露出哪一层？只选一个重点即可。未确定基底的需求先看原图或问清实际用途。

## 先做一个能被推翻的假设

在 design.md 写四句话。以“黄褐色薄层砂岩，裂隙周围更破碎”为例。

- 远看靠不等厚的沉积层辨认，近看靠硬脊的边缘和颗粒。
- 估计幅面 1.6 米。512 草稿的每像素约 3.13 mm。不能靠单粒砂子的轮廓支撑观感。
- 如果是软层退缩，先画 hardness，再用它决定易蚀区。只有色线而无高度证据的矿物纹不应被挖空。
- 改 erosion 后，硬度与主裂隙位置应保持。先用掠射光看剖面，再核对高度变化。

从 `compose "需求" --size-m 1.6,1.6 --size 512 --deep --json` 看计划。命令前缀为 `node src/cli.ts`。stages 按先后排序，from 只引用更早的字段。ops 指向可单独执行的研究示例。detail.pixelsXY 给出试用特征的横纵像素尺寸，按毫米数乘分辨率再除以实际幅面毫米数估计。这里的特征宽度和参数都是试验值。换尺寸时重新计算。参考选区有可靠实物量测时优先采用量测。

## 将草图接入生成器

用 `init work/name --prompt "需求" --deep` 创建项目。用图则在同一条命令里加 --reference。读 composition.md 与 guidance.md。类别错误时在新目录显式指定 --family。没有命中时保留自己的结构判断，工具不会猜一个数值族。

1. 打开 structure.ts，先确认它表达了需求中的主结构。它可独立执行。使用 `structure work/name --out work/name/check-1 --deep`。A 为起步结构。三个专项的 B 分别试验规则层距、直通纤维或整圈接触。其他类别 B 为同一场做一像素邻域滤波，判断局部变化是否过度依赖锐边。两者没有胜负预设。
2. 打开 check-1/index.html，切换平铺。按 fields.json 检查 min、max 和逐场变化像素。若某区域应该保持而 B 改动它，先分离随机流和坐标。可替换 B 为自己的候选方法。structure 只读取当前 brief 的尺寸、种子和参数。不会自动加载原图。参考图项目中先核对 reference.ts 再自行使用可信测量。
3. 完成主场后再写状态、通道和微细节。下面仅示范如何将砂岩的相对退蚀量转成米。一次性把结构函数放在像素循环外。替换 generate.ts 的演示公式，保留自己的颜色、粗糙度和材料身份分配。

```ts
import {structure} from './structure.ts'
import type {Context} from './kit.ts'

export function retreat(ctx:Context){
  const fields=structure(ctx)
  const {susceptibility}=fields
  const gain=Math.max(0,Math.min(1,ctx.params.erosion??.4))
  const retreatM=susceptibility.map(x=>.004*gain*x)
  return {fields,retreatM}
}
// 进入 generate(ctx) 后先计算一次 const {fields,retreatM}=retreat(ctx)
// 循环中计算 heightM[i]=intactHeightM[i]-retreatM[i]
// 返回时用 debug:fields 保留可观察的中间量
```

4. 先用 512、--debug 烘焙并打开输出图。需要更复杂机制时拆读相近案例的一段代码。在同一机位验证高光、形态与磨损，不要用一张灰度场等比例驱动所有通道。

## 按需借用完整案例

| 需要解决的问题 | 起点 | 单独改变 | 先检查 |
| --- | --- | --- | --- |
| 硬度不同怎样影响剖面 | [砂岩设计](../examples/sandstone/design.md) · [源码](../examples/sandstone/generate.ts) | erosion 从 0.12 到 0.94 | bedding 和 joint 不动，易蚀区向内退 |
| 木结为何像贴纸 | [橡木设计](../examples/oak/design.md) · [源码](../examples/oak/generate.ts) | flow 从 0 到 1 | knot 位置不动，grain 偏转 |
| 薄蜡对木面有什么影响 | [同一橡木案例](../examples/oak/generate.ts) | wax 从 0 到 1 | 亮斑随光移动，孔洞与年轮不动 |
| 掉漆是否错误地暴露了金属 | [钢板设计](../examples/steel/design.md) · [源码](../examples/steel/generate.ts) | chipping 从 0.22 到 0.88 | 旧漆和锈区不带金属反射，板缝与划痕不动 |

在游戏预览里核对主视、换光与六个通道。把机制迁移到其他材料时先换掉不成立的假设。例如釉面瓷砖也能用多层剥离，但露出陶土不产生金属反射。印花木纹若印在钢板漆面，应先保留板件几何，只有颜色使用木纹坐标。

## 验证改动范围

同一工程、同一源码、等尺寸和种子，先在 brief.json 明确写出参数值。两次都带 --debug，只改一个参数。下面 LOW 和 HIGH 为两个实际构建目录，例如 work/name/builds/加上 16 位版本号。前后两份输出都需要保留。

```sh
node src/cli.ts audit-edit LOW HIGH --parameter erosion --mask editZone --lock bedding,hardness,joint,mineral,susceptibility --changes height,basecolor,roughness
node src/cli.ts audit-edit LOW HIGH --parameter wax --mask waxable --lock board,knot,grain,pore,ray --changes basecolor,roughness
node src/cli.ts audit-edit LOW HIGH --parameter chipping --mask editZone --lock joint,rivet,scratch,risk --changes height,basecolor,roughness,metallic --partition joint,paint,undercoat,primer,rust,steel --metal steel
```

- --changes 列出每个预期发生可测变化的直接通道。--mask 取非零的 8 位调试像素。连续小权重可能舍入为零，先用量化前数据做覆盖整个允许区域的二值 editZone。不要用改动后的结果倒推允许区域。--lock 指定应保持相同的调试图。命令输出 JSON，加 --report NEW_FILE 单独归档。
- 高度按两个版本各自的 16 位编码范围还原成米，允许的量化差为两步长之和的一半。法线和 AO 会受邻域影响，有高度改变时只报告这两图是否改变。高度保持时要求二者不变。需要逐像素约束的辅助法线另写专项测试。
- --partition 按逐像素面积权重检查总和，为每个 8 位通道留半个灰阶舍入误差。--metal 核对一张合并的裸金属覆盖图。油漆、氧化物和接缝填料的例子见钢板。
- 技术通过只说明检查约束成立。若改动太小、方向错误或看起来生硬，仍需回看同位置的图像。改变算法时用平行构建与视觉对照，audit-edit 专用于单参数实验。
