# 纯数学真源、1-DOF 机械销轴铁律与故障注入验证规范

> **第一机械公理**：几何结构决定且唯一限制运动自由度。任何建为「双耳叉架 + 圆柱销轴 + 径向轴承」的转动副，物理上其余 5 个自由度均被钢销与耳板锁死，代码层绝不允许施加非轴向旋转。

---

## 一、 零 Three.js 纯数学真源层（`src/kin.js` One Source of Truth）

吸收自 `elvarofficial/teardown` 的核心工程实践：**先写纯数学、再画几何，全屏只有一套物理真源**：

1. **零渲染依赖**：`src/kin.js` 严禁 `import * as THREE from 'three'`，仅使用纯标量/二维/三维数学函数与真实物理单位（毫米 `mm`、弧度 `rad`、齿数、模数 `m`、连杆长、行程）。
2. **单输入驱动全机构**：一个核心物理输入（如曲轴转角 $\theta$、液压行程 $s \in [0, 1]$、风速 $v$、转向舵角 $\delta$）经纯函数 `solveKinematics(input)` 同步输出：
   - 全部 3D 活动零件的精确姿态角与铰点坐标；
   - 全部 2D 工程曲线采样点（如 720° 气门升程、P-V 闭合示功环、足端轨迹、悬架外倾角曲线）；
   - 全部实时仪表数字读数（转速、缸压、位移、力矩、传动比）。
   - **由此根治“3D 动画、2D 图表、仪表数字、音效各自为政互相打架”的通病**，并允许 Node 单元测试不启动浏览器直接毫秒级遍历 1,000+ 组姿态。
3. **关键物理数先手工验算**：例如齿轮齿条机构先核对 $d_{\text{pitch}} = m \cdot z$、半周行程 $= \frac{1}{2}\pi m z$；若某个尺寸来自工程估算而非手册实测，在注释中明示来源。
4. **纯时间函数契约 `render(t)`**：
   - `render(t)` 必须无状态、可任意随机跳转时间 `t`：严禁在 `render(t)` 内调用 `Math.random()`（初始化用固定种子 `rng(seed)`）或 `Date.now()`，严禁依赖上一帧增量状态；
   - 含积分量（如变速风驱曲轴转角、粒子/轨迹）在加载时一次性预计算进 `Float32Array` 查表，`render(t)` 只读不写，确保 60fps 视频抽帧与交互拖拽 100% 一致。

---

## 二、 严禁的三类反机械反模式

1. **三维 `lookAt` / `makeBasis` / `setFromUnitVectors` 驱动单轴铰链**：在空间中拼出折线点后用三维朝向对齐指节或连杆，必然引入非法侧向掰扭（Yaw）或滚转（Roll），导致耳板切穿钢销与轴承。
2. **单销零件叠加双轴欧拉角**：结构上只有一根 `Y` 轴销钉，却同时写 `rotation.y = a; rotation.z = b`。凡需 2-DOF（手指根部外展+屈曲、十字万向节 Pitch+Yaw、倾斜盘内外环），**必须建立正交串联中间过渡叉架**：
   - `父级基座` —[`Y` 向物理销轴 `J_abd`]→ `正交过渡鞍座（Yoke）` —[`Z` 向物理销轴 `J_flex`]→ `子级摆臂/指骨`
   - 唯有真实建模为球头+球碗的**球铰/鱼眼轴承（Spherical Bearing）**才允许球面多轴旋转。
3. **违反机械止挡的反向过伸**：所有铰链显式声明 `[minRad, maxRad]` 并在求解器输出端与诊断器中双重断言零违例。

---

## 三、 空间目标的「正交鞍座 + 矢状面投影 2D 解析 IK」

当串联单轴机构（`1-DOF 外展鞍座` + `N × 1-DOF 共面屈曲销`）追踪三维目标点 $\vec{T}_{\text{world}}$ 时，严格保轴求解：

