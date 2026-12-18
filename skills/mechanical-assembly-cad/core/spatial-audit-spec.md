# 从实体推导空间证据

## 测量与误差预算

在最终渲染所用实体上更新世界矩阵；将索引/非索引顶点按 `unitToMm` 换成毫米。每件计算实际 AABB 最小边 `minThicknessMm`。斜置薄壁、组合件或空腔的 AABB 会高估料厚，应由截面实测提供 `part.spatialAudit.minThicknessMm`，必要时显式 `effectiveInsetMm`，并留取证据。

`effInset = Math.max(minInsetMm, Math.min(insetMm, minThicknessMm * adaptiveInsetThicknessRatio))`。配置按全局 → 子总成 → `partOverrides[id]` → 零件记录细化；成对接触取较小容差，终态取较大间隙。外法线用逆转置变换归一；错误法线、开口壳与零厚片必须先修网格，不能把 inward offset 当作精确实体布尔或制造公差证明。

1. 以 X 轴 Sweep-and-Prune 排序，按最大有效窗口提前停止，Y/Z 再剪枝。终态先用有限 `maxGapSearchMm`，找到近邻后收窄，但不得低于 `terminalGapMm`。超出搜索上限的最近距显示为未测得（`gapSearchCapped`），不是零，也不是已测最小值。
2. 每网格用扁平 `Float64Array` 存原始/内缩三角形与节点边界，`Int32Array` 存索引和子节点。双 BVH 对遍历：内缩三角形非共面相交查穿模，原面点面/边边最短距查贴合；包围盒完整包含时以去重射线奇偶复核闭合体，真孔不能用实心代理。对分离实体分网格建树，非流形、薄锐边与接近阈值者复核截面。
3. 平移复用树、只更新相对偏移；属性改写须设置 `needsUpdate`，改拓扑/换批次后 `clearGeometryCache()`。分域流式输出，禁逐三角形对象堆、无限姿态缓存和靠增大堆掩盖泄漏。报告候选数、三角形数、耗时、峰值 RSS 和真实覆盖分母。

## Support DAG 与真孔

装配态只把无穿透且原面距离不超过 `contactToleranceMm` 的对加入无向接触图。任何严格穿模对（超过 `touchEps` 的实体互穿）不得充当有效支撑边，避免“仅靠穿模挂在邻件上”的伪连通。`ground_y.y` 为场景单位，其 `tolMm` 为毫米；`wall_tag`、`ceiling_tag` 匹配 `part.tags`，`part_ids.ids` 指定真实夹持件。`externalSubassemblies` 只标外部已验支承的子总成 ID，不剔除其碰撞测试。标记并不证明锚固，独立核验必须在真实支承面复量。

**圆孔弦高（Sagitta）与拓扑铁律**：用 `ExtrudeGeometry` 切出半径 $R$、径向间隙 $c$ 的真圆孔时，内接正 $N$ 边形最小内切圆半径为 $R\cos(\pi/N)$；必须满足 $R(1-\cos(\pi/N)) < c/2$（即 `curveSegments >= max(32, ceil(π / acos(1 - c/(2R))))`），严禁用默认 `12` 段切孔导致多边形弦侵入轴套/轴承。装配态另调用 `auditTopology(parts, options)` 核验全机退化零面积三角形（比例 `<= 1%`、理想为 `0`）、闭合体反向绕序（`invertedWindingParts.length === 0`）与非流形边。

`single_component` 从一个有效根遍历并要求全图连通；`multi_root` 从所有合法根同时 BFS。首次到达记 `supports[id]={parentInstanceId,supportGapMm}` 构成无环森林，输出 `islands` 和 `disconnectedParts`。无根不得自动把第一件当根。几何邻接不能取代静力分析，独立取出或爆炸途中不强求接地。

同轴副声明 `{host,pin,boreRadius,pinRadius,insertionDepth,axisLocal}`；半径、插深用毫米，间隙为半径差，必须在 `coaxialGapRangeMm` 内。车削件 `userData.turning={axis:'z',outer:半径}`，以真实世界轴、孔壁多方位采样与销轴中心交叉核查。`mate.getAxisWorld(model)` 优先，否则 `axisLocal` 乘 `journal.frame` 世界四元数；旧 `axis` 明确作世界轴。非同原点对象提供装配零位 `restDeltaWorld`（场景单位）；用 `withdrawalSign` 固定有向抽出。每个作用域使用新进度 Map，逐帧 `trackWithdrawal`，未脱孔不可侧移或回退；末帧逐副检查进度达到插深。反向装回按逆时序另验。

## 路径、采样与定位

以 `p(t)=p0+Σ displacement_i·smooth(clamp((t-start_i)/(end_i-start_i)))` 做多段折线退避：解锁 → 轴向超过插深与余量 → 法向抬离 → 错时侧移让道 → 分层停靠。既查中段追尾又查终态贴死；引线跟随路径而非终点直线。整机和每个独立域分别扫，绝不以终态截图代替。

开发跑 `sweepStepsDev` 等分并额外插入各拐点前后、锁止前后、最小间隙附近和 `0–0.10` 初开密采样；组合输入极值、正反行程与片中真实输入，不能只测单参端点。快速 RL 使用 `sweepStepsRL` 加固定种子扰动和风险姿态；保留完整静态、末帧和负例，临界对回退密采样或连续碰撞检测。离散采样不构成连续无碰撞证明。

在工程根设置 `CAD_PROFILE` 与 `CAD_MODEL` 后运行：

```bash
node templates/spatial-audit.mjs --self-test
node templates/spatial-audit.mjs --profile generic-fallback --model src/model.js
INPUT='{"opening":0.1,"travel":1}' node templates/trace-sweep.mjs 'hinge|pin' all 0 12
node templates/trace-sweep.mjs '.*' drive 0 100 --rl
FILTER='pin|hub' DETAIL='hub/pin' node templates/inspect-spatial.mjs all 0 .1 .5 1
```

`trace-sweep.mjs <regex> <scope> [start] [end]` 的端点为百分比，聚焦件仍与范围内全部障碍相测；`inspect-spatial.mjs <all|id[,id]> [t...]` 为归一化进度，FILTER 缩小图（局部孤岛不代表全局悬空），DETAIL 输出网格对。单域取出，多域联合按整机位姿。诊断结束回到全图，断言零穿模、零未支撑簇、零终态违规、零漏拔和零豁免。
