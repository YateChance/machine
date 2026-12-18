# 紧急机械逻辑修正工单：彻底消除指关节越轴转动，重构正交串联单轴（1-DOF Revolute）铰链与矢状面投影解析逆运动学

## 1. 缺陷审计结论（必须彻底根治！）

经工程审查，当前 `/root/autodl-tmp/dactyl-rubik-cad-codex` 存在严重的**违背精密机械运动副约束逻辑**的缺陷，集中在 `src/kinematics/solver.js` 与 `src/cad/fingers.js`：

1. **扁平并列节点 + 三维任意基底 `alignFrame` 导致单轴销钉铰链发生多轴掰扭**：
   - 在 `src/cad/fingers.js` 的 `buildFinger()` 中，`pivots[0]`（近节 MCP）、`pivots[1]`（中节 PIP）、`pivots[2]`（远节 DIP）居然全部平铺挂在 `root` 下，没有建立父子串联运动学层级！
   - 在 `src/kinematics/solver.js` 的 `solveDigit()` 中，搜索了平面外的 `sweep` 与 `swivel`，导致产出的 `[start, elbow, stop, tip]` 四点**根本不共面**！随后 `drive()` 对每个指节调用 `alignFrame(pivot, points[number], points[number+1], axis)`（三维 `Matrix4.makeBasis`），致使物理上由**双耳叉架 + 单根横向圆柱钢销 + 成对法兰滚珠轴承**构成的纯 1 维平面转动副（PIP 与 DIP 指间关节、MCP 屈曲销），在运动时出现了横向侧偏（Yaw）和轴向滚转（Roll）——在真实机械中相当于把指骨耳板硬生生横向掰断钢销！
2. **外展鞍座 `J4`（`saddle.socket`）单销双轴越权旋转**：
   - `saddle.object` 几何上只有一根沿 `Y` 向的轴承环，但在 `fingers.js:378-379` 却被同时写入了 `saddle.socket.rotation.y` 和 `saddle.socket.rotation.z` 两轴旋转，且 `pivots[0]` 并未挂载在 `saddle` 的前叉耳孔内！
3. **四连杆未跨关节真实耦合且使用了三维 `alignFrame`**：
   - `fourBar` 的 `rocker_B` 位于本节末端 `[length, 0]`，理应与下一节指骨绕关节销轴的相对屈曲角 `theta_{number+1}` 刚性联动，且所有摇杆与连杆只能在指节唯一的 `XY` 矢状面内绕 `Z` 轴做纯一维转动（`rotation.set(0, 0, angle)`）。

---

## 2. 必须严格执行的机械重构方案（保持 396+ 件 BOM、6 套 `procedural-pbr` 材质、爆炸/拆装/剖切/四视图 100% 完好）

### 2.1 建立真实的正交串联单轴（1-DOF Revolute）场景图层级（`src/cad/fingers.js`）

对于全部五根手指（食/中/无名/小指 + 拇指）：
1. **固定掌侧安装基准座 `baseMount`（挂于 `root` 下，位置为 `base`，带固定不变的静态安装姿态四元数 `mountQuat`，运动中绝不改变！）**：
   - 食/中/无名/小指的 `baseMount` 按掌弓自然微倾固定在 `palm_frame` 前端；
   - 拇指（`index === 0`）的 `baseMount` 按大鱼际斜置对掌基准角**固定安装**在掌侧 CMC 基座上（这样拇指的第一级 `Y` 轴物理转轴即天然对应斜置 CMC 对掌轴！）。
2. **第一级 1-DOF 侧摆/对掌转动副：`saddle`（`FG-J4 外展鞍座`，挂于 `baseMount` 原点 `[0,0,0]`）**：
   - **几何结构自洽**：优化 `saddle.object` 造型，使其后端具有清晰的 **`Y` 向外展销轴孔与轴承环**（与掌架配合，物理销轴严格沿 `baseMount` 局部 `Y` 轴 `[0,1,0]`），前端伸出**上下/左右对称的双耳叉架（Clevis Yoke）**，前叉耳孔严格沿 `saddle` 局部 **`Z` 轴 `[0,0,1]`** 以承载 `mcp_pin`！如此形成教科书级的**正交双销十字关节（`Y` 轴外展销 $\perp$ `Z` 轴屈曲销）**，任何角度放大微距观察都完全符合机械原理！
   - **唯一合法运动**：`saddle.socket.rotation.set(0, psi_abd, 0)` —— **严格只允许绕局部 `Y` 轴旋转单一标量角 $\psi_{\text{abd}}$**（四指限位 `[-0.30, +0.30]` rad 即 `±17.2°`；拇指 CMC 对掌旋转限位 `[-0.85, +0.95]` rad），`rotation.x === 0` 且 `rotation.z === 0`！
