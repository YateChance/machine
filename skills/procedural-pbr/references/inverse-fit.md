# 参考图逆向拟合

从一份能独立重建的程序出发，搜索能复现参考图统计规律的参数。空间布局仍由生成器和材质种子决定。单图无法唯一恢复灯光、反照率、高度和粗糙度，交付前必须在游戏视距复核。

## 选择起点

在包含 src/cli.ts 的目录运行。路径可用绝对路径。下列命令中的输出目录应为新路径。

```sh
node src/cli.ts fit --example flagstone --reference "road.png" --out work/road --size 2048
node src/cli.ts fit --example heather --reference "fabric.jpg" --out work/fabric --size 2048
```

| 结构 | 示例 | 优先检查 |
|---|---|---|
| 乱拼石板路 | flagstone | 石板数量、缝宽、填土与苔藓是否互相挤占 |
| 斜条纹短绒 | heather | 斜带方向、宽度、斑块与绒束尺度是否分开 |
| 砖墙 | kiln、wall | 砖的尺度、周期闭合、吸水边界 |
| 木材 | oak、weatherboards | 木纹方向、磨损和露木面积 |
| 砂岩 | sandstone | 层理与渗水 |
| 织物 | linen | 织线粗细和细节闪烁 |
| 金属 | steel、patina | 裸材与覆盖层、换光时的反射分布 |

当现有例子与参考相差太大，先自行设计结构或按图建分层工程。`fit` 既可拟合手写工程，也可拟合已经生成了可运行源码的 `--draft` 工程。带有 `job.json` 的快照请先通过 `fork` 从上层构建目录恢复。显式采样工程不能用于 fit。无需图像时，沿用文字起稿、烘焙、预览和导出。

```sh
node src/cli.ts init work/boards --example weatherboards
node src/cli.ts fit-plan work/boards --out work/ranges.json
node src/cli.ts fit work/boards --reference "boards.jpg" --config work/ranges.json --out work/fitted --budget 32 --size 2048 --json
```

## 参数如何生效

按 `--config`、工程根目录的 `fit.json`、自动推测的顺序选择一份配置，互不合并。建议先查看 `fit-plan`，结合源码检查量纲、板数奇偶、布局和表面身份。拟合只改变配置允许的数值。若要锁定某项，请从 parameters 删掉它，同时去掉依赖该项的快捷选项。原稿始终按原值测量，即使原值在区间之外。

```json
{
  "parameters": {
    "stoneCount": {"min": 16, "max": 42, "integer": true},
    "jointMm": {"min": 8, "max": 28, "step": 2},
    "deposition": {"min": 0.2, "max": 1.7}
  },
  "weights": {"color": 0.3, "contrast": 0.16, "scale": 0.22, "direction": 0.12, "structure": 0.2}
}
```

- `parameters` 接受 1 到 32 个已存在的参数。建议优先开放 3 到 8 个对游戏画面有影响的量。连续范围用 min、max，离散网格从 min 起每隔 step 取值，整数参数加 integer。错缝行数可设 min 为偶数、step 为 2。
- `generate(ctx)` 应为确定性纯函数。读取 `ctx.params`、`ctx.width`、`ctx.height`、`ctx.sizeM`、`ctx.seed`。小样会复用同一次模块加载，勿从磁盘再取参数、使用全局递增状态或依赖参考图文件。输出使用[标准手写接口](authoring.md)。分层项目中各层参数优先于 brief，同名量会回写到实际生效的位置。
- `weights` 可省略或部分重写。只影响全图、近景和远景内的五个统计项。权重为非负数，会归一化。按颜色联合分布、亮度与色差对比、多尺度细节能量、方向和空间相关结构比较。小样之间不按逐像素位置计算误差。图像边沿若不连续，周期统计会受影响，宜选取代表区域。
- `periodAxes` 可选。对整数相位 `axisU*u + axisV*v` 的生成器，将它设为 `["axisU","axisV"]`，二者都需开放整数范围。u 从左到右，v 从上到下。程序按取景范围估计亮度频谱，仅提议频率，舍弃相位。可参考 [heather](../examples/heather/generate.ts)。
- `calibrateColor` 可选。启用时在 brief.params 另设 `tintR、tintG、tintB、tintS`，起点均为 1，在生成器返回前调用 `tintPigment(baseColorLinear,ctx.params)`。这四项不重复写入 parameters。新建工程可从 kit.ts 导入该函数。根据双灯下的通道均值和色差分散程度生成有限的整体颜色增益与饱和度候选，每项限于 0.65 至 1.45。只改线性底色。存在强偏色、灯光污染或需要锁定染料时关闭。
- 新版 `fit` 不把图像数据写入生成器、参数或交付物。既有 guided 的统计描述可能留在参考工程中。输出报告用本地链接显示原图，移动后可通过重选原图恢复。交付游戏只需 `asset`，勿把个人照片放进游戏目录。

