# 闭环运动学与 SolidWorks Mate 工程配合求解规范

在精密机械装配体（机器灵巧手、直升机倾斜盘、内燃机曲柄连杆、折叠家具铰链）中，**严禁只旋转主骨架而让连杆/推杆/肌腱悬空脱节或固定不动**。所有可动零件必须通过精确解析几何实时保持铰点重合（位置残差 `< 0.01 mm`）。

---

## 一、 SolidWorks 核心机械配合（Mates）到 Three.js 的映射

| SolidWorks 配合类型 | 自由度 (DOF) | Three.js 场景图与数学表达 | 典型应用零件 |
| :--- | :--- | :--- | :--- |
| `Fastened`（固连/螺栓锁紧） | 0 | 子节点挂载于父基准系，局部变换恒定（拆装/爆炸偏移叠加在基准位姿上） | 护盖与骨架、螺钉与沉孔、电机筒与安装座、触觉指垫与末节指骨 |
| `Revolute`（同轴+重合铰接） | 1 旋转 | `PivotGroup` 原点严格设在销轴中心，仅绕局部铰轴（如 `X` 轴）旋转 $\theta \in [\theta_{\min}, \theta_{\max}]$ | MCP/PIP/DIP 指节销轴、拇指 CMC 对掌转台、滑轮自转 |
| `Prismatic / Slider`（导轨/滑块） | 1 平移 | 沿局部导轨轴（如 `Y` 轴）平移 $s \in [0, s_{\max}]$ | 微型线性执行器滑块螺母、抽屉滑轨 |
| `Screw`（螺旋丝杠副） | 1 耦合 | 丝杠旋转角 $\phi = \frac{2\pi}{p_{\text{lead}}} \cdot s$ 与滑块螺母位移 $s$ 严格线性耦合 | 掌内微型行星滚柱/梯形丝杠执行器 |
| `FourBarPin`（平面四连杆闭环） | 1 输入驱动全环 | 平面双圆求交实时解出从动摇杆转角与浮动连杆两端铰点位姿 | 灵巧手指节耦合推拉杆、直升机倾斜盘变距拉杆 |
| `TendonPulleyWrap`（肌腱滑轮包络） | 连续路径耦合 | 按当前各关节转角实时重算各惰轮切点并更新 `TubeGeometry` 顶点与行程张力 | 远节 DIP 屈伸肌腱钢索与 PTFE 导管 |

---

## 二、 零 NaN 解析双圆求交（平面四连杆 & 滑块曲柄核心算子）

在手指矢状面（如局部 `YZ` 平面，`X` 为销轴轴向）内，已知两个铰点 $A=(y_A, z_A)$ 和 $B=(y_B, z_B)$，以及连杆长 $L_1 = |AP|$、摇杆长 $L_2 = |BP|$，求公共铰点 $P=(y_P, z_P)$：

```js
/**
 * 平面双圆精确求交（带安全夹紧防浮点边界 NaN）
 * @param {{y:number, z:number}} A 铰点 A（例如驱动曲柄耳孔或固定锚点）
 * @param {number} L1 连杆 AP 长度 (mm)
 * @param {{y:number, z:number}} B 铰点 B（例如从动指节转轴中心）
 * @param {number} L2 摇杆耳距 BP 长度 (mm)
 * @param {1|-1} branch 选择装配构型分支（+1 背侧包络 / -1 掌侧包络，装配期固定死，严禁运动中跳变）
 * @returns {{y:number, z:number, clamped:boolean, dist:number}}
 */
export function solveCircleIntersection2D(A, L1, B, L2, branch = 1) {
  const dy = B.y - A.y;
  const dz = B.z - A.z;
  let d = Math.hypot(dy, dz);
  if (d < 1e-6) d = 1e-6;

  // 三角不等式裕度保护：设计连杆尺寸时必须保证全行程 |L1 - L2| + 0.5 < d < (L1 + L2) - 0.5
  const eps = 1e-4;
  const minD = Math.abs(L1 - L2) + eps;
  const maxD = L1 + L2 - eps;
  let clamped = false;
  let dc = d;
  if (dc < minD) { dc = minD; clamped = true; }
  if (dc > maxD) { dc = maxD; clamped = true; }

  const a = (L1 * L1 - L2 * L2 + dc * dc) / (2 * dc);
  const hSq = Math.max(0, L1 * L1 - a * a);
  const h = Math.sqrt(hSq);

  const uy = dy / d;
  const uz = dz / d;
  const midY = A.y + a * uy;
  const midZ = A.z + a * uz;

  // 法向量 (-uz, uy)
  return {
    y: midY + branch * h * (-uz),
    z: midZ + branch * h * uy,
    clamped,
    dist: d,
  };
}
```