3. **第二级 1-DOF 近节屈曲转动副：`pivots[0]`（MCP，挂于 `saddle.socket` 的前叉销心 `[0, 0, 0]`）**：
   - **唯一合法运动**：`pivots[0].rotation.set(0, 0, theta_0)` —— **严格只绕 `mcp_pin` 所在的局部 `Z` 轴旋转**（`rotation.x === 0, rotation.y === 0`），机械限位 `theta_0 ∈ [-0.18, 1.52]` rad！
4. **第三级 1-DOF 中节屈曲转动副：`pivots[1]`（PIP，必须作为子节点挂于 `pivots[0]` 的远端销心 `[lengths[0], 0, 0]`！）**：
   - 此时 `pivots[1]` 的原点与 `pivots[0]` 远端双耳孔中心完全重合，其局部 `Z` 轴与 `pip_pin`、`pip_bearing_L/R` 永远 100% 同轴共线！
   - **唯一合法运动**：`pivots[1].rotation.set(0, 0, theta_1)` —— **严格只绕 `pip_pin` 所在的局部 `Z` 轴在唯一矢状面（`XY` 平面）内旋转**（`rotation.x === 0, rotation.y === 0`），且**严禁反向过伸**：`theta_1 ∈ [0.02, 1.68]` rad！
5. **第四级 1-DOF 远节屈曲转动副：`pivots[2]`（DIP，必须作为子节点挂于 `pivots[1]` 的远端销心 `[lengths[1], 0, 0]`！）**：
   - **唯一合法运动**：`pivots[2].rotation.set(0, 0, theta_2)` —— **严格只绕 `dip_pin` 所在的局部 `Z` 轴在唯一矢状面内旋转**（`rotation.x === 0, rotation.y === 0`），**严禁反向过伸**：`theta_2 ∈ [0.02, 1.38]` rad！
6. **四连杆、滑轮与肌腱完全共面化**：
   - `joints[number].pulley.socket.rotation.set(0, 0, theta_number * 0.5)`（仅绕 `Z` 轴！）；
   - `fourBar`（`number = 0` 连接 MCP→PIP，`number = 1` 连接 PIP→DIP）：由下游真实相对屈曲角 `theta_{number+1}` 驱动同一 `XY` 平面内的双圆求交，所有 `rocker` 与 `rod.socket` 均**仅设置 `rotation.set(0, 0, planarAngle)`**（彻底删除 `fourBar` 和 `fingers.js` 对三维 `alignFrame` 的调用！）；
   - 屈肌腱 `cord` 挂于 `saddle.socket` 下（或将鞍座局部 `XY` 平面上的各滑轮包络切点变换至 `cord.socket` 局部系），保证整根铜色肌腱索在手指屈曲和外展时**始终严格笔直穿行于各节指骨正中滑轮槽平面内，绝不脱槽侧偏**！

> **兼容性核对**：由于 `bom.part` 的 `part.object` 是 `part.socket` 的独立叶子子节点，且 `src/assembly/layout.js` 的 `setShift(part, world)` 通过 `part.socket.getWorldQuaternion(space).invert()` 将世界爆炸位移精确转换到 `part.socket` 局部空间赋给 `part.object.position`，父子串联嵌套 `saddle.socket -> pivots[0] -> pivots[1] -> pivots[2]` 与现有的爆炸视图、局部爆炸、BOM 蓝图平铺台、托盘拆装和 45° 剖面完美兼容！请务必实测确认爆炸视图与拆装虚影位置准确无误。

---

### 2.2 矢状面投影二维解析逆运动学与魔方步态适配（`src/kinematics/solver.js` & `src/kinematics/study.js`）

