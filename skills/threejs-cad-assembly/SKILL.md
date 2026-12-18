---
name: threejs-cad-assembly
description: 使用纯 Three.js（WebGL2 主力兼容单文件离线打包，支持 WebGPU 扩展）构建 SolidWorks / Onshape 级精密机械与结构件三维装配体工作台。涵盖：100+ 细粒度真实零件 BOM 拆解（拒绝整块粗模）、Socket/Mate 工程配合（零悬空零穿模）、静止态分级轴向爆炸视图（含智能爆炸轨迹线、子总成局部爆炸与零件平铺阵列）、基于前置依赖 DAG 的逐件交互拆卸与引导式逆向拼装、装配态真实闭环运动学/动力学仿真（四连杆/滑块曲柄/齿轮/肌腱滑轮联动及缺件断链因果反馈），以及正交三视图+透视四视口、局部剖切（支持紧固件免剖）与 FeatureManager 装配树 UI。适用于机器灵巧手、直升机旋翼/倾斜盘/涡轴发动机、航空涡扇、精密钟表及板式/榫卯家具拆装任务。
---

# threejs-cad-assembly — SolidWorks 级精密三维装配体、逐件拆装与机构运动学工作台

把每一个 Three.js 机械或结构产品当作**真实可制造、可逐件拆卸、可复原拼装、可在装配后做真实机构运动仿真（Motion Study）**的工程装配体来构建，严禁做成“几个粗糙几何块拼在一起按中心点往外乱飞”的伪爆炸图。

---

## 一、 七条工程红线（违反任一条即判定不合格）

1. **零件拆分必须极致细致（Granular Manufacturable BOM）**
   - 严禁把整根手指、整个发动机转子或整扇柜门建成单一 Mesh。必须拆分到**真实物理可拆卸的最小功能零件层**：
     - **结构骨架件**：主底盘/掌骨框架（带减重腔、轴承座孔、沉头螺孔）、法兰转接座、支耳支架；
     - **护盖与壳体**：背甲盖板、掌心护板、关节防尘罩、检修盖；
     - **执行器子总成**：微型无刷/空心杯电机筒、精密丝杠（Lead Screw）/输出齿轮、滑块螺母座（Carriage Nut）、电机固定夹块；
     - **传动机构件**：四连杆输入曲柄、耦合推拉连杆（Coupler Push-Rod）、摇杆（Rocker）、惰轮/导向滑轮（Idler Pulley）、PTFE 导向套管、动态包络肌腱钢索（Tendon Cable）；
     - **关节轴承与轴销**：带法兰微型滚珠轴承（内外圈+防尘盖层次，如 `MR52` / `MR74`）、精密定位销轴（Dowel/Clevis Pin）、E 型卡簧/轴用挡圈（Circlip/E-Clip）、扭簧/复位弹簧；
     - **紧固件与传感件**：`M1.6` / `M2` / `M3` 内六角圆柱头螺钉（带六角沉孔细节）、黄铜热熔螺母嵌件、硅胶指腹触觉传感器软垫与柔性采集基板。
   - 每个零件实例必须在注册表中拥有完整元数据：`instanceId`、`partNumber`、`nameZh`、`nameEn`、`subassemblyId`、`category`、`material`、`dimensions_mm`、`mass_g`、`mateType`、`parentInstanceId`。复杂机械单体（如五指灵巧手、直升机旋翼总成）可独立选取的零件实例总数须达到 **120+ 件**（涵盖 **25+ 种**差异化几何原型）。

2. **Mate 配合驱动，零悬空、零非法穿模（Zero Floating & Zero Illegal Clipping）**
   - 严禁拍脑袋手凑世界坐标。所有零件必须通过父子基准坐标系或显式 Socket/Mate（`Fastened`、`Concentric+Coincident`、`Revolute`、`Prismatic`、`FourBarPin`、`PulleyWrap`）装配。
   - 销轴必须穿过同轴的耳孔与轴承内圈；螺钉头必须落入沉孔台阶面；连杆两端孔心必须严格锁定在驱动销轴中心（全行程误差 `< 0.05 mm`）；贴合面保留 `0.15–0.40 mm` 工程工艺缝以消除共面闪烁并呈现锐利分件高光。