### 连杆刚体位姿对齐法（两端孔心零漂移）
求得连杆两端在手指局部 `YZ` 平面内的精确坐标 $P_1=(y_1, z_1)$ 与 $P_2=(y_2, z_2)$ 后，浮动连杆 Mesh（以其左孔心为局部原点，`+Y` 指向右孔心，孔间距严格建为 $L_1$）：
- `linkGroup.position.set(xOffset, P1.y, P1.z)`
- `linkGroup.rotation.x = Math.atan2(P2.z - P1.z, P2.y - P1.y) - Math.PI / 2`（取决于建模主轴为 `+Y` 还是 `+Z`，用单元测试在 0°/45°/90° 实测验证另一端世界坐标与 $P_2$ 误差 `< 0.01 mm`！）。

---

## 三、 灵巧手「丝杠滑块 → MCP → PIP → DIP」三级闭环尺寸链设计准则

为保证全行程（伸直 $0^\circ \to$ 满握 $85^\circ$）绝不触发死点（Dead-point `clamped === true`）：

1. **掌内微型线性执行器 → 近节指骨（MCP 滑块曲柄副）**：
   - 设 MCP 主销轴为局部基准 $O_{\text{MCP}} = (0, 0)$。
   - 线性执行器滑块螺母销孔 $N(s) = (y_{N0} + s \cdot d_y, z_{N0} + s \cdot d_z)$，行程 $s \in [0, 14\text{ mm}]$，丝杠旋转角 $\phi(s) = 2\pi \cdot (s / 2.0\text{ mm})$（导程 `2 mm`）。
   - 近节指骨基部后伸曲柄耳孔半径 $R_{\text{crank}} = 9.5\text{ mm}$，主推杆长 $L_{\text{push}}$ 取滑块中位点到曲柄中位耳孔的实际欧氏距离；用 `solveCircleIntersection2D(N(s), L_push, O_MCP, R_crank, branch)` 直接解出曲柄耳孔当前坐标 $C(s)$，从而唯一定出近节指骨屈曲角 $\theta_{\text{MCP}}(s)$！
2. **近节 → 中节耦合四连杆（MCP-PIP Crossed/Parallel Four-Bar）**：
   - 在掌骨/指座固定架设一处偏心固定耳座 $A_{\text{fixed}}$（距 $O_{\text{MCP}}$ 约 `7.0 mm`）；
   - 近节指骨长 $L_{\text{PP}} = 38\text{ mm}$（食指/无名指；中指 `42 mm`，小指 `31 mm`），PIP 关节主轴在近节旋转后的坐标为 $O_{\text{PIP}}(\theta_{\text{MCP}})$；
   - 中节指骨基部设偏心摇杆耳孔，耳距 $R_{\text{PIP}} = 6.5\text{ mm}$；取耦合连杆长 $L_{\text{coupler1}}$ 使 $\theta_{\text{MCP}}=0$ 时 $\theta_{\text{PIP}}=0$，且全行程满足 $|L_{\text{coupler1}} - R_{\text{PIP}}| + 1.5\text{ mm} \le |A_{\text{fixed}} - O_{\text{PIP}}| \le L_{\text{coupler1}} + R_{\text{PIP}} - 1.5\text{ mm}$；
   - 由 `solveCircleIntersection2D(A_fixed, L_coupler1, O_PIP, R_PIP, branch)` 精确解出中节耳孔坐标与绝对转角！
