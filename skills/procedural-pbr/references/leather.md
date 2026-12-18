# 先判断皮革有没有可辨识的粒面

本分支用于静态、不透明、可平铺的粒面革。先读需求或放大参考图，选一项值得验证的假设。缺少方向、粒径或磨损证据时在 design.md 标为试用值。保留自己写主结构或只借用局部算子的选择。

| 观察 | 先做什么 | 如何否决这个方案 |
|---|---|---|
| 一颗颗钝圆凸起，几乎没有方向 | 用 `cell` 取得现有 Worley 粒面，在同等节距看法线 | 掠光下每一粒都像小球，就用 `stretch` 试不规则脊和有断续的沟 |
| 沟网可辨，亮岛有倾斜的长轴 | 用 `stretch` 对齐轴向、节距、扁长比，再看轮廓是否连续成圈 | 规则蜂窝或碎石感明显时先增大 breakup 或降低 reliefM。不要先叠更多噪声 |
| 大轮廓合适，但粒面内部缺少细小定向起伏 | 其他参数不动，另试 `fiber` | 只有高光针点增多，或正常游戏距离看不到变化时，回到 stretch。将 micro 设零可重现相同的变形胞元 |
| 主要特征是点孔、拼接线、平滑涂层或大褶 | 先自行构造对应的高度和遮罩，按需借用凹点或局部 Gabor | 不能确认存在胞粒时，避开显眼的规则沟网。可以单独调用 folds.ts 和 contact.ts，不必套用粒面 |

## 创建可编辑的独立工程

以下用栗棕包覆革示范变量控制。先在工作区建起稿。三个子工程可按需选做。原有分层试验、手写逻辑和工程文件保留在原处。分支继承需求、幅面、种子、参考策略与可用的显式节距或方向，独立建立染色和几何。没有指定节距时使用粒面示例的 8 mm，原起稿的自动估计不会约束此分支。

```sh
node src/cli.ts init work/hide --family leather --prompt "栗棕色家具包覆皮革，斜向不规则粒面" --size-m .48,.48 --pitch-m .008 --size 1024 --seed 23 --no-study
node src/cli.ts leather work/hide --out work/base --mode cell --angle-deg 37 --relief-mm .47 --breakup .77 --dye "#6f3e27"
node src/cli.ts leather work/hide --out work/slant --mode stretch --angle-deg 37 --relief-mm .47 --breakup .77 --dye "#6f3e27"
node src/cli.ts leather work/hide --out work/fine --mode fiber --angle-deg 37 --relief-mm .47 --breakup .77 --dye "#6f3e27"
node src/cli.ts bake work/slant --debug
node src/cli.ts preview work/slant --suite game
node src/cli.ts bundle work/slant --check-rebuild --out work/delivery
```

需要对照时，将后三句的路径换成另一份工程及新的交付目录。查看近景、掠射、换光、3×3 平铺和五帧移动。写下具体位置、哪个通道支持判断、是否值得保留细纹。在工程 `brief.json` 改数值，或打开 `generate.ts` 和 `leather.ts` 换掉相应公式。分发后的快照以 `source/job.json` 锁定烘焙设置，在交付根目录用 `node source/bake.ts rebuilt` 原样重建到新目录。

## 控件与尺度

- `--mode` 默认为 stretch。`--pitch-mm` 是希望的平均点距，单轴取整为完整周期。若原来指定了两个不相容的节距，请明确新的单一节距。每轴至少 3 个扰动点，总数上限 500000。工程的 pitchM 与 reliefM 单位为米。
- `--aspect` 取 1–3，控制局部度量扁长比的上限，和分割得到的颗粒长短比不同。`--angle-deg` 从图像向右顺时针计。传入角度优先于起稿方向和参考估计。`--breakup` 为 0–1，越大越容易在局部弱化沟槽。基础胞元忽略这三项。
- `--relief-mm` 为起伏系数，上限为节距的四分之一。高度图的米制偏移和跨度见 manifest.json。`--dye` 设 sRGB 色值。染料不会改变高度。普通皮革为非金属，法线和 AO 均从高度生成。
- `--micro` 为 0–1，只影响 fiber。微纹波长约为节距的 0.37 倍。若每波不足 2 像素会被滤掉，2–3.5 像素间逐渐恢复。`--pore-gain` 为 0–1，关闭只影响细凹点。可把 generate.ts 中 coverage 换成 fade 或 off。先核对像素密度，勿用提升强度补偿不足的分辨率。
- `review/fields` 中 grain 为粒面起伏，groove 越亮沟槽越强，pores 越亮细凹点越深。direction 中灰为相对全局角度零偏移，黑白端分别为 −90°、+90°。micro 中灰为零微纹。方向图记录设计目标，实际轴向需从生成的高度另测。

## 有图和无图

