# 从需求选择算子

查看工程预览的 review/tile.png，试着在平铺时描述最显眼的结构。模型可以直接运行 `node src/cli.ts ops --list`，再用 `node src/cli.ts ops ID` 取一个可编辑的 TypeScript 研究示例。图鉴与 CLI 来自同一份可执行函数。31 个条目含单个算法和若干组合用法。可以在项目目录中修改、拆开或替换。

| 目标 | 先试 | 不理想时改哪里 |
| --- | --- | --- |
| 砖砌、拼板、铆点、镂空 | tileSampler 或 sdf | 先看 ID、接缝宽度和圆角，再加压力损伤 |
| 砂砾和孔隙 | scatter 与 poissonDisk 二选一 | 自然堆叠允许重叠，需硬间距才选泊松盘 |
| 断裂 | voronoiFracture 或 recursiveCracks | 前者是闭合分区，后者是有走向的裂隙。把整齐网格打散 |
| 石脊、沉积、冲刷 | ridged 加 thermalErode 或 hydraulicErode | 比原始高度和搬运差值，出现一圈圈台阶就减小速率 |
| 木纹、拉丝、布面 | directionalWarp、anisotropic、fibers | 先写年轮相位或纱线交织，保持细纹沿局部切线 |
| 漆层局部脱落 | edgeWear、blendMask | 以接触和湿气概率打断整圈亮边。颜料、氧化层和裸钢要独立 |
| 近看太干净，远处却满是噪点 | spectral、gabor、blendNormals | 先约束波长，再把无法分辨的微结构转到粗糙度。保留关掉微法线的对照 |
| 积尘、吸水 | cavity、slope、heightBlend | 区分附着位置和覆盖厚度，检查高点是否被填没 |

详细参数和返修练习按需读一页即可。

- [噪声、方向与线状细节](signals.md) · signals.ts
- [布局、散布、形状与断裂](patterns.md) · patterns.ts
- [频谱与向量位移](fields.md) · fields.ts
- [高度、侵蚀、磨损和分层](surface.md) · surface.ts

## 一次小实验

1. 运行 `node src/cli.ts init work/try --prompt "生锈的涂漆钢板"`。先画草图，判断板材是否有折边、锈从哪里开始。若板材平整且远离接触区，就不该凭空生成凸缘磨损。
2. 运行 `node src/cli.ts ops edgeWear --write work/try`。新文件里的假砖块仅为输入演示。把它替换成刚设计的钢板高度，保留返回的凸缘遮罩。重复写入同名文件会报错以保护修改。
3. 在 generate.ts 顶部导入 `import { sample as contactMap } from './study-edgeWear.ts'`，在像素循环外算一次 `const contact=contactMap(ctx)`。完成主结构与各通道，返回时加入 `debug:{contact}`。示例若涉及物理量或法线，删掉显示用的 0–1 重映射再进入物理计算。
4. 先烘 512²，查看 contact 与高度。再将同一接触遮罩乘以局部磨损机会，查看新的覆盖图。用相同种子和灯光比较两版。没改善就回到更简单的一版。

导入类型和算子用项目内的相对路径。所有顶层 .ts 文件随烘焙归档，即使未被引用。旧项目可用 `node src/cli.ts ops --install 项目目录` 只补缺失模块。已有同名源码会原样保留，接口不同需自行核对。修改在项目根目录操作，避免改 builds 下的快照。

## 单位与质量检查

- 图鉴是 2 m 见方、256²、种子 17。坐标原点在图像左上，像素中心采样。向量单位看接口，名称以 M 结尾的量是米。示例若等比缩成原来 k 倍，保持构图时长度乘 k，单位面积数量除以 k²。实物尺寸固定时仅扩大取样范围，不能同时把每条纹理拉大。
- 像素间距为 `sizeM[0]/width` 和 `sizeM[1]/height`。调噪声前先确认目标特征跨多少像素，换档时保留版式和相位。FFT 只支持二次幂长宽。侵蚀步数不等同真实距离或时间。
- debug 用单通道 0–1。先看结构，再看全图平铺、近景和换光。把同一权重贯穿受影响通道，别把同一张灰图直接复制给六张输出。额外法线只放独立细节，组合前应是有符号、单位长度的切线向量。
- [钢板实现](../../examples/patina/generate.ts)展示局部返修，[织物实现](../../examples/linen/generate.ts)展示交织与额外法线。想复现请用 init --example patina 或 linen。示例目录内重导出文件供类型检查，init 会换成可离线运行的完整源码。