3. **中节 → 远节耦合（PIP-DIP 次级连杆或双滑轮肌腱耦合）**：
   - 同理在近节指骨前端设固定锚耳 $B_{\text{PP}}$，通过次级微型连杆 $L_{\text{coupler2}}$ 连接远节指骨基部摇杆耳孔（耳距 $R_{\text{DIP}} = 5.0\text{ mm}$），同步叠加一根穿过掌骨 PTFE 导管 → MCP 惰轮 → PIP 惰轮 → 锚定于远节指骨张紧销的 **Dyneema 编织肌腱索**（实时按各惰轮切点重绘光滑三维管线），兼具刚性四连杆的精确视觉咬合与仿生肌腱张力细节！

---

## 四、 拆装断链对运动仿真的物理因果传播（Causal Chain Integrity）

不要让拆掉连杆的手指继续“凭空魔术弯曲”！为每条传动链维护完整性布尔判据：

```js
// 示例：食指三级传动链完整性实时判定
const motorIntact = isInstalled('idx_act_motor') && isInstalled('idx_act_screw') && isInstalled('idx_act_nut');
const mcpChainIntact = motorIntact && isInstalled('idx_push_rod') && isInstalled('idx_mcp_pin') && isInstalled('idx_nut_pin') && isInstalled('idx_pp_body');
const pipChainIntact = mcpChainIntact && isInstalled('idx_coupler1_rod') && isInstalled('idx_pip_pin') && isInstalled('idx_mp_body');
const dipChainIntact = pipChainIntact && isInstalled('idx_coupler2_rod') && isInstalled('idx_dip_pin') && isInstalled('idx_dp_body');
```

- 若 `motorIntact === true` 但 `idx_push_rod` 已被拆到检修托盘：电机丝杠与滑块螺母照常旋转/推进，但近节、中节、远节保持当前静态角不动，并在运动面板标记 `食指: 主推杆已拆卸（传动断开）`！
- 这种**拆装状态与运动学闭环真实耦合**的设计，是区分工业级 SolidWorks 装配仿真与普通动画 Demo 的决定性标志。

---

## 五、 掌内多指协同灵巧操作（In-Hand Rubik's Cube 3×3×3 魔方拨转与步态规划）

高阶灵巧手运动仿真不止于静态握拳，可配置 **「掌内三阶魔方灵巧拨转（In-Hand 3×3×3 Rubik's Cube Manipulation）」** 运动学状态机（对标 OpenAI Dactyl 实机操作）：

1. **真 27 块三阶魔方刚体层级（27-Cubie 3×3×3 Hierarchy）**：
   - 严禁把魔方建成单一方块贴图！必须由 $3\times 3\times 3 = 27$ 个带圆角黑底塑胶块（`cubie`）与六色微凸贴片组成，每个小块维护离散网格整数坐标 $(ix, iy, iz) \in \{-1, 0, +1\}^3$ 与累积旋转四元数。
   - 当执行某一层（如顶层 `U: iy = +1` 或右层 `R: ix = +1`）$90^\circ$ 拧转时，临时将该层 9 个 `cubie` 归入 `activeSlicePivot` 绕对应轴平滑插值旋转 $\pm 90^\circ$，到位后用 `attach()` 烘焙回魔方根系并取整更新 $(ix, iy, iz)$，确保任意连续多步拧转绝无浮点累积散架！
2. **五指协同分时步态（Finger Gaiting & Layer Flick Choreography）**：
   - **Phase A — 托举定位（Cradle & Stabilize）**：无名指、小指与掌心托住魔方下两层，中指轻抵后侧面稳定魔方整体姿态（腕部万向节配合微调倾角 $\pm 8^\circ$）；
   - **Phase B — 拇指/食指拨层拧转（Pinch / Flick Layer Twist）**：食指远节指尖从背侧钩住顶层角块向前拨动（或拇指与食指捏持顶层拧转 $90^\circ$），指尖弧线与魔方顶层角块旋转轨迹实时同步接触，无悬空空转、无深穿模；
   - **Phase C — 抬指复位与整体翻面（Release, Re-grasp & Cube Flip）**：拨动指微抬脱离接触 → 托举指与拇指协同将魔方整体在掌心翻转 $90^\circ$ → 进入下一面拧转循环。