3. **严禁无脑球面径向爆炸，必须采用「分级轴向爆炸 + 智能爆炸轨迹线」**
   - 朴素 `dir = normalize(partPos - modelCenter)` 会导致螺钉斜穿壳体、销轴斜穿轴承座，属于严重工程错误。
   - **静止态爆炸视图（Static Axial Exploded View）** 必须遵循真实拆卸先后层级（`stage 1 → stage 5`），每件零件沿其**孔轴线/配合法向（`explodeAxisLocal`）**平滑抽出，并实时绘制连接零件基准点与母体安装孔的 **3D 虚线智能爆炸轨迹线（Smart Explode Lines）**：
     - `Stage 1 (0.00–0.20)`：外壳紧固螺钉沿螺孔轴向抽出 → 外护盖/装甲板沿法向掀开；
     - `Stage 2 (0.20–0.42)`：末端传感器垫/端盖分离 → 远节/中节/近节结构件沿运动学主轴梯次拉开（多指/多模块同步带适度扇形展开角防重叠）；
     - `Stage 3 (0.42–0.65)`：关节卡簧（E-Clip）沿卡槽法向退出 → 关节销轴与微型法兰轴承沿转轴横向抽出；
     - `Stage 4 (0.65–0.85)`：四连杆推拉杆、耦合摇杆、导向滑轮与复位弹簧沿避让轴线抬出；
     - `Stage 5 (0.85–1.00)`：内部微型线性执行器（电机筒、丝杠、滑块螺母）、腕部法兰与主骨架彻底分层展开。
   - 支持 **整机全局爆炸**、**选中子总成局部爆炸（Reuse Subassembly Explode）**（如仅爆炸食指或拇指总成，其余手指保持装配态对照）以及 **BOM 零件平铺陈列台（Flat-Lay Catalog）** 一键切换。

4. **基于前置依赖有向无环图（DAG）的逐件拆装与逆向引导拼装**
   - 每个零件声明 `blockedBy: [instanceId, ...]`（例如：未拆 `4× M2 背盖螺钉` 前不可拆 `掌背护盖`；未拆 `掌背护盖` 与 `连杆销卡簧` 前不可拆 `掌内线性执行器`）。
   - **拆卸交互（Disassemble）**：点击零件 → 若无前置阻挡，沿配合轴线抽出并整齐摆放到侧方**检修零件托盘（Inspection Parts Tray）**；若被阻挡，脉冲高亮阻挡件、提示工程解锁顺序，并提供**「一键按序拆解前置件并拆下此件」**与**「单步拆解下一步」**快捷操作。
   - **拼装交互（Guided Reassembly）**：在拆散或半拆散状态下，高亮当前满足父级已就位条件的可安装零件，在目标安装孔位显示**半透明全息引导虚影（Ghost Socket Target）+ 对齐引导线**，点击托盘零件或单步拼装按钮即可沿轴线精准滑入锁紧，直至整机复原。

5. **装配态真实闭环运动学与断链物理因果（SolidWorks Motion Study）**
   - **【铁律】机械运动副自由度与物理转轴严格一致（Strict Mechanical Joint DOF & Axis Law）**：
     - **一根物理销轴 = 严格单一旋转自由度（1-DOF Revolute Invariant）**：凡几何上建模为双耳叉架（Clevis Fork）+ 圆柱销轴（Dowel/Clevis Pin）+ 同轴轴承（Ball Bearing）的铰链（如手指 PIP / DIP 指间关节、MCP 屈曲销、连杆耳孔、舱门合页、起落架折撑），在运动学上**只能绕该物理销轴方向旋转单一标量角 $\theta \in [\theta_{\min}, \theta_{\max}]$**（例如局部 `Z` 轴销钉只允许 `rotation.set(0, 0, theta)`，其余两正交轴旋转分量必须恒为 `0`，轴向偏角误差 `< 1e-6 rad`），并严格受物理止挡限位约束（如指间关节严禁反向过伸折弯）。
     - **严禁在单轴铰链上使用三维任意朝向对齐**：**绝对禁止**对串联销轴构件直接调用三维 `lookAt()`、`Quaternion.setFromUnitVectors()` 或三维 `Matrix4.makeBasis()` 去硬凑空间目标点！否则会导致单自由度耳孔相对于销轴发生侧向掰扭（Yaw）或自旋滚转（Roll），在现实机械中属于直接掰断钢销的严重穿模违例。
     - **双/多自由度关节必须显式建出正交串联过渡叉架（Orthogonal Serial Yoke Decomposition）**：若某部位需要 2 个旋转自由度（如手指根部侧摆+屈曲、十字万向节手腕 Pitch+Yaw、直升机倾斜盘内外环），**严禁把两个轴的旋转叠加在同一个单销零件上**；必须在场景图中建立真实的中间过渡件（如 `J4 外展鞍座叉架` 或 `万向节十字轴芯`）：父级绕第一根物理销轴（如 `Y` 轴外展销）做 1-DOF 旋转，子级挂载于过渡件内部并绕与之正交的第二根物理销轴（如局部 `Z` 轴屈曲销）做 1-DOF 旋转；唯有真实建模为球头+球碗的**球铰/鱼眼轴承（Spherical / Rod-End Bearing）**才允许球面多轴旋转。
     - **空间目标点的平面投影解析逆运动学**：驱动串联单轴指链或机械臂追踪三维目标点时，必须**先由根部侧摆轴（`J4`）唯一确定该手指的物理矢状屈曲面（Sagittal Plane），再将目标点投影到该二维平面内求解纯平面单轴屈曲角 $(\theta_1, \theta_2, \theta_3)$**；平面外残差仅能由指腹球面接触半径、侧摆限位内微调或腕部/标的物姿态吸收，绝不允许污染下游单轴铰链！
   - **静止态 vs 运动态严格解耦切换**：
     - 切入「爆炸视图」时自动锁定/冻结当前机构姿态（支持**基准零位爆炸**与**当前定格姿态爆炸**两种选择）；
     - 切入「运动仿真（Motion Study）」时自动收拢爆炸偏移（`explode = 0`），由执行器输入参数实时驱动闭环运动学求解器。
   - **严禁伪动画**：四连杆/滑块曲柄必须在同一物理运动平面内用**精确解析双圆求交（Analytical Circle-Circle Intersection）**求解（详见 `references/kinematics-and-mates.md`），确保电机丝杠旋转 → 滑块螺母直线推进 → 主推杆带动近节屈曲 → 内部耦合连杆同步驱动中节与远节屈曲，且动态肌腱曲线实时紧贴各关节滑轮包络切线。
   - **拆装对运动的真实物理因果**：若用户在「逐件拆装」中拆除了某根手指的推杆销轴、耦合连杆或执行器，再进入「运动仿真」时，**已断链的下游关节必须真实失去传动响应**（电机空转或仅上游关节动作，UI 显示传动链断开诊断提示），而未拆零件的手指正常运动！

