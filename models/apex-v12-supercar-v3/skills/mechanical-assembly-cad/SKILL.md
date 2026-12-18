---
name: mechanical-assembly-cad
description: 构建工业级精密机械三维装配体、实时物理模拟器与交互工作台（Three.js WebGL2/WebGPU 离线单文件）。融合多代实机工程实战（CHRONO-DEX V5 灵巧手 / HELIOS-7 机械臂 / APEX-V12 GT 超级跑车）、车辆航空物理铁律与 teardown 式交互可视化方法论：覆盖 150–550+ 细粒度 BOM、零 Three.js 纯数学真源（kin.js）同步驱动 3D 机构与实时 2D 工程曲线/原理图、斜面法向基准装配、1-DOF 销轴铁律与故障注入单测、整车 5 级爆炸与单部件独立取出专属爆炸、玻璃透视追踪与紧固件免剖切剖面、DAG 拆装断链因果、Auto-Tour 自动导览游标、procedural-pbr 六通道反拟合与 Metric UV0 门禁、核显自适应降档、Three.js 渲染避坑铁律，以及 12 机位实机 GPU/转场拼图/60fps 带声录片闭环验收（并兼容 CPU-only RL 零信任评测）。
---

# mechanical-assembly-cad — 精密机械三维装配体与实时物理模拟器工程规范（v3.0）

本 Skill 融合了两条经实战验证的顶配路线：
- **工业 CAD 与零信任物理纵深**（沉淀自 `CHRONO-DEX V5` 567 件灵巧手、`HELIOS-7` 卡口机械臂与 `APEX-V12 GT` 451 件 V12 超跑）：细粒度 BOM、斜面法向基准、1-DOF 物理销轴铁律、车辆/航空器物理法则、整机与单部件独立爆炸、DAG 拆装断链因果、6 通道 `procedural-pbr` 反拟合、Metric UV0 与反向故障注入（Controlled Negatives）。
- **高传播交互解释力与播片工程**（吸收自 `elvarofficial/teardown`）：零 Three.js 纯数学真源（`kin.js`）、实时 2D 示功图/原理图与引线标注、玻璃透视追踪剖切、Auto-Tour 自动导览游标、首帧 Shader 预热与核显自动降档、节拍与 `0.2s` 逐帧转场审计、60fps H.264 录片与时间轴同步程序化音效。

---

## 一、 推荐工程分层（单真源解耦架构）

| 模块层 | 职责边界 | 核心铁律 |
| :--- | :--- | :--- |
| **`src/kin.js`**（纯数学真源） | 真实毫米/物理单位尺寸链；接收单一或少量物理输入（曲轴角、行程、风速、舵角），输出全部零件位姿、连杆坐标与实时工程读数 | **严禁引入 `three`**；可纯 Node 直接跑千组姿态单测；3D 模型、2D 图表、数值读数与音效全部读取此唯一真源，绝不漂移 |
| **`src/parts/` + `src/model.js`** | 硬表面 CAD 几何工厂（放样/倒角/车削/螺旋弹簧/等长排气管）、BOM 注册表、正交基准系、5 级与单部件爆炸向量、`blockedBy` DAG | 禁用粗糙 `BoxGeometry` 占位；全三角形统一公制 Metric UV0；`update(kinState)` 驱动实体 |
| **`src/studio.js` + `src/viewports.js`** | 浅色研究棚 / 深色工业棚双主题光照、PMREM、四视口正交投影、玻璃透视追踪、紧固件免剖切断面、Shader 预热与核显自适应画质阶梯 | 规避 GTAO 剖切鬼影、`smoothstep` 跨平台反转与 `pow()` NaN 炸黑 Bloom |
| **`src/console.js` / `src/workbench.js`** | 纯净实验室/实时仪表模式（大号主读数 + 实时 2D 曲线/原理图 + 引线标注 + 单部件独立取出栏 + 极限试错滑块）↔ 按 `C` 切换三栏 SolidWorks CAD 工作台 | 屏幕每个数字都由 `kinState` 实时算出，严禁硬编码写死假数据 |
| **`src/film.js` + `src/live.js`** | `render(t)` 纯时间函数脚本（无 `Math.random`/`Date`/帧间隐态）；首页 Auto-Tour 虚拟游标自动演示，任意交互立刻交权、25s 无操作平滑恢复 | 同一条 `timeline.json` 同时驱动实时导览、60fps 视频录制与程序化音效 |
| **`tests/` + `scripts/verify-gpu.mjs`** | Node 机械/间隙/UV0/PBR/反向故障注入单测 + 硬件 GPU 12 机位/节拍拼图/`0.2s` 转场抽帧 + 20fps GIF / 60fps MP4（可选 `sfx/` 音效） | 展示验收拒 SwiftShader；RL 评测模式自动切入 CPU-only 零信任 Scene 独立核验 |

