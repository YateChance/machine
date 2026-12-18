---
name: procedural-pbr
description: Create tileable Web game PBR materials in TypeScript from text or a local reference. Use for inverse fitting of editable procedural generators, Three.js visual review, six-map export and offline source rebuild.
---

# 程序化 PBR 材质创作与逆向拟合 · v2.1

你负责选结构、写生成代码、看渲染和做取舍。工具包在本地计算。不要自动搜集图片、调用外部生成模型或把光照画进底色。适用静态、可平铺、不透明表面。

在独立解压的工具包根目录工作。先确认此处有 package.json、src/cli.ts 和 skills/，不要在游戏工程根目录安装工具包的依赖。使用 Node 24+。首次在此目录运行 `npm ci --omit=dev --include=optional` 和 `npm test`。预览需要本机 Chromium、Edge 或 Chrome，可通过 `PBR_BROWSER` 指定可执行文件。工程路径可以是游戏项目中的绝对路径。只运行可信生成器。

## 有参考图时，先判断哪些规律值得拟合

查看原图，确认目标图案、基底、尺度和光照污染。挑选具有代表性的正视区域。先决定要保留的两项特征，再选生成器。无图时直接走下方的文字流程。

- 若已有适合的可编辑工程，检查 `generate.ts` 真正读取的 `ctx.params` 和 `fit.json`。用 `node src/cli.ts fit-plan PROJECT` 查看范围。没有配置时仅给出启发式建议。保留用户锁定的结构、覆盖尺寸、金属身份和种子，必要时只开放想调的几个数值。
- 若从零开始，乱拼石板用 `flagstone`，混色斜纹短绒用 `heather`。也可以先 `init` 一个例子，再换掉不合适的结构。材质机理不符时先写生成器，把关键变量暴露为参数。参见[拟合手册与配置](references/inverse-fit.md)。
- v2.1 默认从正视、局部、分区、专项、近景与远景共同选稿。自编生成器通常选 `generic`。只有浅石暗缝或浅条深底绒面才选相应专项。先查看两类示例的 `design.md`。当同一需求存在两种可信的构造方式时，用 `ctx.params.recipe` 分支和 `fit.json` 的 `recipes` 让结构一起竞争。勿将同一算法换色冒充另一种结构。
- 执行 `node src/cli.ts fit PROJECT --reference "photo.jpg" --out NEW_DIR --size 2048`。也可用 `--example NAME` 代替 PROJECT。默认总计 32 个小样，复核原稿和最多两个候选。程序内部试参不需要模型逐个干预。尊重用户给的预算和创作轮次。
- 打开 `NEW_DIR/index.html` 和 `asset/review` 中的主视、换光、近景和平铺。检查主图案的数量、方向、交界和局部细节。若数值下降但观察目标变差，优先保留好稿。主结构错误时改代码，单项参数卡在边界时复查单位和范围。技术提示与目视判断各自记录。
- 打开 `report.json`，查 `selection.reasons`、`finals[].primary.vector` 和 `referenceStats.review.summary`。用实图复核最大的误差项和任务中必须保留的特征。若差距来自石块轮廓、纤维组织等生成器限制，优先改源码。说明实际采用的结构、关键差异和剩余问题。数值不能跨版本比较，低置信度估计不作为硬约束。
- 如用户愿意挑选，优先让其查看 `blind.html`，避免提前展示分数。仅按用户真实选择做[偏好校准](references/inverse-fit.md#人工偏好校准)，禁止补票。未指定权重时保持默认。
- `NEW_DIR/asset` 已含六图、可重建源码和 Three.js 接入。`project` 可继续编辑，`choices/编号` 保留其他复核稿。改选或改代码后，重新执行下方的烘焙、预览、验证和导出。拟合不复制原图像素或轮廓。不要把单张照片的拟合结果当作实测高度或粗糙度。

## 从需求开始

先决定实际面积、游戏视距、基底和最外层材料。挑出两处玩家在该视距能辨认的特征，以及修改时要保持的一项特征。缺少标尺时写明你的尺寸假设。按需查[制作方法](references/methods.md)或 `node src/cli.ts guide "你的描述" --deep`，只取符合需求的部分。

| 现在需要什么 | 操作 |
|---|---|
| 文字起稿 | 用下面的命令建可编辑草稿。读 first.md 和生成代码，优先改结构、尺度和材料身份 |
| 手写或已有好稿 | `node src/cli.ts init work/custom` 建空工程，填写 brief.json 和 generate.ts。已有工程先看源码，用 `ops --install PROJECT` 补齐缺少的[公共算子](references/common.md)。不要覆盖好稿 |
| 用户提供本地图片 | 先看图判断类别，用 `node src/cli.ts guide --list` 查 ID。木材示例为 `node src/cli.ts init work/photo --reference "photo.jpg" --family wood --draft --brief`。类别未确定时先用 `node src/cli.ts analyze "photo.jpg"`。检查选区与光照污染，默认为[特征指导](references/reference-guided.md)。只有明确允许重组所提供的像素时才考虑[局部采样](references/quilting.md) |
| 已知表面难点 | 砌体、渗水和返盐查[结构与传播](references/craft.md)。木节异常查[局部绕流](references/branch.md)。皮革、釉面砖、树皮和干泥查[单层接入](references/mechanisms.md) |

```sh
node src/cli.ts init work/wall --prompt "背阴的陶土砖墙，少量缺角，局部受潮" --size-m "1.44,1.08" --size 512 --draft --brief
node src/cli.ts bake work/wall --debug
node src/cli.ts preview work/wall --suite game
node src/cli.ts reflect work/wall
```

分层草稿需要已知材质类别。若无法从文字确定，请补充 `--family ID` 或去掉 `--draft` 自写结构。要从完整可编辑范例开始，改用 `node src/cli.ts init work/wall --example kiln` 替换第一行。若图形或结构不合适，可自行重写。不要把未改写的示例当成新需求已经实现。

## 从首稿到交付

1. 以真实米制坐标和种子生成可重复的大形与材料分区，再写边缘、受力、沉积和细节。颜色在线性空间混合。高度用米。法线与 AO 默认从最终高度导出。金属度跟随实际外露材料。参见[手写接口](references/authoring.md)。
2. 打开当前构建中 review/hero.png、relight.png、grazing.png、tile.png 和 close.png。先在正常视距看整面，再用调试场核对原因。需要查错时运行 `node src/cli.ts diagnose PROJECT --out NEW_DIR`。技术通过不能代替看图。
3. 若有明确改善方向，保留首稿，使用 `node src/cli.ts fork OLD --out NEW`。改一项成因，同种子、尺寸和相机重烘并预览。用 `node src/cli.ts repair OLD --against NEW --out CHECK` 检查保护范围。主视变差时保留旧版。分层候选见[工作台](references/workbench.md)，手写项目优先在原源码上试改。
4. 对选中工程执行 `node src/cli.ts verify PROJECT` 和 `node src/cli.ts bundle PROJECT --out NEW_ASSET --check-rebuild`。已做成对返修时可附 `--repair CHECK --baseline OLD_BUILD`。交付 master 六图、source 可重建源码、game 接入文件与预览，说明实际检查过的条件和仍可见的缺陷。
