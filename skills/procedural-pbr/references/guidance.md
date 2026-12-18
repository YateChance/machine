# 从画面选择一项可验证的改动

## 从一次对照开始

使用 Node 24，在完整工具包根目录运行。各输出路径须为新目录，使用本机已有或自己审阅过的代码。

```sh
node src/cli.ts init work/chips --prompt "灰色陶瓷方砖 6×6，少量边缘有磕口" --size-m .66,.66 --size 512 --no-study
node src/cli.ts recommend work/chips --example --json
node src/cli.ts study work/chips --common impact --size 256 --render --out work/chips-compare
```

打开 `work/chips-compare/index.html`，对齐主图、`mask-shape` 和 `mask-surface`。磕口应集中在少数块件边缘，不能把缝底切低。先看 base 和 custom，再决定是否执行下一条。用 base 可以回到试验起点。`--no-study` 省略默认草图对照，`--common` 是单独的试验。`init` 里的演示生成器仍需作者实现，已有可运行生成器可直接 bake。

```sh
node src/cli.ts pick work/chips-compare --variant custom --out work/chips-edit
node src/cli.ts bake work/chips-edit --debug
node src/cli.ts preview work/chips-edit --suite game
node src/cli.ts verify work/chips-edit
```

## 拆开用

- 只要函数时，`node src/cli.ts ops --common impact` 列出依赖、单位和例子。参见[六种最小调用](common.md)。独立生成器可沿用自己的坐标、颜色和响应。
- `start.json` 的 `common` 与起稿页、start.md 共用判断。`candidates` 是可试的单层替换，`declined` 解释输入限制或接线冲突。只给材质名或没有可辨机制时，不用硬挑。参考图只提供线索，需由作者说明可见结构并核实尺寸。文字里的否定和条件组合复杂时以实际需求为准。
- `study --common` 读取当前 plan，重新创建单层源码。`options/common-*.ts` 是初始快照。要运行亲自编辑过的片段，使用 `node src/cli.ts study PROJECT --layer surface --source FILE.ts --out STUDY`。代码以工程根目录为导入基准。若目标层已手写，保留源文件，按需显式比较。`--auto` 继续提供原先的基础对照。
- 不同层先 pick 一层，再运行 `recommend PROJECT --example`。同层替换互斥。手动组合时先把不同来源的场对齐，计算遮罩，再计算材质响应，最后派生法线和 AO。每次核对一个假设。改变 seed 或幅面后要重测。
- 除了输入的幅面和明确参数，片段里的数值为试验起点。比如 0.66 m 的图幅在 256 px 下每像素约 2.58 mm。若缺口只有一两个像素，先升到目标分辨率再决定轮廓是否合适。游戏远景还需测试实际 mip 与高光。

| 观察到的线索 | 先试 | 遇到以下情况应跳过或重写 |
|---|---|---|
| 颗粒有长轴、干泥有裂块 | cells 控制胞元，核对形状与暗谷 | 只有点孔，或每个胞元都变成等宽闭环 |
| 沟槽有分叉和渐隐 | paths 定路线与剖面 | 孤立凹坑、直缝或靠颜色形成的纹线 |
| 已有纹线共同绕行 | channels 在同一坐标回采 | 直纹必须保留，或联动区域越界 |
| 硬块边缘局部缺损 | impact 检查落点与截面 | 完整边缘、软凹坑或分块边界不匹配 |
| 接触磨亮或涂层被磨穿 | exposure 区分磨耗和穿透 | 仅有颜色变化。勿用 wear 直接决定露钢 |
| 细纹接近像素尺度 | footprint 检查方向和实际覆盖 | 已经带限，或要求清晰的凹孔几何 |

## 从症状回到字段

```sh
node src/cli.ts repair --symptom "整圈崩边" --json
node src/cli.ts repair FIRST --against REVISED --out CHECK --symptom "整圈崩边"
```

前者用于查找可疑场、应保留的部分和复看机位。后者检查两次实际构建，`FIRST` 和 `REVISED` 使用相同预览条件。要保护特定区域或通道，加[保护约束](repair.md)并查看报告。`--mask` 会锁住指定的原始遮罩，适合固定位置和形状的光学调整。若要缩小缺口，请用 `--lock mask-tile,mask-grout` 等锁定布局，另查前后缺口与细裂并集外的变化。法线和 AO 还会受邻近高度影响。手写描述只触发排查建议，不会更改判定。记录取舍、改动的主图、未变的部分和复看结果。画面没有变好可以撤回。不要以差异面积或采用次数作为质量分。
