# 独立零信任 Verifier 与 Controlled Negatives 校准规范

面向 3D 机械/车辆/航空器 RL 任务（如 HyDesign CPU-Only 渠道）与高精度交付验收，Verifier 是整个系统的防线核心。

## 1. 四层 CPU-Only 防作弊评测架构
1. **Layer 0 — 有效性与反作弊门禁（Confirmed Invalid Gate）**
   - `G0.build_and_load`：单文件离线构建存在、`< 10 MB`、CPU SwiftShader WebGL2 零报错、零外链请求。
   - `G0.non_blank_webgl`：`page.addInitScript` 提前挂钩 `WebGL2RenderingContext.prototype.drawElements / drawArrays`，确认真实渲染 DrawCall 与三角形数非零，画布像素非纯色/空白。
   - `G0.scene_canvas_binding`：**可见性扰动绑定证明**——在外部直接把 `scene` 中主装配体设为 `visible = false`、触发重绘并比对 `<canvas>` 像素差（`meanAbsDiff >= 2.0`），彻底封死“伪造一个完美假 `THREE.Scene` 对象应付检查”的作弊。
   - `G0.anti_billboard_3d`：多视角相机视差像素差 + 真实三维体积包围盒跨度 + 足够数量三维体网格，封死“平面贴图冒充 3D”。
   - `G0.finite_geometry`：全场景零 `NaN/Infinity` 顶点与世界矩阵。
2. **Layer 1 — 结构、比例、接地、Metric UV0 与静态间隙（约 25%）**
   - 全程从 `THREE.Scene` 顶点与 `matrixWorld` 独立计算，不信前端自报任何数值。
3. **Layer 2 — 独立运动学、分类爆炸与多视口交互（约 50%）**
   - Twist-Swing 四元数分解验证所有 1-DOF 转轴纯度；
   - 解析运动学方程独立验算（滑块曲柄二次谐波残差、销孔闭合、速比、卡钳/静子静止、正阿克曼与满舵间隙、双叉臂球头闭合、舵面偏转）；
   - 整机多级爆炸单调性 + 分类独立爆炸隔离性 + 归零复原零漂移；
   - 真实 Playwright 点击 UI、剖切免剖核心轴系、真 `OrthographicCamera` 投影矩阵校验。
4. **Layer 3 — 6 视角接触表与低方差锚定 VLM 评审（约 25%）**
   - CPU SwiftShader 按固定机位生成 3×2 接触表，固定模型版本 + `temperature = 0` + 0–4 整数锚点 JSON；
   - **三态终局铁律**：VLM 接口异常或超时在重试耗尽后退出非 0、写独立 `verifier_fault.json`（`training_mask = 0, reward = null`），**严禁先写 `echo 0 > reward.json` 兜底**。

## 2. Controlled Negatives 负例校准清单
每个 Verifier 交付前必须通过实机负例校准脚本（对 Oracle 真实源码注入单项缺陷后重新打包并跑同一 CPU Verifier）：
- `BEFORE` 初始骨架 → `confirmed_invalid (0.0)`
- `Oracle` 完整参考解 → `valid, accepted: true (≥ 0.95)`
- 空屏/崩溃、2D 贴图伪装、假 Scene 句柄欺骗 → 全部被 Layer 0 捕获为 `0.0`
- 每项核心机械缺陷（如卡钳随转、正弦波假活塞、1:1 错凸轮比、错阿克曼、浮空穿模、爆炸不复原）→ 各自精准击中对应客观测点使其 `pass: false` 并扣分
- Judge 故障注入测试 → 退出码非 0、生成 `verifier_fault.json`、确认未生成 `reward.json`。

## 3. v4.0 跨域增补：独立几何与快速模式

保留上述四层与三态终局；原示例中的车型测点和体积预算只在对应工单生效。评测端冻结 Profile、量纲、输入种子、锚点授权、判定阈值及评分表，不从被测项目读取 pass、豁免名单或临时放宽的配置。独立复算世界三角形、逐实例变换、有限性、边界/闭合性、面积、体积、厚度、真实材料与 UV；将几何实例集合与 BOM、主画布遮蔽差、侧向视差、正交投影交叉核对。重复实例绘制另计 `drawElementsInstanced/drawArraysInstanced`。

