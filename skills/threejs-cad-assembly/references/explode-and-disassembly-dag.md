# 分级轴向爆炸视图与前置依赖 DAG 逐件拆装状态机规范

本规范定义如何同时支持用户要求的两种核心静态/交互检视能力：
1. **静止后的分级爆炸视图（Static Multi-Stage Axial Exploded View + 局部子总成爆炸 + 零件阵列平铺）**
2. **装配前后的逐件精细拆卸与逆向引导拼装（Prerequisite-DAG Step-by-Step Disassembly & Guided Reassembly）**

---

## 一、 分级轴向爆炸视图（绝不用中心点球面乱炸）

### 1.1 分级时序窗函数（Staged Window Interpolation）
全局爆炸滑块 $T \in [0, 1]$ 被映射为 5 个符合真实工程拆解顺序的连续或微叠时间窗 $[t_0, t_1]$，并使用三次平滑步进 `smoothstep`：

```js
function stageFactor(T, t0, t1) {
  if (T <= t0) return 0;
  if (T >= t1) return 1;
  const u = (T - t0) / (t1 - t0);
  return u * u * (3 - 2 * u);
}
```

| 阶段 | 全局滑块区间 `[t0, t1]` | 拆卸零件类别 | 轴向方向准则 (`explodeAxis`) |
| :--- | :--- | :--- | :--- |
| **Stage 1：外紧固件与壳盖** | `[0.00, 0.22]` | 外壳 `M1.6`/`M2` 螺钉（`[0.00, 0.12]`）→ 掌背甲、掌心护板、腕部端盖（`[0.08, 0.22]`） | 螺钉严格沿螺孔法向向外抽出（距离大于螺钉全长+盖板厚）；盖板沿安装面外法向平移 |
| **Stage 2：末端传感与分指模块展开** | `[0.20, 0.45]` | 硅胶指腹触觉垫、柔性传感器基板沿指腹法向揭开；五指总成向各自径向微张，远节/中节/近节沿指骨主轴梯次拉开 | 保持子层级递进位移：远节位移 `>` 中节位移 `>` 近节位移，绝不互相追尾重叠 |
| **Stage 3：卡簧、关节销轴与轴承** | `[0.42, 0.66]` | E 型卡簧先沿卡槽法向退开（`[0.42, 0.52]`）→ 关节销轴向一侧横向抽出、两侧微型法兰轴承向左右对称抽出（`[0.50, 0.66]`） | 严格沿销孔旋转轴（局部 `±X`）抽出，清晰展现“耳孔—法兰轴承—指骨内孔—中心销轴—卡簧”同轴串联关系 |
| **Stage 4：连杆、滑轮与肌腱附件** | `[0.64, 0.84]` | 主推杆、近中耦合连杆、中远耦合连杆、惰轮、PTFE 导管夹与扭簧 | 沿平行于背侧/掌侧避让面法向分层抬升，错开高度避免与指骨主体共线遮挡 |
| **Stage 5：执行器总成与底盘骨架** | `[0.82, 1.00]` | 掌内 6 组微型线性执行器（固定夹 → 电机筒 → 丝杠 → 滑块螺母）与腕部法兰基座、电路母板 | 腕部法兰向下（`-Y`）脱开，执行器组沿轴向分层错位抽离掌骨主铝架 |

### 1.2 子总成局部爆炸（SolidWorks "Reuse Subassembly Explode"）
支持在 UI 下拉框选择爆炸作用范围 `explodeScope`：
- `'ALL'`：整机全部零件响应爆炸滑块 $T$；
- `'SUB:<subassemblyId>'`（如 `'SUB:finger_index'` 或 `'SUB:palm_actuators'`）：仅该子总成内的零件按局部阶段全行程展开，其余子总成保持 `T = 0` 完整装配态！这样用户可以把食指单独炸开看内部四连杆与轴承，同时旁边中指保持完整装配态做直观结构对比。