---

## 二、 十条工程红线（违反任一条即阻断交付）

1. **参考图驱动，绝不凭空臆造（Reference-First Design）**
   - 动工前必须先备齐真实参考资料（剖视图/工程图/实拍照片或原创生成的 Hero + Macro 概念参考图），逐帧对照比例、配色分区与机械细节；凭一句话凭空捏出的机构必然沦为塑料玩具。
2. **纯数学单一真源与真实物理尺度（One Pure-Math Source of Truth）**
   - 统一毫米尺度（`1 unit = 1 mm`，按模型尺度设相机 `near/far`）。先写零 Three.js 依赖的 `kin.js` 并手工验算关键几何关系（如齿数 × 模数 = 分度圆直径、半周长 = 齿条行程），**禁止手工关键帧假动画**。
3. **细粒度可制造 BOM 与反简模工艺红线（150–950+ 独立零件实例）**
   - 拆解至真实可拆最小功能件（骨架/内骨护甲/执行器/配气点火燃油附件/传动同步器拨叉/冷却散热管路/轴承/销轴/卡簧/紧固件），每件具备完整工程元数据（料号、中英名、子总成、材质、包络尺寸 `mm`、质量 `g`、配合类型、`blockedBy`、全局与单部件爆炸向量）。
   - **严禁为省事偷工简模**：禁止平板方盒变速箱壳、禁止切角白方砖羊角立柱、禁止光圆筒无附件轮系/点火线圈/油轨的发动机、禁止空前舱无散热器/无油箱/无制动液压与电气总成；旗舰复杂整机须采用「**两阶段精雕**（先精雕核心机械与内部系统过微距验收，再集成外覆盖件与整车爆炸）」防止单轮上下文稀释。
4. **全局零穿模、物理零悬浮与斜面法向基准（Zero Overlap, Zero Floating & Surface-Normal Datum）**
   - **装配态非配合件空间零重合**：母体有销轴/螺钉穿过时必须建真实通孔或开口耳叉，严禁实心硬插；全零件对（All-Pairs）网格侵入审计必须满足非插接件零空间重合。
   - **装配态全局物理单连通零悬浮**：每一件零件必须与支撑父件/支架真实贴合接触（表面最小距离 `≤ 1.5 mm`），全机从接地点（`y = 0`）出发构成唯一单连通物理图（`floatingParts === 0`），严禁任何悬空饰片、孤立支架或隔空浮件。
   - **斜面法向基准装配**：斜面/曲壳安装件严禁按世界轴硬放，必须由母体实际网格顶点探针 + 面法向正交基定位，旋转件配止推垫圈显式间隙，管线/肌腱 $C^1$ 切向进出平齐护套；发现穿模或悬浮必须**改尺寸链参数根治，绝不用藏镜头掩盖**（见 [references/datum-mates-and-interference.md](references/datum-mates-and-interference.md)）。
5. **1-DOF 销轴铁律、正交串联叉架与领域物理法则**
   - 一根圆柱销轴严格对应 1-DOF 单标量旋转（Twist-Swing 偏摆 `< 1e-5 rad`），严禁对单轴铰链调三维 `lookAt`/`makeBasis`；2-DOF 必须建正交串联过渡叉架；四连杆/滑块曲柄必须用零 NaN 解析公式求解。
   - 涉及车辆与航空器时必须严格执行 [references/vehicles-and-aircraft-physics.md](references/vehicles-and-aircraft-physics.md)（解析滑块曲柄、1:2 凸轮、**卡钳绝不随轮转**、正阿克曼满舵零穿轮眉、双叉臂闭合、通贯翼盒、涡扇静子不动、旋翼倾斜盘上下环分离）。