6. **SolidWorks / Onshape 工业级多视角与剖切工作台界面**
   - **左侧 FeatureManager 装配特征树**：按子总成分层折叠，显示零件图标、配合类型标签、在位/已拆状态徽章，支持搜索过滤、单件显隐（Hide/Show）、独显（Isolate）、半透明透视（X-Ray Ghost）。
   - **顶部 CommandManager 模式栏**：`装配检视` | `爆炸视图` | `逐件拆装/拼装` | `运动仿真` | `剖面视图` | `工程四视图`，以及渲染诊断切换（`工业 PBR` / `CAD 带边线着色 Shaded with Edges` / `X-Ray 传动透视` / `工程灰模 Clay`）。
   - **多视角呈现（Multi-View）**：右上角交互式方位盒/快捷正交视角（等轴测、正、背、左、右、俯、关节微距特写）+ **真单画布四视口分割（`setViewport` + `setScissor`：俯视/正视/右视 `OrthographicCamera` 带毫米比例尺网格 + 等轴测 `PerspectiveCamera`）**。
   - **工程剖面检视（Section View）**：支持 `X / Y / Z` 轴实时滑块剖切，并具备 SolidWorks 标志性的**「紧固件与销轴免剖切（Exclude Fasteners & Pins）」**开关，使剖开的壳体内部露出完整未切断的螺钉、轴承、丝杠与连杆！
   - **右侧 PropertyManager 属性与检视面板**：显示当前模式专属控制器 + 当前选中零件的详细工程卡片（料号、材质牌号、包络尺寸 `mm`、质量 `g`、配合约束、前置锁紧件列表）。

7. **真三维硬表面工艺与自动化验收接口（`window.__CAD_APP__`）**
   - 禁用粗糙 `BoxGeometry` 冒充机械件：轴承必须有内外圈与滚珠防尘槽（`LatheGeometry`），结构件必须有带孔轮廓拉伸与倒角（`ExtrudeGeometry` + `Shape.holes`），螺钉必须有圆柱头与内六角沉槽，表面叠加 `EdgesGeometry(geom, 28)`（配合轻微 `polygonOffset`）还原 SolidWorks 标志性的锐利技术棱线（Shaded with Edges）。
   - 必须暴露确定性自动化控制句柄 `window.__CAD_APP__`（接口契约见 `references/cad-workbench-multiview.md`），确保无头 GPU 浏览器测试脚本能逐项机器核验零件数、零 `NaN` 矩阵、四连杆孔心误差、DAG 拆装锁止与恢复、四视图渲染及帧率。

---

## 二、 标准构建工作流（专为 GPT-6.3 Astra 优化的五步法）

