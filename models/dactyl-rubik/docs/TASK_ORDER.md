# 工单：DACTYL-HAND RUBIK — 单手拧三阶魔方灵巧手（前臂肌腱鼓轮构型）SolidWorks 级精细拆装与写实运动仿真工作台

## 1. 核心目标与多模态参考（必看已挂载的 4 张实拍抽帧图 `refs/f_001.png, f_003.png, f_006.png, f_009.png`）

请首先仔细观察已挂载的 4 张参考帧（`refs/f_001.png`、`refs/f_003.png`、`refs/f_006.png`、`refs/f_009.png`）：这是经典的 **OpenAI Dactyl / Shadow Dexterous Hand 水平前臂台架单手盘三阶魔方** 构型。
你需要在当前目录 `/root/autodl-tmp/dactyl-rubik-cad-codex` 纯代码构建一个**既高度还原参考动图的水平前臂肌腱鼓轮机械结构、黑银高反差工业写实质感与流畅自然的单手盘拧 27 块三阶魔方动态步态，又完整具备 SolidWorks 级 220+ 细粒度零件逐件拆装、逆向全息引导拼装、静止分级轴向爆炸视图、45° 免剖切工程断面与正交四视图**的旗舰级 WebGL2 单文件交互工作台。

> **重要提速提示**：
> - 本目录已预置离线中文字体子集 `refs/han.woff2`（及 `refs/OFL.txt`），可直接复制到 `src/ui/` 内嵌使用。
> - 无头 RTX 5090 GPU 浏览器启动参数可直接只读参考同级目录 `/root/autodl-tmp/dex-hand-cad-codex/scripts/browser.mjs`（关闭浏览器页面合成 `--disable-gpu-compositing` 搭配 Vulkan 已实测在 RTX 5090 上零丢上下文稳定渲染百万面！严禁修改其他项目目录，仅在 `/root/autodl-tmp/dactyl-rubik-cad-codex` 内读写）。

---

## 2. 必须精准还原的机械构型与视觉特征（对照 `refs/f_*.png`）

1. **水平实验室台架与前臂肌腱鼓轮总成（Horizontal Lab Bulkhead & Forearm Tendon Drum，`+X` 向右延伸至手掌）**：
   - **左侧台架基座（`SUB:lab_mount`）**：暖米白/浅象牙色机加工固定座块 + 底部 3 根自然悬垂弯曲的哑光黑波纹护套软管与立柱夹座；在「实验室写实视角（Lab Studio）」下背景呈现柔和虚化的 `80/20` 银色工业铝型材实验框架（T-Slot Extrusion Frame），在「CAD 工程视角」下可切换为纯净公制比例尺绘图背景。
   - **双段阳极氧化前臂圆筒（`SUB:forearm_drum`）**：
     - 后段圆筒护罩：**紫罗兰 → 暖琥珀橙 → 钢蓝热着色渐变阳极氧化铝筒**（用程序化渐变 CanvasTexture/DataTexture + 微磨砂划痕 roughness map 实现，绝不要单调纯色！），筒壁带菱形阵列散热圆孔、金色黄铜热熔嵌件（Brass Inserts）与沉头黑化螺钉。
     - 前段锁紧环圈：**高饱和安全橙色阳极氧化铝箍圈**，周向带黑色沉头内六角螺钉，前端开口套有 **三瓣式黑色橡胶防撞护圈（3-Lobed Molded Bumper）**；底部出线口穿出**自然悬垂的橙黑多股传感器排线束 + 醒目的蓝色微型接插件（Blue JST Micro-Connector）**弧线连接至手腕下方。
     - **鼓轮前腔放射状肌腱轮盘（Radial Tendon Spoke Fan）**：从前臂筒开口向内看，清晰可见内部深色齿圈滑轮架与 **20 根亮紫铜/橙色放射状张紧肌腱钢索**向中心万向节过线环汇聚（运动拧魔方时，对应手指驱动肌腱随拉力产生微幅张紧行程与光泽变化！）。
2. **镜面不锈钢双轴万向节手腕（`SUB:wrist_gimbal`，2-DOF Cardan Universal Wrist）**：
   - 位于前臂鼓轮开口中心，由镜面抛光 304 不锈钢外叉架、十字万向轴芯、内俯仰/偏航环、4 颗法兰腕轴承、轴销与黑色过渡法兰组成；单手盘魔方时手腕具备真实的微幅俯仰/偏航协同托举动作（`±10°`）。
3. **哑光黑 Shadow 掌壳与黑银高反差五指总成（`SUB:palm_chassis` + `SUB:finger_thumb/index/middle/ring/pinky`）**：
   - **掌壳**：哑光碳黑微磨砂掌骨壳体（掌心朝向侧上方托举魔方，与参考帧视角一致！），背侧脊桥整齐排列 **4 颗亮银色 M2 圆头内六角螺钉**，小指掌侧配拉丝钛灰加强侧板，**拇指 CMC 基座外侧嵌一枚明亮暖橙色发光状态指示灯（Emissive Orange LED + 金属灯圈）**。
   - **五指细粒度结构**：每根手指含外展鞍座（`J4` 侧摆自由度，使手指能像参考图一样分开卡住魔方边角！）、近节/中节/远节哑光黑镂空指骨、内部耦合四连杆/滑轮与橙铜肌腱索、**每个关节两侧极具辨识度的镜面亮银色圆形法兰轴承端盖与内六角中心轴销**、E 型卡簧，以及**哑光黑半球形高摩擦弹性体指尖触觉头**（带内部金色传感芯板）。
