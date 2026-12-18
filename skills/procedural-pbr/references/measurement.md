# 从自己的构建提取返修信息

1. 用 `node src/cli.ts guide "有接触磨亮的橡木宽板" --deep` 查思路。基底识别错误时用 `--family wood` 纠正。先核对玩家视距、切面方向和实物尺寸。
2. 在工程根目录写入完整的 brief.json 和 generate.ts。用 `node src/cli.ts bake work/wood --debug` 烘焙，再用 `node src/cli.ts preview work/wood --suite game` 换光观察。
3. 用 `node src/cli.ts reflect work/wood --family wood` 查看当前快照的米制像素间距、线性亮度、粗糙度、金属度、结构与光照线索。加 `--json` 供脚本读取，结果保存在构建下的 review/reflection.json。无可靠证据时先看调试场。不要把统计值当作目标分数。
4. 提出一项可验证的修改。例如保持木节位置和板缝，只降低导管起伏。保留这次 builds/ID，修改可编辑入口后再烘焙并预览。用 `node src/cli.ts repair OLD_BUILD --against work/wood --out work/check` 比较。记得换掉 OLD_BUILD。

## 读数边界

- 明暗起伏和粗糙度的关系由面层材料、处理工艺、磨损与污染决定。亮色划痕可能只是磨白的漆。先建立材料身份遮罩，再决定如何反射。
- 颜色使用线性数组，导出后只有底色按 sRGB 编码。对比高度时用各自的 offsetM 与 spanM 复原米值。单独归一化的高度灰度会放大细小变化。
- 只有整体统计异常不能指出问题位置。到 [diagnose](diagnostics.md) 看边界、局部对比度与近重复，结合 [制作方法](methods.md) 对照材质需求。
- 若用户给了局部照片，另用 [match](reference-match.md) 核对选区与底色。没有物理标尺时，只讨论相对尺度和取景，不从照片推导精确粗糙度。
