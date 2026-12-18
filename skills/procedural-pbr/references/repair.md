# 定向返修

用一轮对照回答一个问题。例子选用「雨后砖缝明明变暗，换光时砖面为什么仍像一整块干漆」。先核对粗糙度图是否保留干湿差异，再决定修改哪一段代码。

## 在项目中操作

1. 保存 bake 输出的 builds/ID。旧构建和解压交付包都能用来复核。只修改可编辑工程，交付包的 source 是重建快照。命令在工具包根目录执行，替换下方的 PROJECT、OLD_BUILD、ID 与 NEW_DIR。每次选择未使用的报告目录。
2. 运行 `node src/cli.ts repair PROJECT --out NEW_DIR`。先看 repair.md 的目标，打开 index.html 切换通道、原图、遮罩、3×3、换光和掠射光。半幅偏移把边界移到画面中央。用 `--json` 读取机器数据。仅烘焙六图也能检查，光照证据需要 preview。
3. 选一个画面支持的假设。检查代码中的最后一次写入、遮罩范围和增益。动作卡来自实际导出的源码、分层关系和算子库。行号来自首版快照的文本匹配。候选位置可能包含已经被覆盖的赋值。自行决定采用、改写或放弃示例。调试看不到遮罩时用 bake --debug。旧版手写入口可能没有对应的分层实现。
4. 写下预期变化和至少两项必须保留的内容。输入、幅面、采样分辨率、种子、光照套件保持一致。修改后重新 bake 和 preview。两次都传 PROJECT 会读到同一份 current.json，首个参数务必使用首版的构建路径。
5. 运行 `node src/cli.ts repair OLD_BUILD --against PROJECT --focus ID --out NEW_DIR`。提示 ID 从首版报告中选。比较目标读数、实际变化字段、原遮罩外改动、原有问题和新增提示。换光时细节丢失或出现越界，退回可编辑副本缩小改动。达到需求并确认没有不可接受的副作用就结束。没有图像依据时保留原稿，记录理由。

## 举例

```sh
node src/cli.ts repair OLD_BUILD --against PROJECT --focus flat-roughness --mask wet --motion --out work/recheck
```

只允许湿区内粗糙度变化。先看 material.ts 中的 roughness 写入，再看 layer-wet.ts 的输出。若只是当前反光缺失，复用已有 wet 分布调节反射。wetGain 会改变下游青苔，wetResponse 可能同时改变底色。需要严格保留底色时，单独修改粗糙度计算。推荐先看同一工程两版的换光图。

| 选项 | 作用 |
| --- | --- |
| --focus ID | 从首版提示中选一项。默认按技术错误、可量化问题、背景线索的顺序选择。 |
| --mask wet | 使用首版原始调试图中大于零的像素，锁定同一张遮罩。全黑、全覆盖不能验证局部性。 |
| --allow basecolor,mask-moss | 显式扩大可变范围。只在确实计划让这些通道或遮罩联动时使用，并说明理由。 |
| --lock normal,ao | 增加必须保留的字段。遮罩名使用 mask- 前缀。与 --allow 冲突会报错。 |
| --family brick | 指定创作方法所属的材质族。不会改写工程的物理计划。 |
| --motion | 两版都使用浏览器的正交平移采样实验。查看热图，再在游戏视距复核。 |

默认锁住目标之外的通道与遮罩。高度目标允许法线与 AO 派生变化。空遮罩目标根据依赖图放开下游场和相应通道。若对高度使用 --mask，连法线和 AO 的邻域影响也必须落在指定区域内。像素改动按解码后的数值逐点计算，高度使用两版各自的米制编码和量化容差。单参数源码约束、分区权重与裸钢检查可继续用 audit-edit。

## 判断证据

- 技术错误会阻断该版视觉统计。输入条件不一致时暂停归因。没有计划或没有诊断遮罩时，只使用可获得的证据。旧项目中附加了计划也请先确认实际入口用到了该层。
- 同类 P10–P90 来自随包的本地样本统计，至少五个有效样本才提示范围。雨后、清漆、磨损和特殊尺度可以偏离分布。只有输入与本地测量的图像摘要、选区和标尺一致才使用参考匹配。受光照影响的颜色需人工核对。无原分析可另用 match 指定图像。
- 提示消失且原指标沿预期方向变化，才可能标记 improved。它仍需看图。partial 表示数值有改善但提示仍在。review 包含新增提示、依据不足和纯统计观察。unchanged 表示交付六图未变化。blocked、incomparable 和 regression 返回非零退出码，先读报告。报告在全新目录生成，不修改输入构建。
- 首版与复测都是计划中的重点证据。区内与区外均值只能表示关联。用 study 关掉一层或替换一个算子核对原因，避免为了消除提示而直接增加随机噪声或抹平结构。

## 留下作者判断

看过图后，可在报告目录单独记下结论。下面展示一次继续返修的选择，理由必须换成自己实际看到的现象。

```sh
node src/cli.ts repair-note work/recheck --choice revise --views roughness,grazing,motion-heat --why "水膜位置正确，但掠射时砖边过亮。保留覆盖范围，收窄粗糙度变化再试。"
```

keep 采纳候选，revise 继续修改，revert 放弃候选，intentional 表示单版中有意保留的效果。decision.json 保存作者自述、输入版本、选用视图及内容摘要。它与自动判断并列，不能证明模型实际看过图片。已有决定不会被覆盖。这一步不影响资产导出。
## 先声明修改范围，再核对终稿

一次修复有时同时影响多张图。先写下允许变化的层和必须保留的内容，再比较，避免看完结果才扩大范围。示例中的 wet 只适合确实要改湿度场的工程。

```sh
node src/cli.ts repair OLD_BUILD --against PROJECT --layers wet --lock metallic --out work/check2
node src/cli.ts bundle PROJECT --repair work/check2 --check-rebuild --out exports/finished
```

- 默认只检查所选目标的影响范围。标准分层入口可加 --layers wet,moss，沿首版的 from 关系追踪下游、调试遮罩和高度派生图。手写入口或自定义连接无法确认时，用 --allow roughness,metallic 明确授权的字段。--lock 优先于层推断。--allow 和 --lock 不能直接冲突。仅改水膜反射时无需放开整个 wet 层。
- --mask 固定原遮罩，所有通道在遮罩外都应保持，包括法线与 AO。高度改变可能引起邻域响应，请看实际影响，不能默认放行越界。
- 原报告必须来自本版工具。bundle 会重新运行该报告的目标、范围和检查条件，以实际交付快照作第二版。首版在其他工程时，另加 --baseline OLD_BUILD。只有 --baseline 时使用默认诊断。不要传同一构建两次。先让两版都具备相同的 game 预览，再做成对检查。
- 交付的 review/final.json 记录首末构建和报告哈希，review/final-repair/index.html 保留新对照。prior 为 single、earlier-pair、same-final 或 baseline-only，区分作者输入和自动复测。不可比、越界或退步时不会发布绑定交付包，查看输出路径旁的 .retest 目录。review、partial、unchanged 等状态仍需人或 Agent 复核。新版本不继承旧作者的保留决定。
- 没有返修时原 bundle 命令仍能工作，记录 unbound。它只证明未关联复测，不能算成对通过。