1. **Step 1 — 建立参数化工程 BOM 与尺寸链骨架（`src/spec/bom-schema.js`）**
   - 以真实物理毫米尺度建模（Three.js 世界单位建议 `1 unit = 1 mm` 或 `1 unit = 0.001 m` 全局统一，推荐在 CAD 台面场景中使用 `1 unit = 1 mm`，相机 `near = 1, far = 5000`，彻底消除毫米级螺钉的浮点精度抖动！）。
   - 先定义完整零件原型表、子总成层级树、每个配合铰点坐标、爆炸分级向量（`stage` + `axisLocal` + `distance_mm`）及拆卸前置依赖表 `blockedBy`。
2. **Step 2 — 编写参数化零件几何工厂与工业 PBR 材质库（`src/cad/parts-factory.js` & `materials.js`）**
   - 封装高复用 CAD 特征算子：带沉孔圆角板（`extrudedPlateWithHoles`）、双耳叉头连杆（`clevisLinkRod`）、中空减重指骨壳体（`hollowPhalanxHousing`）、微型法兰轴承（`flangedMicroBearing`）、精密丝杠与螺母（`leadScrewActuator`）、内六角螺钉与卡簧（`socketCapScrew` / `eClipRetainer`）。
   - 为每个 Mesh 生成配套的 `EdgesGeometry` 技术轮廓线子对象（可通过 UI 一键开关 `Shaded with Edges`）。
3. **Step 3 — 编写闭环运动学求解器与拆装/爆炸状态机（`src/kinematics/solver.js` & `src/assembly/state-machine.js`）**
   - 实现精确双圆求交四连杆/滑块曲柄求解器与动态肌腱滑轮包络曲线更新器；编写单元测试在全行程 `0%–100%` 采样 50 步，验证所有连杆两端销孔距离漂移 `< 0.01 mm` 且无 `NaN`。
   - 实现 `AssemblyStateMachine`：统一管理每件零件的 `installed / animating / tray` 状态、多级轴向爆炸插值、局部子总成爆炸掩码、Smart Explode Lines 几何更新与引导式拼装 Ghost Socket。
4. **Step 4 — 搭建 SolidWorks 级多视口渲染舞台与双侧工程面板（`src/viewport/` & `src/ui/`）**
   - 配置干净专业的工业 CAD 演播室光照（程序化 Studio Softbox PMREM 环境贴图 + 主辅轮廓三点柔和阴影光 + 毫米刻度抗反射工程检修台垫）。
   - 接入单视口/四视口渲染循环、局部剖切平面（含紧固件材质免剖分流）、射线拾取（高亮悬停边线 + 点击拆装/检视）与三栏式 SolidWorks 风格 UI。
5. **Step 5 — 离线单 HTML 打包与 GPU 多态机器验收（`scripts/build.mjs` & `scripts/verify-gpu.mjs`）**
   - 用 `esbuild` 打包零外链离线 `dist/index.html`；
   - 启动真实 GPU 无头 Chromium（拒绝 SwiftShader）自动遍历并截图取证：**① 完整装配等轴测（带边线 PBR）、② 静止分级爆炸视图（50% 与 100% 含轨迹线）、③ 子总成局部爆炸视图、④ 逐件拆卸至托盘与拼装虚影引导态、⑤ 装配态多种灵巧抓握运动姿态（捏取/握拳/对掌/断链测试）、⑥ 内部剖面检视（紧固件免剖）、⑦ 工程正交四视图**，全部机器断言零报错通过后方可交付。

---

## 三、 专项工程参考文档（按需查阅）

| 模块 | 参考路径 | 核心内容 |
| :--- | :--- | :--- |
| **闭环运动学与 Mate 求解** | [references/kinematics-and-mates.md](references/kinematics-and-mates.md) | 精确双圆求交四连杆/滑块曲柄公式、丝杠导程映射、滑轮包络动态肌腱曲线、断链因果传播 |
| **轴向爆炸图与 DAG 拆装状态机** | [references/explode-and-disassembly-dag.md](references/explode-and-disassembly-dag.md) | 5 级轴向爆炸插值、子总成局部爆炸、3D 虚线爆炸轨迹线、前置依赖 DAG 拆卸与虚影引导拼装 |
| **多视图正交投影、剖切与 CAD UI** | [references/cad-workbench-multiview.md](references/cad-workbench-multiview.md) | 四视口 `OrthographicCamera` 比例尺裁剪、紧固件免剖 Clipping、带边线着色与 `window.__CAD_APP__` 契约 |
| **机器灵巧手 140+ 零件参考规范** | [references/dexterous-hand-bom-spec.md](references/dexterous-hand-bom-spec.md) | 融合 Inspire RH56 / ORCA / Optimus 架构的五指灵巧手真实毫米尺寸链、6 路执行器、四连杆指骨与完整 BOM 表 |