### 1.3 智能爆炸轨迹引导线（Smart Explode Lines）
当某零件处于爆炸偏移状态（偏移量 `> 1.0 mm`）时，自动显示一条细虚线（`THREE.Line` + `THREE.LineDashedMaterial({ dashSize: 2.5, gapSize: 1.8, opacity: 0.65, transparent: true })`），起点为母体安装孔/基准 Socket 当前世界坐标，终点为该零件配合基准点当前世界坐标（可采用直角折线或轴向直线），并在 `geometry.setFromPoints(...)` 后调用 `line.computeLineDistances()`。

### 1.4 零件清单平铺阵列视图（BOM Flat-Lay Catalog Mode）
除轴向空间爆炸外，提供一键切换 **「BOM 零件阵列台」**：将全部 130+ 零件按子总成分组（掌骨与腕座区、6 路线性执行器区、拇指零件区、四指骨骼与连杆区、微型轴承/销轴/螺钉标准件矩阵区）整齐平铺在带毫米坐标网格的深色检修台垫上，方便用户检视每一个微小零件的精细造型。

---

## 二、 前置依赖 DAG 逐件拆卸与逆向引导拼装

### 2.1 DAG 数据结构与合法性自检
每个零件 `p` 声明直接前置阻挡件列表 `p.blockedBy = [id1, id2, ...]`（意思是：**只要 `blockedBy` 中任意一件仍在位 `INSTALLED`，零件 `p` 在物理上就被锁死，不能直接拔出**）：

- **示例依赖链（以食指 PIP 关节为例）**：
  1. `idx_pip_eclip`（PIP 销轴 E 型卡簧）：`blockedBy: []`（外露可直接用卡簧钳拆下）
  2. `idx_pip_pin`（PIP 不锈钢销轴）：`blockedBy: ['idx_pip_eclip']`
  3. `idx_coupler1_rod`（近-中耦合四连杆）：`blockedBy: ['idx_pip_pin', 'idx_coupler1_base_pin']`
  4. `idx_mp_body`（食指中节指骨壳体）：`blockedBy: ['idx_pip_pin', 'idx_dip_pin']`
  5. `idx_pip_bearing_L` / `idx_pip_bearing_R`（左右法兰微型轴承）：`blockedBy: ['idx_mp_body']`
- **构建期必须跑拓扑排序（Topological Sort）自检**：确保整张 `blockedBy` 图是严格无环的（DAG），因此必然存在至少一条从 `INSTALLED (100%)` 逐步拆到只剩 `palm_main_chassis` 基准件（乃至全拆完），再按严格逆序 100% 拼装复原的合法序列！

### 2.2 拆卸与拼装双态交互设计
1. **单件点击拆卸**：
   - 若 `activeBlockers = p.blockedBy.filter(id => state[id] === 'INSTALLED')` 为空：
     播放 `380 ms` 两段式拆卸动画（**第一段 `0–180 ms` 沿局部配合孔轴线 `disassemblyAxisLocal` 直线拔出 `stroke_mm`，绝不穿模；第二段 `180–380 ms` 平滑弧线移入侧方检修零件托盘 `traySlotPos`**）。
   - 若 `activeBlockers.length > 0`：
     将该零件闪红提示，同时将 `activeBlockers` 脉冲琥珀色高亮 1.2 秒，右侧面板显示：`锁止中 — 需先拆卸: [M2×6 背盖螺钉 #1..#4]`，并附带一键按钮 **「自动按序拆解前置件并拆下此件」**（按拓扑深度依次播放快速连贯抽出动画！）。
2. **逆向引导式拼装（Guided Reassembly）**：
   - 任何零件只要满足“自身在托盘 `TRAY`，且所有依赖它的母体承载件 `hostParents` 已 `INSTALLED`（等价于拆卸拓扑序的逆序就绪件）”，即标记为 **`READY_TO_INSTALL`（可拼装就绪）**。
   - 切入「拼装引导」或选中托盘零件时，在主体对应安装槽位自动生成一枚**青蓝色半透明线框全息虚影（Ghost Target Mesh）+ 轴向对准箭头**；点击托盘中的零件、点击虚影或点击 **「下一步拼装 (Step Assemble)」**，零件即从托盘飞至孔口正上方，再沿孔轴线精准推入锁紧，发出清脆机械卡入反馈（可选 Web Audio 合成金属咔哒声）。
