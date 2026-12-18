# 从参考图到可复现的源码

开发 Agent 决定材质身份、形成机制与取舍。程序处理本地测量、可视化和候选方法。原图中的物体、成像光照和目标游戏的美术要求可能不同。先看完整图，再看局部。用户只给图时，选取最能说明结构的区域，并把对材料类别的判断写入 design.md。

## 选一种入口

在工具包根目录安装锁定依赖后执行。文件名和文字各自作为一个参数传递，PowerShell 中给逗号列表加引号。

```sh
node src/cli.ts analyze "sample.jpg" --out work/read --crop "64,32,768,640" --size-m "1.2,1" --prompt "旧木板"
node src/cli.ts init work/project --reference "sample.jpg" --family wood --deep
```

第一条只分析，第二条直接建工程并包含同一分析步骤。无文字和类别也可测量。两个命令都支持下列参数，输出目录需为新路径。

| 参数 | 使用条件 |
| --- | --- |
| --crop "x,y,w,h" | EXIF 自动转正后的左上为原点，向右、下，单位像素，矩形不越界。缺省整图 |
| --size-m "w,h" | 当前选区覆盖的真实宽高，单位米。无标尺就省略。若只知道整图尺寸，按选区比例换算 |
| --prompt "…" | 描述重点、材质、覆盖物与风格。文字类别可纠正 |
| --family ID | 确认基底后显式指定。用 guide --list 看 ID |
| --deep | 附加依据、算子调节和对照实验 |
| --json | 标准输出返回 analysis 和 plan。analyze 不给 --out 就不写目录 |

输入限本地静态 PNG、JPEG、WebP，文件不超过 64 MiB，整图不超过 32×1024² 像素。选区完全不透明，短边至少 16 px，长宽比至多 16∶1。未做透视校正。画面有多个材质时分别选区。有斜拍、强阴影、涂鸦、反射时，先比较两个受干扰程度不同的选区。

## 怎样用观察结果写代码

1. 打开 reference/index.html，对照原图记下 2–5 个结构锚点，例如板间距、木节绕行、露木分布。光照风险高时先缩小选区或保留结构线索。消失在新选区的色差要慎用。
2. 查看 reference/plan.md。先看主结构建议。用 `node src/cli.ts ops ID` 了解参数，在像素循环外准备整图场。只为需要的结构增加算子。弱周期不稳定时先数缝，不要对每个频域峰值都画一条线。
3. 在 generate.ts 中读取 `reference.ts`。按目的选择观测量。下面只适合已确认横向拼板的需求，需手动替换示例波纹和保护性 throw。
   
```ts
// 取自已确认有 Y 周期的横板项目。参考值缺失时按原图手数填入。
const rows = Math.round(reference.periods.find(p => p.axis === 'y' && p.candidate)?.repeats ?? 6)
const spacingM = ctx.sizeM[1] / rows
// 在像素循环中，v 是从上到下的归一化图像坐标。
const d = Math.abs(v * rows - Math.round(v * rows)) * spacingM
const face = smooth(.003, .009, d)
```

4. 先输出布局、覆盖率和主高度。几何起伏以米表达，基础色在线性 RGB 中混合。涂层和基底使用一致的权重，分别设计它们的粗糙度。单张照片里暗处也可能是深颜料。不得把亮度直接写成深度、粗糙度、AO 或金属度。
5. 同种子烘 512²，核对平铺、原图方向、主尺度和换光。先修布局再修微观细节。验证一个独立参数，保留需要稳定的区域。做 2K 后重新检查掠射和运动。具体命令见 [SKILL.md](../SKILL.md)。

## 数值口径与误读

- 工作目录 reference/ 含最多 1024 px 长边的选区副本、分析图、JSON 和报告。原图按线性光面积平均缩到长边最多 256 px，不放大小图。颜色用最多 5 个 OKLab 簇，记录各簇面积和线性 RGB 均值。图上的 sRGB 色块仅用于显示。
- regions 是重着色的聚类图。同簇四邻域连接后，面积至少为 4 像素且至少占 0.05% 的色块才进入统计。edges 是左侧或上侧邻点的 OKLab 色差，0.045 为边缘计数阈值。颜色块可以来自同一种材料。
- 细、中、粗分别为 4 px 块平均前损失的亮度方差、4 到 16 px 之间损失的方差和剩余方差。细节图是中灰居中的残差。慢变图采用大窗口低通，不能当作已分离的照明。
- 方向是图像水平轴起算，沿纹理切线顺时针，0° 和 180° 等价。一致性小于 0.12 时无稳定主轴。reference.angleRad 按已给幅面换算为物理角度。最清晰的轴也可能属于投影。
- 周期来自轴向自相关峰和第二次回波。structure 保留原始峰。若投影显示约半周期或三分之一周期，且支持度至少 0.5，periods 会附上 multipleGridPx 并给出较短候选。支持度不是概率。砖墙要分别看单皮间距和错缝重复。无标尺时 meters 为 null。brief 暂以长边 2 m 保持选区比例，这只是待改的工程假设。
- 检查近黑白截断、局部亮点、全幅渐变和暗角。candidate 允许把观测值作为调色起点。review 请人工复查。structure-only 暂停取色。后两种都不会将色表写进 reference.ts。浅色石屑、强色差图案可能触发误报，光照均匀也不代表已获得真实反照率。
- `guided` 工程的 brief.json 记录输入哈希和选区。重建只需源码、摘要和设计记录，无需原图或分析目录。注意检查自己添加的代码是否另有图片依赖。可保留均匀局部时另选[采样重组](quilting.md)。两条路径烘焙后都能[对照成品与参考](reference-match.md)。

## 可复跑案例

运行 `node src/cli.ts init work/demo --example weatherboards`，直接烘焙。查看[生成源码](../examples/weatherboards/generate.ts)和[可调板宽与漆色](../examples/weatherboards/brief.json)。先改变 bleach 看露木区域，再单独改变 relief 看纤维起伏。两次不要同时改动。

方法源自 reference-reading 的全图与局部交叉核对、光照分析及特征优先级，结合[机制卡](mechanisms/index.md)和[算子选择](operators/index.md)使用。