## v2.1 的结构搜索和感知误差

在 `fit.json` 根部声明 `"profile": "flagstone"` 或 `"profile": "heather"` 使用专项，其他材质默认 `generic`。命令行 `--profile` 可覆盖本次设置。两个内置例子都有两套生成代码。自编工程若要参与算法竞争，在 `brief.json` 的 params 里设置 `"recipe": 0`，在 `generate.ts` 根据该编号切换真实算法，在 `fit.json` 根部增加如 `"recipes": {"0":"锯切板","1":"劈裂板"}` 的编号表。2 至 4 个非负整数编号必须包括原稿编号，另外至少提供一项连续或网格参数。不要再把 recipe 放入 parameters。去掉 recipes 配置即可锁定算法。

初筛和复核共用以下六项。两盏灯先分别测量再平均。正视和远景由 Three.js 以同一视野分别渲染，远景的长边约为正视的四分之一。复核尽可能额外渲染细节视图，受参考选区、交付边长、复核长边三倍及 1024 像素上限约束。

| 项目 | 默认权重 | 观察方式 |
|---|---:|---|
| 全图 global | 32% | 颜色分布、对比、尺度、方向与结构 |
| 局部 local | 13% | 借鉴 STSIM 的多尺度方向滤波。比较局部能量和相邻响应乘积分布，数值与原论文指标不可互换 |
| 分区 regional | 12% | 区分亮区、暗区及交界，再比较色差、亮度和起伏 |
| 专项 special | 18% | 石块面积分布、缝宽、土苔份额，或条纹方向、宽度占比和暖斑尺寸。专项置信度不足的份额回退至全图，generic 全部回退 |
| 近景 detail | 17% | 两图各取 3×3 个区域，求九对区域的一对一最小总代价。位置可换，每块只能使用一次。短边不足 24 px 时退回一块 |
| 远景 distant | 8% | 低分辨率下的图案节奏、综合色调和过滤后对比 |

`report.json` 的 `selection.reasons` 给出入围原因。`finals[].primary.vector` 是六个分项，`.parts` 仅描述全图内部五项。`summary` 的缝宽和斑宽按图像短边归一，面积按选区面积归一，方向为图像向右顺时针 0 至 180 度。亮暗分区对照明、污渍、阴影和反色敏感，局部片段与泥土可能合并。遇到错误归类，用 `--profile generic` 复核。跨版本、取景、权重、种子或视口不同的分数不宜直接比较。

## 试算与复核

| 参数 | 默认 | 用途 |
|---|---:|---|
| --budget | 32 | 2–512，含原稿、频谱和颜色提议。可用离散组合用完会提前停止 |
| --probe | 192 | 小样 48–512，不能超过 review |
| --review | 512 | 复核长边 64–1024，不能超过 size。低分辨率时自动下调默认值 |
| --top | 2 | 除原稿外追加复核 1–6 组，最多 budget 减一 |
| --size | 1024 | 最终六图边长 64–4096，重点材质建议 2048 |
| --coverage | 1 | 取幅面内与照片同宽高比的最大居中矩形。0.5 放大两倍，2 可查看重复，范围 0.1–4 |
| --crop | 全图 | EXIF 转正后的 `"x,y,w,h"`，左上为原点，最小 16×16，选择不透明区域 |
| --search-seed | 71 | 搜索序列的整数种子 0–4294967295，与材质种子分开 |
| --profile | 工程设置 | generic、flagstone 或 heather |
| --preference | 默认权重 | 自选校准输出 JSON |
| --json | 关闭 | 输出机器可读路径、分数、警告和耗时 |