---

## 六、 机械运动副自由度刚性铁律与机器断言门禁（杜绝单轴铰链多轴越权转动）

> **核心机械逻辑原则**：在真实机械中，**几何结构决定且唯一限制运动自由度**。凡是用「双耳叉架（Clevis）+ 圆柱销轴（Pin）+ 径向滚珠轴承（Radial Ball Bearing）」连接的转动副（`Revolute`），物理上被耳板侧面与轴承内外圈完全锁死其余 5 个自由度，**绝对不可能发生侧偏（Yaw）或自旋滚转（Roll）**！

### 6.1 严禁出现的三类反机械逻辑错误（Anti-Patterns）
1. **错误 A（三维 `lookAt` / `makeBasis` 驱动单轴指节）**：在三维空间求出一串非共面折线点 `[P0, P1, P2, P3]` 后，对近节/中节/远节直接用 `Matrix4.makeBasis()` 或 `Quaternion.setFromUnitVectors()` 对齐——这会导致本应只有 1 维平面转动自由度的 PIP、DIP 销轴铰链出现横向折弯与轴向扭转（耳板直接切入轴承与钢销）。
2. **错误 B（单销鞍座同时写双轴欧拉角）**：零件外观只有一根 `Y` 向转轴，代码却同时赋值 `saddle.rotation.y = ...; saddle.rotation.z = ...`。需要两个正交旋转自由度时，**必须在结构上建出两级正交物理销轴与中间过渡叉架**（例如：`掌架固定耳座` —[`Y` 向外展销 `J4`]→ `外展鞍座过渡叉架` —[`Z` 向屈曲销 `J3/MCP`]→ `近节指骨`）。
3. **错误 C（违反生理与机械硬止挡的反向过伸）**：手指 PIP / DIP 关节受背侧止挡面与屈肌腱约束，合法行程必须严格限制在单向屈曲域（如 $\theta_{\text{PIP}} \in [0^\circ, 98^\circ]$，$\theta_{\text{DIP}} \in [0^\circ, 78^\circ]$），严禁出现负数反向折弯。

### 6.2 空间三维目标的「正交鞍座 + 矢状面投影二维解析 IK」标准算法
当串联机械指（`1-DOF 外展鞍座 J4` + `3 × 1-DOF 共面屈曲销 MCP/PIP/DIP`）需要触碰三维空间中的魔方角块或曲面目标 $\vec{T}_{\text{world}}$ 时，**必须按以下四步严格保轴求解**：

1. **转换至指根固定安装座基准系 `BaseFrame`**：
   $$\vec{p} = \mathbf{M}_{\text{base}}^{-1} \cdot \vec{T}_{\text{world}}$$
   （以拇指为例，`BaseFrame` 固定安装在掌侧斜置 CMC 基座上，代表第一根物理转轴的固定轴承孔基准，自身绝不随目标乱转！）
2. **唯一求解第一级 1-DOF 外展鞍座转角 $\psi_{\text{J4}}$（绕局部 `Y` 销轴）**：
   $$\psi_{\text{J4}} = \operatorname{clamp}\!\left(\operatorname{atan2}(-p_z,\, p_x),\; \psi_{\min},\; \psi_{\max}\right)$$
   令 `saddlePivot.rotation.set(0, psi_J4, 0)`（严格只有 `Y` 分量！）。此时该手指的**唯一合法物理矢状屈曲面（Sagittal Flexion Plane）**即被刚性锁定为 `saddlePivot` 的局部 `XY` 平面（$z_{\text{local}} \equiv 0$）！
