# 按观察结果拆解材质

## 先看最能辨别问题的图

下列为合成排错示意，使用相同光照，左侧为故障，右侧只修一项。点击查看源码与保留项。其他材质先看 first.md 指向的材质族卡，再用自己的对照确认。

| 现象 | 先看 | 试验与边界 |
|---|---|---|
| [整面砖墙发黑](failures/brick.md) | wet 遮罩与底色 | 湿区位置正确时，试小一点的 wetResponse。不要用 wetGain 连带移动苔藓 |
| [漆面金属度发白](failures/metal.md) | metallic 与是否真的露钢 | 完整非金属漆只改反射，不试露底。锈和干净金属要分区 |
| [木纹穿过木节](failures/wood.md) | 节芯位置与周边纹理 | 固定板件和节芯，共用位移场。需要直纹的板材保留直纹 |
| [经纬像棋盘格](failures/fabric.md) | 沿一根纱看两个交点 | 平纹按经纬奇偶交替上下，斜纹按自己的组织周期。先分辨结构再加细纤维 |

## 有把握时走短路径

`init ... --draft --brief` 直接写出可烘焙分层工程。first.md 与 start.json 是起稿时的快照。用 `recommend PROJECT --brief --json` 读当前计划和源码入口。先确认 focus 指向正确层，控制名在 plan.json，数值区间是试验假设。若参考缺标尺，写明假设。自定义响应要读其实际写入，不能仅凭计划认定影响范围。若改写了层模块，建议把对应层的 selected 改为 custom，并同步 generate.ts 的 operator 绑定。要保留旧实现也可以通过 study --source 将原方案作为 base 留存。

只改粗糙度时，若计划提供 roughnessShift，试 ±0.12，允许范围为 −1 到 1。它把原遮罩乘上偏移量加到最终粗糙度，限制在 0 到 1。确认覆盖的是目标区域。需要换遮罩时用自己的局部控制。旧工程未接此参数时直接在材质响应中实现。缺少支持时不会自动改写旧工程。

单层替换比例 Mix 归零回到旧算法，Gain 归零会关闭该层。雨后表面需要区分长期湿润程度和当前水膜。局部返修可用 `repair OLD_BUILD --against PROJECT --mask wet --allow basecolor,roughness --out NEW_CHECK`，确认在遮罩之外没有改变。大样本统计偏离可触发 review。检查报告目标是否与本轮相符，按需加 --focus 选择已存在的问题 ID。即使局部修改完全符合要求，也要保留实测警告。所有命令从工具包根目录以 `node src/cli.ts` 开头。

## 有需要再深入

- 查真实资料用 `guide "需求" --deep`，按需读[测量说明](measurement.md)和[参考匹配](reference-match.md)。实测分布用于比较，独立于验收阈值。分辨率决定可见最小尺度。
- 自写入口从[最小框架](first-pass.md)、[结构组合](composition.md)、[算子目录](mechanisms/index.md)选择需要的部分。细节跨分辨率变化时查[尺度](scales.md)和[周期](period.md)。
- 按需试[局部机制](mechanisms.md)或[六种公共函数](common.md)。[已有画质对照](quality.md)只适用于指定的完整试片。[迁移反例](transfer.md)、[皮革](leather.md)、[方砖](ceramic.md)说明什么时候需要自行实现。
- 需要比较单项选择时查[试用与拒用](guidance.md)。大面积或多机位验收查[稳定性](stability.md)与[多种子回归](regression.md)。
