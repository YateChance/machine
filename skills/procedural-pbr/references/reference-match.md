# 把参考图差异转成一次可验证的改动

先把原图选区、游戏中的实物范围和版本号写进 design.md。相同分辨率不保证取景相同。按[读图指南](reference-guided.md)判断透视、照明和可信的结构。如果只有文字，先按用户描述设计，找不到合适的参考时用 reflect 和 preview 验证。

## 三种用法

```sh
node src/cli.ts match work/name --out work/check-01
node src/cli.ts match work/name/builds/OLD_ID --against work/name --out work/check-02 --json
node src/cli.ts match exports/a --against exports/b --reference surface.jpg --crop 0,0,1024,1024 --size-m 1.2,1.2 --family wood --out work/check-03
```

- 路径可用项目目录、历史构建或导出目录。OLD_ID 换成首次 bake 的 16 位编号。项目优先使用本地 reference/。两个独立资产包需用 --reference 指定原图或已保存的 analyze 报告目录。传入同一原图时会沿用匹配的选区和尺寸，自定义裁剪需重新标定。换图先判断是否可比。
- 不带 --out 只打印诊断。--json 返回 reference 和 variants，每项含 match.rows、values、priorities、warnings。--out 需要构建之外的新目录，写入 index.html、match.json、decisions.md 及对照图片。这里含参考选区和可能的局部像素，单独保存。游戏只接入 game/。
- 先执行 preview，报告就有对应版本的换光、近远或平铺图。如果只做了 bake，仍可看无光照底色。match 不代替 verify，两个构建间的局部修改另用 compare。

## 第一轮只选一个问题

1. 在三栏里看大形和色区，在 3×3 中数单元。对照主纹方向、板距和错缝序列。若一边长一倍，先查测到的是一皮砖还是两皮一组。
2. 看边缘和细节，再切回底色确认强度。细节图单独拉伸显示，不能直接相减。若细尺度占比相近，亮度标准差和边缘占比却都偏小，先检查调色范围和遮罩过渡宽度。避免整图锐化或抬高法线强度。
3. 若 sampled 的显眼样本复用被标记，对照 source、quilt 和最终近景。在工作图中找高反差邻域的重复地标。只看到工作图在重复时，检查最终遮罩是否已消除它。能看到重复木节时先重新选区，把地标交给布局程序。内部平移重复另查底色沿两轴等分 2–8 次的循环相关，无法排除错位复制。
4. 打开换光和掠射光。区分固定在底色的亮斑和随光移动的反射。用一句话记录现象和原因，指定只改一个值或机制，写明哪两项应不变。保持种子和幅面，重复 bake、preview、verify 和 match。若改善伴随结构破坏，回到上版。

## 应该保留哪些差异

亮度、调色板面积、结构方向、间距、尺度能量和边缘密度取自参考选区与 master/basecolor.png。光照污染、低反差、比例冲突和周期证据不足会限制部分判断。unknown 表示没有可靠结论，不能按零误差使用。统计相近也可能空间分布完全不同。诊断项分别展示，避免综合分数掩盖结构错误。游戏美术需要的低对比、较小的噪点或不同磨损程度，保留并写明理由。粗糙度、金属、高度均另作物理假设。

## 两次试作

用手中的用户图片创建 guided 工程。保存首稿的构建路径。保持选区与幅面，调整一项形态参数后重新烘焙，再用 `node src/cli.ts match OLD_BUILD --against PROJECT --out work/match` 对照。需要重组用户提供的局部像素时，单独阅读[采样说明](quilting.md)，明确区分两种模式的交付内容。