3. **将目标投影入该刚性矢状面 $(x_s, y_s)$**：
   将 $\vec{p}$ 绕 `Y` 轴反向旋转 $-\psi_{\text{J4}}$ 得到鞍座局部坐标 $(x_s, y_s, z_{\text{residual}})$。**直接丢弃或交由指腹球半径吸收平面外残差 $z_{\text{residual}}$，严禁为了凑 $z_{\text{residual}}$ 去掰弯下游 `Z` 向销轴！**
4. **在二维矢状面 $(x_s, y_s, 0)$ 内纯标量求解 $(\theta_{\text{MCP}}, \theta_{\text{PIP}}, \theta_{\text{DIP}})$**：
   - 在 2D 平面内指定或搜索远节指尖倾角 $\phi = \theta_{\text{MCP}} + \theta_{\text{PIP}} + \theta_{\text{DIP}}$，退回腕点 $(x_w, y_w) = (x_s - L_3 \cos\phi,\, y_s - L_3 \sin\phi)$；
   - 用 `solveCircleIntersection2D({y:0, z:0}, L1, {y:x_w, z:y_w}, L2)` 精确解出肘点（PIP 铰点），得到纯标量角 $\theta_{\text{MCP}} \in [\theta_{0,\min}, \theta_{0,\max}]$、$\theta_{\text{PIP}} \in [0, \theta_{1,\max}]$、$\theta_{\text{DIP}} \in [0, \theta_{2,\max}]$；
   - **严格嵌套父子层级并仅绕局部 `Z` 销轴赋值**：
     - `mcpPivot`（挂于 `saddlePivot` 内）：`mcpPivot.rotation.set(0, 0, theta_MCP)`
     - `pipPivot`（挂于 `mcpPivot` 的 `[L1, 0, 0]` 处）：`pipPivot.rotation.set(0, 0, theta_PIP)`
     - `dipPivot`（挂于 `pipPivot` 的 `[L2, 0, 0]` 处）：`dipPivot.rotation.set(0, 0, theta_DIP)`
   - 同一平面内的耦合四连杆摇杆与推拉杆亦严格只绕局部 `Z` 轴旋转（`rotation.set(0, 0, beta)`，`z` 坐标恒定在各自侧向层轨平面内）。

### 6.3 自动化单轴自由度与销孔共线性硬门禁（`verifyJointMechanics`）
所有精密机械项目必须在单元测试与 `window.__CAD_APP__.runDiagnostics()` 中对**每一个转动副**执行相对四元数轴向纯度校验：

```js
/**
 * 校验单轴铰链相对于零位基准姿态是否严格只绕声明的局部物理销轴 pinAxisLocal 旋转
 * @returns {number} 偏离物理销轴的非法越权转角（弧度），合格标准：< 1e-6 rad
 */
export function measureOffAxisRotationRad(jointObject, restQuaternion, pinAxisLocal) {
  // q_delta = q_rest^-1 * q_current
  const qDelta = restQuaternion.clone().invert().multiply(jointObject.quaternion).normalize();
  // 将旋转投影到允许的单一销轴 pinAxisLocal 上（Twist-Swing 分解中的 Swing 非法分量！）
  const axis = pinAxisLocal.clone().normalize();
  const proj = axis.clone().multiplyScalar(
    qDelta.x * axis.x + qDelta.y * axis.y + qDelta.z * axis.z
  );
  const twist = new THREE.Quaternion(proj.x, proj.y, proj.z, qDelta.w);
  if (twist.lengthSq() < 1e-12) return Math.PI; // 纯正交非法翻转 180°
  twist.normalize();
  const swing = twist.clone().invert().multiply(qDelta).normalize();
  const swingSin = Math.min(1, Math.hypot(swing.x, swing.y, swing.z));
  return 2 * Math.asin(swingSin); // 理想单轴铰链此值恒为 0！
}
```
> **硬门禁标准**：在全动作库 × 50+ 采样时刻下，全机所有单轴铰链的 `maxOffAxisJointAngle_rad` 必须 **`< 1e-6` 弧度**（`< 0.00006°`），且父件耳孔轴线与子件销轴世界方向向量的叉乘模长 `maxPinAxisMisalignment_rad < 1e-6`！