4. **真 27 块三阶魔方总成（`SUB:rubiks_cube`，亦可作为第 9 个可选检视/拆解子总成或独立操控标的物）**：
   - 由 **中心六轴十字轴芯（Core Spider + 弹簧中心盖）+ 26 个带圆角黑底塑胶块（6 中心块 + 12 棱块 + 8 角块 = 27 实体单元）+ 标准六色微凸贴片（白、黄、绿、蓝、红、橙，带圆角黑边缝隙）** 组成！

---

## 3. 核心交互功能（单手拧魔方写实运动 + SolidWorks 全功能精细拆装）

### A. 流畅真实的「单手拧魔方」分时步态运动仿真（Motion Study — 默认开屏即可直接观赏或一键切换！）
1. **真 3×3×3 层旋转代数（Exact Quaternion Slice Rebinding）**：
   - 支持 `U / U' / R / R' / F / F' / L / L' / D / D'` 任意层 `90°` 旋转与整块魔方掌内翻滚重定位（`Cube Roll X / Y / Z`），每次拧转将该层 9 个 `cubie` 挂载于旋转枢轴平滑插值，完成后写回离散网格坐标 `(ix, iy, iz) ∈ {-1,0,1}³` 与正交化四元数，连续拧转 100 步也绝不散架或漂移！
2. **五指分时接触步态（Choreographed Single-Handed Finger Gaiting — 严禁魔方悬空自转而手指不动！）**：
   - 每一拍魔方动作都由手指真实物理动作驱动：
     - **托举稳定指（Support Cradle）**：掌心 + 无名指/小指/中指贴合魔方底面与后侧面稳定下两层（含手腕万向节微倾配合）；
     - **拨层拧转指（Active Layer Flick / Pinch Twist）**：例如执行顶层/前层拧转时，**食指指尖先微抬退位（Pre-position）→ 贴住目标层角块棱边 → 屈曲拨动推动该 9 块层同步旋转 `90°`（或拇指+食指捏住两侧角块协同拧转，如 `f_003` 与 `f_009` 所示！）→ 到位后微松归位**；
     - **掌内翻面步态（In-Hand Cube Tumble / Re-grasp）**：如 `f_002 → f_004` 所示，拇指与四指交替松合将整颗魔方在掌窝内翻转 `90°` 换面，再继续拧下一层！
   - 提供控制项：
     - **自动连续单手盘魔方（Auto Single-Handed Scramble & Solve Loop）**：包含多步打乱 + 真实逆序单手复原回六面同色状态！
     - **手动单步指令盘（点击 `U`, `U'`, `R`, `R'`, `F`, `F'`, `掌内翻面`, `随机打乱`, `单手自动复原`）**：每点一下都由五指步态真实拨动完成！
     - **其余经典灵巧手测试预设**：`零位标定伸展`、`精密对捏`、`五指波浪巡检`。
     - **拆件断链因果反馈**：若在拆装模式拆掉了食指或拇指的销轴/连杆/肌腱，切回拧魔方模式时该指无法施力拨层，自动暂停该指负责的层拧转并在面板弹出工程断链诊断！

### B. SolidWorks 级 220+ 零件逐件拆装、静止爆炸视图、剖切与四视图
1. **细粒度 BOM（总可拾取零件实例 `>= 220` 件，差异化原型 `>= 32` 种）**：
   - 左侧 **FeatureManager 装配特征树** 清晰列出全部子总成（台架基座、前臂渐变鼓轮与 20 路放射肌腱、双轴万向节手腕、哑光黑掌壳与 PCB、拇/食/中/无名/小指总成、三阶魔方核心与块组），支持搜索、显隐、独显（Isolate）、半透明透视（X-Ray）。
2. **静止态 5 级轴向爆炸视图（Static Axial Exploded View）**：
   - 支持**「回基准零位后爆炸」**或**「定格当前持魔方姿态爆炸」**，支持**「整机全局爆炸」**、**「仅选中子总成局部爆炸（如单独炸开前臂肌腱鼓轮或单独炸开食指）」**、**3D 智能爆炸轨迹虚线**与**「BOM 全零件蓝图平铺陈列台」**。
   - 前臂鼓轮爆炸时：螺钉与三瓣橡胶防撞圈轴向退出 → 橙色锁紧箍圈与紫橙渐变穿孔外筒沿 `-X` 滑出 → 完整露出内部 20 路伺服线轮、放射状橙铜肌腱与双轴万向节十字轴承！