6. **整机 5 级爆炸 + 单部件独立爆炸 + 全轨迹无穿模 + DAG 断链因果**
   - 严禁球面径向乱飞；采用 5 级沿孔轴抽出 + 3D 虚线 Smart Explode Lines + BOM 平铺台。
   - **爆炸路径全程无穿模硬门禁（Explode-Sweep Gate）**：无论是整机 5 级爆炸还是全部单部件独立爆炸，在 `t ∈ {0.10, 0.20, 0.35, 0.50, 0.65, 0.80, 0.90, 1.00}` 全轨迹采样中：**终态 `t = 1.0` 所有零件 100% 零空间重合（保留清晰间隔）**；**过程态除已声明同轴插接副沿孔轴退出的插接段外，任意两件非插接零件全程零互穿**！
   - **每个核心子总成必须支持「单独取出居中做专属爆炸视图」（`setStandaloneExplode`）**，并在独立取出态下继续支持剖切、DAG 逐件拆装与内部运动预览。
   - `blockedBy` 拓扑严格无环可 100% 拆完并带全息虚影（Ghost Socket）逆序复原；拆掉上游传动件后，运动仿真中下游必须**真实停转冻结**（见 [references/explode-dag-and-workbench.md](references/explode-dag-and-workbench.md)）。
7. **实时 2D 工程仪表、玻璃透视追踪与 Auto-Tour 双模式交互**
   - 实时工作台须提供由 `kin.js` 驱动的**核心实时读数、动态 2D 工程曲线/原理图、引线标注与极限参数试错滑块**；支持**玻璃透视追踪（Glass-Liner Cutaway）**（单一强调色高亮正在做功的部件）与**紧固件免剖切 45° 斜纹硬剖面**；默认展示态可配 **Auto-Tour 虚拟游标**（交互瞬间交权、25s 无操作恢复），按 `C` 切换三栏 SolidWorks CAD 工作台 + 工程正交四视口。
8. **故障注入式机械验证门禁（Fault-Injection / Controlled Negatives）**
   - 单元测试不能只跑正向全绿，必须自带**反向故障注入用例**（人为注入非法 Swing、卡钳/静子随转、正弦假活塞、连杆断裂、错速比、平移销轴、NaN），断言诊断器**必然拦截报红**（见 [templates/verify-mechanics.test.mjs](templates/verify-mechanics.test.mjs)）。
9. **六通道 `procedural-pbr`、Metric UV0 与性能/体积门禁**
   - 核心材质对照参考图反拟合 6 通道 PBR 并通过逐字节离线源码重建单测；全机所有物理三角形必须通过 Metric UV0 有限非退化断言（[templates/check-metric-uv.mjs](templates/check-metric-uv.mjs)）。
   - 启动前并行预热全部 Shader（`warmShaders`），内置核显自适应降档梯队；离线全包单 HTML `< 10 MB`（零外链、字体子集内嵌），公网传播轻页版外置重资产保持 HTML `< 1 MB`。
10. **逐帧视觉审计、实机 GPU 验收与带声录片闭环**
    - 展示交付必须在真实硬件 GPU 下通过 12 机位高清实拍（含微距掠射与单部件独立爆炸）、节拍拼图（`--stills beats`）与转场 `0.2s` 抽帧审查，并导出 20fps 高清闭环 GIF 或 60fps H.264 MP4（可选同时间轴 `-14 LUFS` 程序化音效）；RL 评测交付则切换至 CPU-only SwiftShader 零信任 Scene 独立核验（见 [references/pbr-uv-and-visual-gate.md](references/pbr-uv-and-visual-gate.md)）。

---

## 三、 七步标准构建工作流

