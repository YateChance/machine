# 用局部样本重组表面细节

先标出需要保留的结构，再找同一种表面、受光均匀、足够清晰的局部。板缝、砖的错位、织物经纬和成片锈斑宜由模型写程序控制。重组适合重复的木纤维、陶土孔隙、石粒、颜料斑点等。若只有整张图的特征可以使用，选择 guided。

## 第一次试验

仅在用户明确要求重组其提供的图片时启用。以下为示范坐标，使用时先打开原图重选坐标。选区采用 EXIF 转正后的整幅像素坐标，顺序为左、上、宽、高。--sample-crop 必须落在 --crop 范围内。

```sh
node src/cli.ts init work/boards --reference "my-boards.jpg" --prompt "风化木板，油漆局部脱落" --size-m 1.2,1.2 --mode sampled --sample-crop "120,150,320,160" --patch 39 --overlap 12 --candidates 36 --feather 2 --sample-seed 23 --quilt-size 1024
node src/cli.ts sample work/boards --out work/check
```

先检查 brief.json 的 input 和 guidance.md。光照风险高于 low 或有效细节不足时降级到 guided。只有实际启用 sampled 才能运行第二条命令。输出目录需要是新路径。首轮预览在 reference/sample，修改参数后查看新目录或最终构建的 review/sample。不要混用不同版本的来源图。

缺省工作图长边尽量保持主选区与样本的相对尺度，每轴限 32–2048 px。相对比例变化超过 10% 时，查看计划中的倍率，再调整选区或 --quilt-size。采样参数与结构种子分开调。完整[采样代码](../examples/weatherboards/sampled.ts)可结合[成品对照与复现实验](reference-match.md)阅读。

- 先看 source.png、quilt.png 和 detail.png。检查局部反差是否保留纤维，是否混入固定高光、阴影、半截接缝或重复木节。
- 再看 origin.png 的来源坐标和 weight.png 的次来源权重。颜色跳变标记块来源变化，回到重组彩图判断缝是否可见。通过实现层面的周期约束后仍需检查 3×3 平铺。
- 当前示例按原图尺度使用 1024² 工作图。若整幅物理尺寸为 1.2 m，则图中 4 像素的纤维约宽 4.7 mm。源选区超过 1024 px 时会缩小。按选区实际物理宽度除以归档样本宽度核对尺度，保持幅面与工作图长宽比一致。改变工作图尺寸会改变单位面积中的细节数量。

## 保持主结构可编辑

在生成器中先用几何、位置和种子计算主高度、涂层覆盖率与颜色。下例假设已经得到 ctx、线性 RGB 交错数组 baseColorLinear 及 [0,1] 的完好漆面遮罩 paint。在像素循环外只计算一次局部细节。若采的是裸木，用露木遮罩替换 paint。

```ts
import { clamp } from './kit.ts'
import { sampleDetail } from './sampling.ts'

// 写在 generate 内，完成分层后、返回 Surface 前。
const detail = sampleDetail(ctx, 7)
const detailGain = clamp(ctx.params.detailGain ?? .32)
for (let i=0; i<detail.length; i++) {
  const factor = 1 + detailGain * detail[i] * paint[i]
  for (let k=3*i; k<3*i+3; k++) {
    baseColorLinear[k] = clamp(baseColorLinear[k] * factor)
  }
}
```

先用 detailGain = 0 烘一版，再只调整该值。保持种子、布局、材质身份、主高度、法线和 AO 不变。检查变化是否只出现在选定遮罩内，以及细纹在换光后是否仍像颜料。局部反差是有符号的颜色变化。若要看调试图，先用 `detail.map(x=>clamp(.5+.5*x))` 映射到显示区间。

需要整块线性色时用 `sampleColor(ctx)`。需要随像素移动的同源遮罩时，从 `sampleOf(ctx).source` 所在坐标生成单通道 Float32Array，然后调用 `sampleMask(ctx, sourceMask)`。所有输入须与归档选区分辨率、方向、裁切一致。例如，把选区中已确认的露底区域做成软遮罩，随颜色一起重组。法线和高度仍需独立结构依据。对法线分量做重采样时应在有符号空间进行并重新归一化。

## 调整次序

| 现象 | 优先试验 |
| --- | --- |
| 板缝或砖边被切断 | 改选均匀的板面或砖面。主体回到排布代码中实现 |
| 重复标志明显 | 增大有效选区，排除标志，减小块宽，再比较不同 sample-seed |
| 块间错向或接缝突变 | 把 overlap 提至块宽的 1/4 至 1/3，增加 candidates，随后仅试 1–3 px 羽化 |
| 表面变糊或出现双边 | 先把 feather 设为 0 看硬切缝，检查采样尺度，再减小羽化半径 |
| 原样本的阴影跟着重复 | 重选均匀光照区域或退回 guided。局部反差提取无法完整分离光照 |

修改 sample.json 的 options 后，重新运行 sample 并输出到新目录。patch 是最长块边上限，整幅以整数步距分配，实际块宽高可能不同。源宽高 16–1024，工作图每轴 32–2048，patch 为 8–512 且不超过任一图的短边，overlap 为 2 至块宽的 1/3，feather 为 0–8 且不超过 overlap 的 1/2。candidates 为 1–512，每图最多 65536 块。所有长度以像素整数表示。seed 与生成器的结构种子独立。

## 重放和核查来源

quilt.ts 按种子从不越界的源矩形选块。目标视为环面，最后一行和最后一列会匹配起始行列。按重叠区 RGB8 平方差抽样选块，另有轻度重复使用代价。候选数至少为 8 时再局部微调。以完整重叠区做逐边动态规划切缝，确定硬归属后才在缝旁在线性光空间混合两个来源。逐边求解不保证全局最优。

patches.json 记录参数和各块的目标起点 x、y，源起点 sx、sy，宽高 w、h 以及重叠误差 error。error 是完整重叠区 RGB 均方差除以 255²，首块为 0。mapping.bin.gz 解压后逐行每像素 9 字节。前两个小端 uint32 为源像素下标 a、b，最后一个字节 m 为次来源权重。标量重放为 `((255-m)*src[a]+m*src[b])/255`。可用 sampling.ts 的 decodeMapping 与 quilt.ts 的 transfer 重放。可视化图仅供观察。

交付时保留 sample.rgb、sample.json、sampling.ts、quilt.ts 和生成器依赖。sample.rgb 含真实选区像素，应先确认其可随包交付。来源哈希用于核对文件，无法代替像素。
