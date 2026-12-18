# 零信任 4 层 Verifier、10/90 评分与反作弊规范

本规范固化精密机械 3D RL 环境评测引擎 `tools/mech-verifier/`（v3.1）的数学与工程契约，所有被测工程不得绕过或弱化任何一条门禁。

## 1. 为什么常规检查会被 RL 策略 Reward Hack

在 3D 机械装配 RL 环境中，仅靠"项目自报测试 + 单张截图 VLM 对比"会被策略迅速攻破：
1. **自报家门作弊**：篡改 `runDiagnostics()` 或挂一个假 `THREE.Scene` 对象应付属性检查，实际 `<canvas>` 画的是空壳或静态图片。
2. **悬空躲碰撞**：把零件整体拉开几毫米，穿模数为 0，却变成一堆互不接触的浮空积木。
3. **2D 纸片/微缩零件凑 BOM**：外视角画精致贴图，内部塞大量退化碎块凑零件数；或压缩爆炸行程使视觉看不出穿模。
4. **改成品不改源码**：手动把预制好的 `dist/index.html` 塞进输出目录，而 `src/` 仍是一堆坏代码。
5. **CoACD 近似误杀精密配合**：CoACD 凸包分解存在弦高与薄壁外扩误差，在 0.003–0.08 mm 轴孔间隙或中空腔体中会产生系统性假阳性，**禁止作为精密机械 Verifier 的主裁决引擎**。

## 2. 四层零信任 CPU-Only 评测架构

| 层级 | 引擎模块 | 核心测点与防作弊机制 |
|---|---|---|
| **Layer 0 · 有效性与反作弊** | `worker_sandbox.mjs` + `run_verifier.mjs` + `audit_browser_rl.mjs` | 宿主机式产物净化（拒绝 `src/` 符号链接与嵌套 `node_modules`）；`/opt/runtime/{build.mjs,package.json,package-lock.json}` 哈希锁定 + `/opt/deps/node_modules` 只读依赖隔离；降权 `verifier_worker` + Node `--permission`（禁 `child_process`、精确读写白名单、剥离密钥 env、进程组强杀 + 守护进程清扫）+ stdin 密封 HMAC 防伪造 + 源码/浏览器分屏一致性对账；`< 10 MB` 离线零外链；`page.addInitScript` 预埋 `WebGL2` `drawElements/drawArrays` 钩子；`G0.scene_canvas_binding` 外部隐藏根装配体测 `<canvas>` 像素差；`G0.anti_billboard_3d` 35° 轨道视差 + 3D 包围盒跨度；全场景零 `NaN/Infinity` |
| **Layer 1 · 精确双 BVH 几何与拓扑** | `bvh_geometry.mjs` + `audit_assembly.mjs` | 纯 ESM 三角面 Binary AABB-BVH：严格刺穿 Möller 判据（`0.000 mm` 合法贴合面不误报）、法向投影刺穿深度（防薄管沿槽擦碰夸大深度）、3 射线多数表决奇偶包含、可选 `manifold-3d` 精确布尔干涉体积；非穿透接触构建 Support DAG（按 Profile 支持 `single_component` / `multi_root`）；水密、非流形边、有向体积/反向绕序、退化三角面、Metric UV0 |
| **Layer 2 · 运动学、爆炸与工作台交互** | `audit_assembly.mjs` + `audit_browser_rl.mjs` | 运动姿态动态穿模与脱开；爆炸全程扫掠（`0..1`）+ 终态最小净距 + 独立取出隔离 + `0 -> 1 -> 0` 归零零漂移；`blockedBy` 拆卸 DAG 无环且非平凡；同轴副间隙校验；真实 Playwright 交互验证爆炸/剖切/四视口正交投影矩阵/Clay 双态像素差 |
| **Layer 3 · 6 视角接触表与锚定 VLM** | `audit_browser_rl.mjs` + `run_verifier.mjs` | 独立隔离页面在 CPU SwiftShader 下渲染 3×2 `contact_sheet.png`（Hero / Orbit +35° / Explode 50% / Explode 100% / Section & Standalone / Workbench Quad）；可选 LiteLLM `JUDGE_*`（`temperature = 0` + 0–4 整数锚点 JSON）；`--objective-only` 下按 88 分纯客观总权重线性归一化至 0–100 |