文字输入时由作者把描述转成可检验的参数。图片输入在 init 加 `--reference "piece.jpg" --mode guided`。先检查选区、提示词方向和 reference/analysis.json。guided 只用摘要，例如允许采纳的主色和有置信度的主轴。光照不可靠时自己指定染色。允许像素重组才使用 `--mode sampled`，在粒顶注入授权图块的高频残差，随源码携带 sample.rgb 等必需数据。核对最终 input，拒绝的采样方案会在起稿时退回 guided。

先选一块凸粒可辨的皮面。大褶、拼缝和点孔会干扰方向与粒径的判断。不可从未知标尺断言材料物理粒径，也不能从底色亮暗固定推断粗糙度。若图中没有可靠长轴，先比较两个方向，再决定是否保留。

## 在自己的算法里复用

`grainSampler(ctx,'stretch')` 返回可平铺的 sample(u,v) 与 angleAt(u,v)。后者返回弧度，可传给 `gabor(ctx,{angleAt,wavelengthM,radiusM})`。`grainFields(ctx,mode)` 输出五个连续场，`leatherFinish(ctx,fields)` 映射为线性底色、米制高度、粗糙度和金属度。可替换其中一层，保留其他层比较。法线采用切线空间 +Y，游戏接入用 game/loader.js。

## 褶皱与接触状态

当需求包含软包、挤压、磨亮或细痕时，从同一份起稿建独立工程。只有细粒的需求仍可沿用干净版。`--finish used` 是可编辑的试用组合，默认不自动叠加。省略该选项时也能单独启用某个效果。建议先看平铺，再按需要做一组局部对照。

```sh
node src/cli.ts leather work/hide --out work/used --mode stretch --finish used --angle-deg 37 --relief-mm .47 --breakup .77 --fold-seed 29 --dye "#6f3e27"
node src/cli.ts bake work/used --debug
node src/cli.ts preview work/used --suite game
node src/cli.ts bundle work/used --check-rebuild --out work/used-release
```

| 现象 | 修改入口 | 检查依据 |
|---|---|---|
| 皮面像被划开，沟肩过尖 | 适当增加 `--fold-width-mm`，降低 `--fold-mm` | 只改深度时，offsetX、offsetY、grain 和 scratchPath 应保持原样，接触可因几何改变而重算 |
| 粒面浮在褶沟上 | 把 `--squeeze` 从 0 与 0.85 作对照 | 检查沟肩颗粒是否受挤压，染色是否随纹理移动。只改高度时底色不应跟着变 |
| 整面有重复弧线 | 先将 `--fold-mm` 降至 .45，再调整 `--fold-angle-deg` 和 `--fold-seed` | 观察 3×3 和远景。低褶深只能减弱重复，不能消除固定周期 |
| 油亮成片、褶底也亮 | 先查 contact，再减小 `--polish` | 只改粗糙度。避免用染色模拟固定高光 |
| 用旧的区域像被熨平 | 降低 `--flatten` | 只改微高度，保留宏观褶皱。允许法线和 AO 变化 |
| 浅痕太密或太深 | 用 `--scratch-seed` 换位置，用 `--scratch` 调强度 | 强度置零时 scratchPath 仍存在，实际 scratch 为零。换褶皱不应让事后划痕游走 |

- `--finish used` 默认挤压 .85、磨亮 .72、压平 .68、浅痕 .56，四项范围均为 0–1。褶宽为 21 mm 与短边 11% 中较小者，深度系数为宽度的 5.8%。手设宽度范围为 0.1 mm 至短边 16%，深度上限为宽度的 24%。褶皱方向默认 −32°，图像向右为零，顺时针为正。工程中 foldWidthM 和 foldDepthM 使用米。
- 无褶对照需同时关闭 `--fold-mm 0 --squeeze 0`。再把三项接触强度归零，即可对照纯粒面版本。`--fold-seed`、`--contact-seed`、`--scratch-seed` 分别控制轨迹、压力和划痕，不指定时由全局种子分流。
- 原始字段在 `folds.ts` 中，dxM、dyM、heightM 为米制浮点值，tangent 为弧度。调试图 fold 表示沟的位置及相对轮廓，foldArea 显示支撑区域。offsetX / offsetY 用 `0.5 + 1.8 × 位移 / 名义宽度` 映射到灰度并截断。direction 随源材质移动，实际变形后方向需从高度复核。
- 染色和粒面先生成，已有采样残差也先进入表面。`bendSurface` 一起移动所有连续通道，后加接触、压平和浅痕，最后从米制高度派生法线与 AO。它适用于连续表面，不要用双线性插值移动整数 ID。锁定主通道时比较原始米制数值，整张高度 PNG 的归一化区间可能因极值改变。

### 跨材质复用的边界

树皮可以共用轨迹、方向和位移，分叉沟另设更陡的截面。不同底材可复用压力分布，`contactFields(ctx,目标高度)` 根据新表面重算接触。直接把皮革的 contact 当作漆层磨损，会让皮革颗粒出现在金属断面上。皮革磨亮仅减粗糙度，漆层磨薄仍为非金属，露出钢底才增加金属度。用同一版高度切换磨亮强度，核对接触区。