1. 以同一相机和两个灯位对每个小样运行 Three.js。按算法均分可用的结构搜索预算，先在可用参数范围内尝试由边缘、缝宽或条纹估计的起点，用分层采样覆盖范围，再做差分进化和局部探查。启用染色校准且预算至少 8 时，至多保留 4 个预算名额给染色校准。首次评分失败会报错。无效候选被记录并排除。
2. 先保留非原稿最低误差方案，再在误差相近的方案中按外观、结构和算法差异选择，过滤重复染色。不同算法若已优于原稿且离最低误差不超过 0.04，也可竞争剩余名额。入围稿和原稿一起在 review 分辨率下重新生成，用相同的两个材质种子分别比较，主种子占 70%，备用种子占 30%。不通过换种子来挑选某一块石头的位置。
3. 入围组再按 size 烘焙，使用实际生成的贴图，在相同 review 视口比较双光平均误差，另跑游戏预览及技术验证。实际工作量还包括这些复核、游戏预览和离线重建，不能把预算当成总渲染次数。
4. 复核加权误差需优于原稿，备用种子误差不能高于原稿的 1.1 倍再加 0.0001，最终双光误差至少相对下降约 0.5%，且不得增加新的边界提示项。否则保留原稿。数值门槛是工程选稿策略，无法代替玩家的审美。

## 人工偏好校准

先打开本次输出目录中的 `blind.html`。参考图固定，两侧为随机排列的入围稿，原稿也参加。可切换光照、选择接近的一侧或平手，导出已作答的票据。界面隐藏了编号和分数，离线源码仍有图片路径。票据包含参考指纹、匿名会话号、候选误差和选择，不含图像。校准由本地程序执行。

```sh
node src/cli.ts calibrate-fit votes1.json votes2.json --out weights.json
node src/cli.ts fit --example flagstone --reference "road.png" --preference weights.json --out work/personal
```

按参考文件指纹分组，使用带正则项的 Bradley–Terry 模型拟合六个非负权重。同一参考的不同裁剪不跨验证折。同一会话不能重复计入。检查输出中的 `validation` 和 `warnings`，参考少、全平票或留出预测不比默认好时建议沿用默认值。没有足够独立参考图时，无法据此证明普遍改善。不会自动更改工具包默认值。

## 如何接着改

打开 `index.html` 查看参考图、原稿和候选，用左右灯光和第二种子检查是否只在一个方向或布局下相似。`report.json` 含范围、种子、试算记录、量测、警告和源码摘要。`project` 是已选工程，`choices/编号` 是其他复核工程。`asset` 含游戏交付。候选工程需要重新烘焙才有游戏预览。

| 观察 | 下一步 |
|---|---|
| 大轮廓或材质类别不符 | 先改结构算法，增加预算不能产生原生成器做不到的形状 |
| 尺度差距明显 | 先查相机取景、幅面和图案周期，检查 mm 与 m 单位 |
| 多组参数给出完全相同的输出 | 检查参数是否接到 ctx.params、细节是否被低分辨率滤掉、值是否饱和 |
| 换种子后恶化 | 看覆盖、尺寸和组织方式，把偶发细节与主体规律分开 |
| 颜色更近但表面变差 | 收窄或锁定色调、几何和反射参数，优先比较正常游戏视距和换光 |

若选择其他候选，把下面的编号替换为实际存在的目录。改稿后可对该工程再次执行 fit，或直接烘焙导出。

```sh
node src/cli.ts bake work/fitted/choices/0 --size 2048 --debug
node src/cli.ts preview work/fitted/choices/0 --suite game
node src/cli.ts verify work/fitted/choices/0
node src/cli.ts bundle work/fitted/choices/0 --out work/shipped --check-rebuild
```

