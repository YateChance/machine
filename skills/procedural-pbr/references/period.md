# 先找出哪一级在重复

打开不同覆盖面积的 review/tile.png。找出最先吸引眼睛的木结、裂隙、剥落或亮斑，量它与下一处的实物间距。先判断这是不是设计要求。规则砖模数、铆钉间距可以保留，随机锈迹跟着每颗铆钉原样复制通常需要修改。

## 用完整示例做第一次试验

```sh
node src/cli.ts init work/wide --example oak --span 2 --filter-detail 0
node src/cli.ts bake work/wide --size 2048 --debug
node src/cli.ts preview work/wide --suite game
node src/cli.ts diagnose work/wide --out work/wide-check
```

这会把橡木从 1.2 m 扩到 2.4 m。用 1.2 m、1024² 的原版铺两次作对照。调高 --span 时保持每米像素数和投影范围。若可见宽度为 6 m，这两版沿宽度分别铺 5 和 2.5 次。修改游戏 UV repeat 同样重要。每边扩两倍需要四倍像素，当前单边最大 4096。预算不足时先降低最显眼的独特污斑对比、重新分散聚集点或缩小扩展倍数。

砂岩、橡木、涂漆钢板三个示例可在 init 时使用整数 --span 1..8 及 --filter-detail 0..1，默认 1 和 0。前者同步扩大实物幅面，后者调整微细节衰减和粗糙度补偿。只比较过滤时保留相同 span 和 sizeM，改 brief.json 的 params.filterDetail，按[尺度指南](scales.md)和[返修步骤](diagnostics.md)复测。不要将仅修改 span 参数的旧成品当作已经扩展。

## 自己改写一个周期结构

文本与参考图项目在 brief.json 里明确写入放大后的 sizeM 和 params.span。若缺少模块，用 `node src/cli.ts ops --install PROJECT` 补齐。在 generate(ctx) 里使用下例。x、y 是像素索引，噪声每单位 12 × 16 个格点。根据材料改写数量。

```ts
import {noise, type Context} from './kit.ts'
import {extent,expandSampler,cyclicCuts} from './period.ts'

function layout(ctx:Context){
  const {p}=extent(ctx)
  const field=expandSampler(p,noise)
  const boards=cyclicCuts(6*p,ctx.seed,'board',.08,.27)
  return (x:number,y:number)=>{
    const u=(x+.5)/ctx.width,v=(y+.5)/ctx.height
    const {id,local,span}=boards.at(u)
    const edgeM=Math.min(local,1-local)*span*ctx.sizeM[0]
    return {id,edgeM,mottle:field(u,v,12,16,ctx.seed)}
  }
}
```

- 循环外建立一次 layout。坐标仍在整张图的 0..1 范围，只缩放格点数。将 UV 乘 p 再取余会复制原单元。物理板宽已由总宽度推导时，不要再把列数乘 p。
- 厚度、边缘磨损宽度和孔径继续用米。每轴行数随 p 增加，按面积分布的裂隙种子数随 p² 增加，真实设计保持固定的物件单独处理。过界的距离、采样、导数都需周期闭合。
- 将 id 同时用于调色、高度、表面响应和调试遮罩。独立控种，避免过滤细噪声时重新放置木结。按需读[橡木板段](../examples/oak/generate.ts)、[砂岩层理](../examples/sandstone/generate.ts)或[钢板铆钉](../examples/steel/generate.ts)。检查扩展前后的特征方向、实物尺寸、3×3 和远景。