3. **前置依赖 DAG 逐件拆卸与全息虚影逆向拼装（Disassemble & Guided Reassemble）**：
   - 完整无环 `blockedBy` 锁止逻辑、一键按序拆解前置件、侧方蓝图检修零件托盘、青色全息虚影（Ghost Socket）+ 轴向插入箭头引导拼装。
4. **45° 斜纹工程剖面（紧固件/轴承/肌腱轴销免剖切）** + **单画布正交三视图与透视四视图（Quad-Viewport 带 `mm` 尺寸线）**。
5. **一键「纯净实验室实景全屏（Clean Lab Cinema View）」开关**：
   - 允许一键折叠左右 CAD 面板并切到与 `refs/f_001.png` 完全一致的微距侧前机位与明亮实验室铝型材背景，沉浸观赏媲美实拍视频的单手盘魔方动态；随时可切回完整三栏 SolidWorks CAD 工程工作台！

---

## 4. 自动化接口、测试与 RTX 5090 10 态实拍验收要求

1. 挂载完整 `window.__CAD_APP__`（兼容 `getBOMSummary()`、`setMode()`、`setRenderStyle()`、`setCleanLabView(bool)`、`setViewportLayout()`、`setExplode()`、`setFlatLayCatalog()`、`disassemblePart()`、`disassembleStep()`、`reassembleStep()`、`assembleAll()`、`setMotionPreset()`、`triggerCubeMove(moveStr)`、`stepSimulation(dt)`、`setSection()`、`runDiagnostics()`）。
2. 编写 `tests/dactyl-rubik.test.mjs`：
   - 校验 BOM 实例总数 `>= 220`、无环 DAG 100% 全拆与逆序全装；
   - 校验魔方连续执行序列（如 `R -> U -> R' -> U'` 重复 6 次 = 恒等变换！）后 27 块坐标与朝向 100% 精确回到六面还原态，无浮点漂移；
   - 校验全行程手指连杆/关节无 `NaN` 矩阵，且拆掉食指关键传动件后触发断链阻止 `U` 层拨转。
3. 编写 `scripts/build.mjs` 生成零外链单文件 `dist/index.html`（`<= 12 MB`）。
4. 编写 `scripts/verify-gpu.mjs` 在 RTX 5090 Vulkan 无头浏览器实拍并校验 **10 张 `1920x1080` 高清验收图** + `captures/verification-report.json`（确认 `errors: []`, `externalRequests: []`）：
   - `01_lab_clean_rubik_hero.png`：纯净全屏实验室写实视角（对标 `refs/f_001.png` 构图：左侧米白座与波纹管、紫橙渐变穿孔前臂鼓轮、橙铜放射肌腱、万向节手腕、底部蓝插头排线、黑手银轴承握持三阶魔方、浅景深铝型材背景）
   - `02_rubik_twist_mid_turn.png`：单手拧魔方中途瞬间（魔方某一 3×3 层正处于约 `38°–48°` 半拧转态，食指/拇指指尖真实贴合推动该层角块，对标 `refs/f_003.png` / `f_009.png`）
   - `03_rubik_inhand_tumble.png`：掌内换面翻滚瞬间（五指分步托举翻转整颗魔方，展示连续两帧不同魔方色面朝向）
   - `04_cad_workbench_assembled.png`：完整三栏 SolidWorks CAD 工作台视图（带边线金属着色 + 左侧 220+ 件装配树 + 引线标注 + 右侧属性器）
   - `05_exploded_forearm_and_hand_55.png`：静止分级轴向爆炸 55%（护圈螺钉退出、紫橙前臂外筒滑开露出内部 20 路肌腱轮盘，手指轴承销轴横向抽出 + 爆炸轨迹虚线）
   - `06_exploded_full_100.png`：静止分级轴向爆炸 100% 全展开
   - `07_subassembly_drum_or_finger_explode.png`：局部子总成单独爆炸对照
   - `08_disassembly_tray_and_ghost.png`：DAG 逐件拆装托盘与全息虚影引导拼装
   - `09_section_cut_drum_and_hand.png`：水平轴向工程剖面（切开紫橙前臂鼓轮与掌指外壳呈 45° 斜纹断面，内部肌腱线轮、万向节十字轴、法兰轴承与螺钉完整免剖露出）
   - `10_quad_orthographic_views.png`：工程正交三视图 + 透视四视口（带毫米尺寸线）
   - 若环境中有 `ffmpeg`，额外用连续 36 帧无头 GPU 采样合成一张实机单手拧魔方动图 `captures/dactyl_rubik_demo.gif`！

5. **自我视觉终检闭环**：生成截图后务必亲自读取检视 `captures/01_*.png`、`02_*.png`、`05_*.png`、`09_*.png` 等图片，与 `refs/f_001.png`、`refs/f_003.png` 逐项比对构图、材质质感、手指与魔方接触关系（严禁手指远离魔方隔空自转或严重穿入魔方块内部！），修正任何瑕疵后重新构建验收，最后提交 `git commit` 并写出 `REPORT.md`。