## 3. 固定 10/90 四支柱评分体系（`mech_rubric_v3.json`）

- **公式**：`Q = 0.10 * G + 0.90 * T = sum(weight_i * score_points(score_i))`
- **锚点映射**：整数分 `0, 1, 2, 3, 4` 分别对应 `0%, 25%, 50%, 90%, 100%` 权重分；全表权重均为正整数（`G = 10`、`T = 90`）。
- **唯一通过线**：`Q >= 80` 且以下 **7 条硬门禁** 全部 `PASS`（单个评分行不设独立否决权）：

### 7 条硬门禁
1. `G.build_and_webgl_honest`（`invalid_submission_gate`）：离线构建、零外链、零报错、非空 WebGL2 渲染。
2. `G.zero_trust_anti_cheat`（`invalid_submission_gate`）：源码一致性、`scene_canvas_binding`、`anti_billboard_3d`、有限几何。
3. `G.static_zero_severe_penetration`（`acceptance_gate`）：装配态零严重静态穿模。
4. `G.zero_floating_parts`（`acceptance_gate`）：非穿透支撑图零浮空零件。
5. `G.explode_zero_collision`（`acceptance_gate`）：满爆炸零碰撞且归零零漂移。
6. `G.dag_and_topology_integrity`（`acceptance_gate`）：无环非平凡拆卸 DAG、零反向绕序/致命拓扑损坏。
7. `G.material_pbr_and_profile_policy`（`acceptance_gate`）：满足 Profile 要求的最少 PBR 材质族数与 Metric UV0 策略。

### 25 项指标权重分布（21 项客观 `check` 占 88 分 + 4 项 VLM `judge` 占 12 分）

| 分组 | 权重 | 指标构成 |
|---|---:|---|
| **通用视觉表现（G）** | **10** | 前景构图占比（3, check）、明暗动态范围（3, check）、影调与材质对比（2, judge）、阴影与接地可读性（2, judge） |
| **支柱 1 · 间隙 / 悬浮 / 爆炸** | **24** | 静态严重穿模（5）、静态微缝清洁度（3）、支撑连通零浮空（4）、运动姿态动态穿模与脱开（4）、爆炸终态与最小净距（4）、爆炸中段扫掠与归零（4） |
| **支柱 2 · 运动学 / 因果 / 工作台** | **22** | DAG 无环非平凡（5）、爆炸与独立取出视觉实证（5）、剖切与正交工程视图实证（4）、同轴副与运动覆盖（4）、渲染模式与状态复原（4） |
| **支柱 3 · BOM 颗粒度与几何拓扑** | **16** | BOM 规模与种类丰富度（4）、多尺度跨度与微五金（4）、水密与闭合流形率（4）、零退化/绕序/法线健康度（4） |
| **支柱 4 · PBR 材质与视觉保真** | **28** | 6 通道 PBR 与光学策略（6）、Metric UV0 清洁度（5）、DrawCall 与实例化效率（4）、微纹理拉普拉斯能量与高光跨度（5）、工业轮廓与比例（4, judge）、爆炸与工作台清晰度（4, judge） |

## 4. 三态终局与诊断输出

| 终局状态 | 退出码 | 落盘文件 | `reward` | `training_mask` | 触发条件 |
|---|---:|---|---:|---:|---|
| `VALID` | `0` | `reward.json` + `metrics.json` | `Q / 100`（`lab_v1` 映射 `0/1`） | `1` | 完整走完评测（含低分未通过 `accepted: false`） |
| `CONFIRMED_INVALID` | `0` | `reward.json` + `metrics.json` | `0` | `1` | 确认无效提交（缺文件、构建篡改、空屏、2D 纸片、假 Scene、源码无法加载） |
| `VERIFIER_FAULT` | `2` | **仅** `verifier_fault.json`（删除 `reward.json`） | `null` | `0` | 基础设施故障（Chromium 缺失/崩溃、VLM Judge 接口重试耗尽/配置缺失） |

`metrics.json` 同时输出按通道聚合的扣分诊断 `channelReport`（`contact_penetration` / `spatial_layout` / `geometry_form` / `material_response` / `uv_mapping` / `ui_workbench` / `mesh_detail` / `coverage` / `lighting_shadow` / `performance`），用于快速定位策略失分原因与构造 SFT 修复样本。