1. **变换到固定基座系 `BaseFrame`**：$\vec{p} = \mathbf{M}_{\text{base}}^{-1} \cdot \vec{T}_{\text{world}}$。
2. **唯一求解第一级 1-DOF 外展角 $\psi$（仅绕局部 `Y` 销轴）**：
   $$\psi = \operatorname{clamp}\!\left(\operatorname{atan2}(-p_z,\, p_x),\; \psi_{\min},\; \psi_{\max}\right)$$
   执行 `abdPivot.rotation.set(0, psi, 0)`，刚性锁定该支链唯一合法屈曲平面（局部 `XY`）。
3. **投影到刚性运动平面 $(x_s, y_s)$**：将 $\vec{p}$ 绕 `Y` 轴反旋 $-\psi$ 得 $(x_s, y_s, z_{\text{res}})$，平面外残差 $z_{\text{res}}$ 仅由末端球面接触半径或上游腕部姿态吸收，绝不污染下游 `Z` 向单轴铰链。
4. **平面内纯标量求解并严格单轴赋值**：`pivot_i.rotation.set(0, 0, theta_i)`。

---

## 四、 零 NaN 平面双圆求交（四连杆 & 滑块曲柄通用算子）

```js
export function solveCircleIntersection2D(A, L1, B, L2, branch = 1) {
  const dy = B.y - A.y;
  const dz = B.z - A.z;
  let d = Math.hypot(dy, dz);
  if (d < 1e-6) d = 1e-6;

  const eps = 1e-4;
  const minD = Math.abs(L1 - L2) + eps;
  const maxD = L1 + L2 - eps;
  let clamped = false;
  let dc = d;
  if (dc < minD) { dc = minD; clamped = true; }
  if (dc > maxD) { dc = maxD; clamped = true; }

  const a = (L1 * L1 - L2 * L2 + dc * dc) / (2 * dc);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const uy = dy / d;
  const uz = dz / d;

  return {
    y: A.y + a * uy + branch * h * (-uz),
    z: A.z + a * uz + branch * h * uy,
    clamped,
    dist: d,
  };
}
```
- **防死点尺寸链**：全行程内满足 $|L_1 - L_2| + 1.0\text{ mm} \le d \le L_1 + L_2 - 1.0\text{ mm}$，全行程 `clamped === false` 且销孔中心误差 `< 0.05 mm`。

---

## 五、 拆装断链因果传播与多刚体离散操作

1. **拆装断链物理因果**：每条传动链维护有序依赖表，计算从驱动源出发首个缺失件位置 `holdIndex`；仅上游照常运动，**下游所有关节与受驱外部工件必须真实冻结**并在 UI 与 `brokenChains` 中报告。
2. **多刚体离散精确操作**：
   - 如 **27 块三阶魔方**采用整数网格 $(ix, iy, iz) \in \{-1,0,+1\}^3$ + `SO(3)` 精确四元数重绑定，百步打乱逆序复原零漂移；
   - 如 **卡口锁紧机械臂**执行分段互锁（仅当轴向 `stroke === 0` 到位允许旋锁 `twist`，未解锁禁止抽拔）。

---

## 六、 Twist-Swing 单轴纯度校验与故障注入门禁

任何声称满足 1-DOF 与闭环物理的项目，必须同时通过**正向全采样**与**反向故障注入（Fault Injection）**（见 [templates/verify-mechanics.test.mjs](../templates/verify-mechanics.test.mjs)）：

1. **正向门禁（`500–2000` 姿态全扫）**：
   - `maxOffAxisJointAngle_rad < 1e-5`（推荐 `< 1e-6`）
   - `maxPinAxisMisalignment_rad < 1e-5`
   - `maxLinkagePinError_mm < 0.05`
   - `jointLimitViolations === 0`
   - 多圈旋转速比（如变速箱齿轮/凸轮轴）必须基于连续累计转角诊断，避免欧拉角回绕误报。
2. **反向故障注入门禁**：人为注入非法 Swing、卡钳/静子随转、正弦假活塞、旋转子网格、平移销轴、切断连杆、错速比或 `NaN` 矩阵时，诊断器**必须 100% 拦截报红**。