- **接触、全零件碰撞与悬浮硬门禁**：RL 环境与浏览器 Verifier（如 `audit_browser_rl.mjs`、`tests/verifier.mjs`）**必须**从活 `THREE.Scene` 独立提取全部物理零件三角面，跑全零件两两精确双 BVH（严格刺穿 + 闭合体奇偶包含 + 可选水密布尔干涉体积），输出硬门禁 `static_zero_penetration`、`zero_floating_parts`、`explode_zero_collision`；**严禁用单一局部间隙（如仅测前轮拱转向间隙）替代全零件 `gates.penetration`**。禁止用 CoACD 等近似凸包作为 Verifier 裁决主引擎（凸包弦高会在 0.003–0.08 mm 精密配合上引发假阳性）。用无穿透接触构图，从已核实的地面、墙面、吊点或夹具按 single_component / multi_root 遍历；墙签与 `externalSubassemblies` 必须有承力证据。由实际球心/轴线和分段锁止检测机械关系，不能只信 UI 数字。
- **快速模式**：CPU-only 先跑完整装配态，再用 `sweepStepsRL` 覆盖整机及每一取出域，附带初开、折点两侧、耦合极值、固定种子随机内点与全终态间隙。缓存平移不变树，X 轴宽相、扁平缓冲；阈值附近、可疑跳变和命中对用 `sweepStepsDev` 局部细分。记录实际样本、候选、峰值内存与未测范围，不能把快速覆盖伪报为开发全扫。分段折线只要求插入段沿轴单调，不要求全程欧氏半径单调。
- **非纯色背景**：纯色且边界方差低才能 `border_median`；复杂背景用 `id_mask_or_none`。评测器用同相机/裁剪/深度的独立实例 ID pass 或可见性差分，排除 UI、地面与背景后再算覆盖率、Lab 色差和高光。无可靠掩码标 N/A 并转几何或人工复核；不可直接判满分或零分。掩码不可用不豁免空屏和绑定检查。
- **控制变量**：Oracle 同一源码、镜头、依赖与种子，一次改一项后重建。按 `requiredFaultInjections` 逐个验证目标测点由真变假，恢复后复绿。深孔内平移 8 mm 未必脱离；先证位移超过插入深度与接触容差，再测真实孔壁最小距和是否仍由邻件支撑。另测薄片互穿、闭体套入、真孔合法销、伪墙锚、错位平面图、断开管路、闭合链断节和静件随转。
- **评分口径**：若工单采用四支柱 rubric，则总分 100 = 通用视觉 10 + 间隙/悬浮/爆炸 24 + 运动/因果 22 + BOM/拓扑 16 + 材质/参考 28；0–4 锚点映射 0/25/50/90/100%，达到 80 且全部硬门禁通过才接受。与上文分层权重二选一，不能重复加权。确认无效、有效但质量不足、评测基础设施故障必须有不同终局；仅前两者产出唯一有效奖励，故障不写奖励。

## 4. 通用多域 Verifier 与 Harbor RL Env 工具链（`tools/mech-verifier/`）

面向跨 Profile 的批量验收与单容器 RL 任务交付，统一工具链提供四件套：
1. **独立几何与拓扑审计**（`audit_assembly.mjs` + `bvh_geometry.mjs`）：支持任意 `exportAuditScene()` / `createModel()` 项目与 10 套 Profile，直接从世界三角形独立计算精确双 BVH 穿模深度（法向投影深度，避免薄管沿槽擦碰把切向交线误夸大为深穿模）、非穿模接触支撑图、闭壳水密/反向绕序/非流形/退化三角形、Metric UV0、BOM 跨尺度span与整机/独立域爆炸扫掠。
2. **黑盒浏览器 Layer 0–3 审计**（`audit_browser_rl.mjs`）：支持 `--backend swiftshader|auto`，挂钩 `WebGL2` 逐帧实测 DrawCall（免受 `EffectComposer` 归零干扰）、执行 `G0.scene_canvas_binding` 隐藏根像素差分、`G0.anti_billboard_3d` 轨道视差与 3D 体积校验、可见性差分前景掩码（解决渐变/暗棚 `coverage: null` 问题）、5/6 通道 PBR 与 Clay/剖切/四视图实测，并生成 3×2 `contact_sheet.png`。
3. **确定性 10/90 评分与三态终局编排**（`run_verifier.mjs` + `score_assembly.mjs` + `mech_rubric_v3.json`）：按 Profile 参数全自动打分输出 `reward.json` + `metrics.json`；可选 `--verify-source-parity` 独立重打包比对源码与 `dist/index.html` 哈希；启用 `--require-judge` 时遇接口故障严格 `exit 2` 写 `verifier_fault.json` 且不写 `reward.json`。
4. **Harbor RL Env 生成与负例校准**（`rl_env/build_rl_task.mjs`、`rl_env/check_task_hygiene.mjs`、`rl_env/run_controlled_negatives.mjs`、`rl_env/package_harbor.sh`）：一键从任意已建 CAD 项目 + Profile 生成含退化 `BEFORE` 起点、`solution/solve.sh` Oracle、冻结 `tests/verifier/`、`Dockerfile`、`task.toml`、`instruction.md` 与 `MANIFEST.sha256` 的单容器 Harbor 任务，并自动执行 7 项 CPU SwiftShader 负例校准（`before_starter`、`oracle`、`blank_html`、`flat_billboard`、`fake_scene_cheat`、`single_defect_floating`、`judge_fault_injection`）。