| 阶段 | 核心产出 | 必过门禁 |
| :--- | :--- | :--- |
| **Step 1：参考锚定与参数验算** | 收集或生成 Hero + Macro 概念参考图；确定真实毫米尺寸链与关键传动比手工校核 | 配色分区、运动输入与可拆边界明确 |
| **Step 2：纯数学真源层（`src/kin.js`）** | 零 Three.js 解析运动学（1-DOF / 双圆 / 滑块曲柄 / 阿克曼 / 速比）+ 实时工程图表数据导出 | Node 千组姿态采样零 NaN、零死点、全限位合法 |
| **Step 3：参数化 BOM 与 6 通道 PBR** | 150–550+ 硬表面零件几何工厂、斜面顶点探针基准、DAG 与 5 级/单部件爆炸向量；`procedural-pbr` 6 通道反拟合 | DAG 100% 无环可逆；36 通道材质离线重建与全量 Metric UV0 100% 通过 |
| **Step 4：实时仪表、玻璃剖切与 CAD 双模式** | 实验室模式（2D 曲线/原理图 + 玻璃透视 + Auto-Tour + 8 部件独立取出）↔ `C` 键三栏 CAD 工作台（四视口/免剖切/DAG 虚影） | Shader 预热无卡顿；核显降档可用；`window.__CAD_APP__` 完备 |
| **Step 5：全量物理与故障注入单测** | `npm test` 覆盖正向全行程 + 静动态零穿模 + 断链因果 + 10 项反向故障注入 + 离线体积/外链检查 | `npm test` 100% 全绿，故障注入 100% 拦截 |
| **Step 6：实机 GPU 12 机位与转场逐帧审计** | `verify-gpu.mjs` 采集 12 诊断图 + `beats` 节拍拼图 + 关键转场 `0.2s` 抽帧；人工/视觉逐图排错并用参数根治 | 真 GPU 渲染器确认；微距/单部件爆炸/剖面/转场零穿模、零跳变、零缺字 |
| **Step 7：离线单文件与高清动图/带声视频交付** | 打包零外链 `dist/index.html`；由纯 `render(t)` 确定性录制 20fps 高清闭环 GIF 或 60fps MP4（可选 `sfx/` 程序化音效） | 首尾像素闭环；总览 Contact Sheet 复核通过 |

---

## 四、 专项参考文档与可复用模板索引

### 专项规范（`references/`）
- **[references/datum-mates-and-interference.md](references/datum-mates-and-interference.md)** — Mate 配合、斜面顶点探针 + 面法向正交基、止推公差栈、$C^1$ 切向走线与静动态干涉门禁
- **[references/kinematics-and-1dof-law.md](references/kinematics-and-1dof-law.md)** — 零 Three.js `kin.js` 真源规范、1-DOF 销轴铁律、正交串联叉架、矢状面 2D IK、双圆求交、断链因果与多刚体交互
- **[references/vehicles-and-aircraft-physics.md](references/vehicles-and-aircraft-physics.md)** — 地面车辆（滑块曲柄/1:2 凸轮/卡钳静止/阿克曼/双叉臂）与航空器/旋翼机（翼盒/操纵面/涡扇静子/倾斜盘/起落架）物理铁律
- **[references/explode-dag-and-workbench.md](references/explode-dag-and-workbench.md)** — 5 级爆炸、单部件独立取出专属爆炸、DAG 虚影拼装、实时 2D 仪表与引线标注、玻璃透视追踪、Auto-Tour 游标、四视口/免剖切与 `__CAD_APP__` 契约
- **[references/pbr-uv-and-visual-gate.md](references/pbr-uv-and-visual-gate.md)** — `procedural-pbr` 六通道反拟合、Metric UV0、浅/深双棚美学、Shader 预热与核显降档、Three.js 6 大避坑铁律、12 机位/节拍/0.2s 转场审计、60fps 带声录片与 RL CPU-only 双验收轨
- **[references/domain-blueprints.md](references/domain-blueprints.md)** — 跑车（APEX-V12 GT）/ 灵巧手 / 卡口机械臂 / 直升机旋翼 / 钟表与高传播经典机构蓝图库

### 可复用验证与验收模板（`templates/`）
- **[templates/verify-mechanics.test.mjs](templates/verify-mechanics.test.mjs)** — Twist-Swing 1-DOF 纯度、销轴共线、四连杆误差、可逆 DAG 与反向故障注入自检模板
- **[templates/check-metric-uv.mjs](templates/check-metric-uv.mjs)** — 全三角形 Metric UV0 扫描、母体斜面顶点探针 `probeHostSurfaceOffset` 与统一公制三平面 UV0 生成器
- **[templates/verify-gpu.mjs](templates/verify-gpu.mjs)** — 硬件 GPU 无头 Playwright 验收模板（拒 SwiftShader、`__CAD_APP__` 断言、多机位截图与确定性帧序列采集）
