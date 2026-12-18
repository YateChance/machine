# 布局约束与单砖崩损

## 先把需求变成可核对的网格

```sh
node src/cli.ts init work/bath --prompt "浅蓝旧釉面方砖，横竖各六块，少量缺釉露出陶胎" --size-m 1.2,1.2 --size 512 --seed 23
node src/cli.ts plan work/bath --check --json
```

读 currentLayout，确认宽高、横向列数、纵向行数、中心节距和行偏移。start.json 和 plan.layout 保留起稿时的数值和来源。选回之后再改主层 params，以当前参数为准。常见数量表达包括“8 列 3 行”“横竖各六”“6×6”和“6 by 6”。遇到模糊的尺寸，明确说明是“幅面”还是“节距”。节距包含缝，单砖净宽不等于节距。无单位的小数字组合可能被读成行列数。

- 新建 init 或 plan 工程时，`--cols 8 --rows 3` 直接指定网格，`--size-m 1.6,0.6` 给出实际幅面。可用 `--pitch-m 0.2,0.2` 明确含缝平均节距。参数优先于文本，覆盖不同值时检查提示。数量乘节距与幅面冲突时，确认哪一项可靠，修正后重试。
- `--direction vertical` 或 `horizontal` 用于木板等读取方向的生成器。对缝用 `--stagger 0`，半错缝用 `--stagger 0.5`。半错缝在整张图垂直重复时需要偶数行。任意自写程序仍需实际读取这些参数。
- 布局正确后再看损伤。长边整体磨亮可以考虑 edgeWear。若题目要求“少数磕碰”，连续白条、接缝两侧镜像脱釉或规则十字都是改用局部冲击的理由。

## 独立可改写的试验工程

```sh
node src/cli.ts ceramic work/bath --out work/chipped --density 0.36 --strength 1 --glaze "#93bec9"
node src/cli.ts ceramic work/bath --out work/intact --mode off --glaze "#93bec9"
node src/cli.ts bake work/chipped --debug
node src/cli.ts preview work/chipped --suite game
node src/cli.ts bake work/intact --debug
node src/cli.ts preview work/intact --suite game
node src/cli.ts verify work/chipped
node src/cli.ts bundle work/chipped --out exports/my-bath --check-rebuild
```

输入是带 plan.json 的 tile、brick 或 paving 工程。ceramic 只在新目录中创建一份独立的陶瓷实现，保留上游的幅面、网格、缝宽、抖动、种子与参考数据。分层选回版也能作为输入。手写层、涂层与原来的材质响应不会自动移植。要保留作者的特殊生成逻辑，可单独取用 ceramic.ts 提供的场。避免用釉面响应描述裸露石块或混凝土。

新工程改 brief.json 的 params 和 generate.ts。ceramic.originLayout 只是初次接入时的记录。支持 `--mode chips`（默认）、`off`、`edgeWear`、`edgeDamage`。后两种从旧算子提取边缘场，输入同一套表面着色，用于看差别。该独立生成器没有分层工作台绑定，返修用显式通道与原始遮罩限定范围。

| 参数 | 控制与单位 |
|---|---|
| --density | 0 到 1，目标受击砖比例。非零时至少选中一块。受击砖数不等于陶胎覆盖率。 |
| --strength | 0 到 1，缺釉、切深与局部裂纹的强度。改强度时不重抽位置。 |
| --chip-mm | 主要断口的名义半长，单位毫米。写入 params.chipSizeM 时换算成米。不能超过最小节距的 30%。 |
| --position-seed、--shape-seed | 分别控制撞击点与碎裂形状。省略时跟随 bake 种子。要只改断面形状，保留原位置种子。 |
| --glaze | sRGB 六位十六进制色。没有手选色时，可信参考图可给出候选色。没有可靠颜色时使用起步色，在 generate.ts 中继续修订。 |

## 查看中间场与换光结果

- ceramic.ts 导出 ceramicChipping，返回精确的 tileId、米制边缘距离 edgeDistanceM、撞击 impactMask、破口 chipMask、切深 fractureDepthM、露胎 exposedClay、细裂 split 和釉层覆盖 glazeCoverage。每块砖最多一个主撞击，内部可含多个碎片。
- ceramic-finish.ts 将覆盖率、米制切深映射到线性底色、粗糙度与高度。缺损浅层是浅色底釉，深部露出粗糙陶胎，金属度保持零。法线和 AO 由烘焙器随高度派生。改变高度可能影响邻近像素。
- 用 review/fields 里的 tile、grout、tileId 对齐布局，再比较 chips、clay、split、depth。tileId 是 8 位可视化，数量较多时不可拿灰度值当唯一编号。画面中细裂的可见度受分辨率限制，另烘 1024² 查看。
- guided 不带参考图像素。sampled 使用随包保存的样本高频细节，只在剩余釉面上轻微调制颜色与粗糙度。原图中的高光位置不能作为几何或灯光证据。
- 比较 3×3 平铺、掠射与反向光，确认破口随光显出起伏，完整砖仍保持连续釉面。若候选只带来更多噪声，保留更好的自写方案。