重写 `solveDigit()`，**彻底废除平面外 `sweep` 与 `swivel`**：
1. 将世界目标点 `tipWorld` 与接触法向 `normalWorld` 用 `baseMount` 逆矩阵变换到 `baseMount` 局部系 `pLocal`；
2. 唯一确定 `J4` 外展角：`psi = clamp(Math.atan2(-pLocal.z, pLocal.x), psiMin, psiMax)`（在限位内微调 `±0.06 rad` 仅允许改变 `psi` 本身，即整根手指绕 `J4` 刚性平摆，绝不允许产生指间侧弯！）；
3. 将 `pLocal` 绕 `Y` 轴旋回 `-psi` 投影到 `saddle` 的二维 `XY` 矢状面 `(xs, ys)`（保留平面外残差 `zs` 仅用于将二维候选关节点还原回世界坐标做 `avoid(worldPt)` 魔方防穿模碰撞评估！）；
4. 在二维 `(xs, ys)` 平面内，严格在合法单向生理/机械转角域 `theta_0 ∈ [theta0Min, theta0Max]`、`theta_1 ∈ [0.03, 1.65]`、`theta_2 ∈ [0.03, 1.36]` 内用二维双圆求交（`circleIntersection`）+ 仿生耦合偏好（`theta_2 ≈ 0.68 * theta_1`，平滑连续项 + 魔方包络零穿透项）求解唯一平面角组 `(psi, theta_0, theta_1, theta_2)`！
5. 检查并微调 `src/kinematics/study.js` 中的 `grip()` 各指魔方接触点与拨层轨迹，确保所有接触点均自然落在五指真实的 `J4` 外展扇区与平面屈曲包络内，使单手托举、`U/R/F/L/D` 拨层拧转与 `X/Y/Z` 掌内翻面动作**既具有严丝合缝的刚体机械真实感，又保持与魔方表面的贴合接触与零穿模**！

---

## 3. 机器硬门禁断言与 RTX 5090 实拍复验（缺一不可！）

1. **在 `src/model.js` 的 `model.diagnostics()`（即 `window.__CAD_APP__.runDiagnostics()`）中新增三项机械逻辑硬指标**：
   - `maxOffAxisJointAngle_rad`：使用四元数 Twist-Swing 分解（对照已更新注入的 `kinematics-and-mates.md` 第六节 `measureOffAxisRotationRad`），实时检测全机所有 1-DOF 转动副（腕部 Pitch[Z] / Yaw[Y]、5 个 `J4` 外展鞍座[Y]、15 个 `MCP/PIP/DIP` 指节枢轴[Z]、15 个导索滑轮[Z]、所有四连杆摇杆与推拉杆[Z]）偏离其唯一物理销轴的越权转角，**必须 `< 1e-6` rad**！
   - `maxPinAxisMisalignment_rad`：在世界坐标系下，直接测量每一处铰链的父构件耳孔轴线与子构件销轴/法兰轴承的世界轴向叉乘模长（`crossVectors(parentAxisWorld, childPinAxisWorld).length()`），**必须 `< 1e-6`**！
   - `jointLimitViolations`：检查所有关节角是否越出机械止挡限位（特别是 PIP/DIP 严禁 `< 0` 反向折弯），**必须 `=== 0`**！
2. **新增专项机械逻辑单元测试 `tests/mechanical-dof.test.mjs`**（并保留原有 7 项测试全过，共 8+ 项测试）：
   - 遍历全部 16 种魔方层转与翻面动作 × 51 个采样时刻 + `finger_wave` / `precision_pinch` / `open_rest` / 手动滑块极限值（共 **> 900 个姿态样本**），逐帧断言：
     - `maxOffAxisJointAngle_rad < 1e-6`
     - `maxPinAxisMisalignment_rad < 1e-6`
     - `jointLimitViolations === 0`
     - `maxLinkagePinError_mm < 0.01`
     - 每个手指的 `[MCP, PIP, DIP, Tip]` 四个世界铰点严格共面（四点构成的混合积/平面度残差 `< 1e-4 mm`）！
3. **重跑完整构建与 RTX 5090 11 态实拍 + 36 帧动图（`npm test && npm run build && npm run verify:gpu`）**：
   - 亲自读取检视新生成的 `01_lab_clean_rubik_hero.png`、`02_rubik_twist_mid_turn.png`、`03_rubik_inhand_tumble.png`、`05_exploded_forearm_and_hand_55.png`、`11_pbr_macro_grazing_closeup.png`：
     - 重点放大核查 `02_rubik_twist_mid_turn.png`（半拧态）与 `11_pbr_macro_grazing_closeup.png`（微距特写）中各指关节双耳叉架、银色法兰轴承与指骨的咬合平行度，确认**指骨与耳板严丝合缝平行共面、无任何侧向歪斜或脱臼感**，且六通道 PBR 质感依旧完美！
   - 更新 `REPORT.md` 增补「机械运动副单轴自由度与共面性验证」小节与实测数值，最后提交 `git commit`。
