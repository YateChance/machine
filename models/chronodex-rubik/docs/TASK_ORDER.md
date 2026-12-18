# 工单：CHRONO-DEX V5 — 全新陶瓷白与枪灰钛外骨骼构型「单手拼三阶魔方五指灵巧手」SolidWorks 级三维拆装、严格单轴（1-DOF）运动学与 `procedural-pbr-v2.1.0` 六通道写实渲染工作台

## 1. 核心设计总纲与多模态视觉参考

请首先仔细观察已挂载的 2 张全新生成的工业摄影概念参考图：
- `refs/chronodex_rubik_hero_ref.jpg`（全景台架单手拧三阶魔方参考图）
- `refs/chronodex_rubik_macro_ref.jpg`（微距正交十字指根鞍座、单轴销钉连杆与魔方接触特写参考图）

本项目必须同时达成以下四大核心目标：
1. **全新工业设计风格与配色（彻底告别前作紫橙圆筒护套与全黑塑料手指！）**：
   - **配色与材质体系**：**丝缎极地陶瓷白（Ceramic Arctic-White）** 航空倒角背甲护板（M1.6 梅花螺钉固定，可逐片拆卸！） + **深枪灰拉丝钛合金（Gunmetal Brushed Titanium）** 镂空指骨骨架与八角外骨骼前臂纵梁 + **祖母绿青阳极氧化铝（Emerald-Teal Anodized `#0E8A7D`）** 正交双销十字指根鞍座（U-Yoke）、导索滑轮与直线丝杠滑台 + **香槟磷青铜（Phosphor-Bronze Gold）** 法兰轴套、腕部差动锥齿轮、滚珠螺母与金色凯夫拉编织肌腱索 + **碳岩黑竞速三阶魔方核芯配高饱和六色微凹贴片**！
   - **全新前臂与掌指机械构型**：将传统的封闭圆筒鼓轮升级为 **「开放式八角外骨骼线性滚珠丝杠-肌腱张紧驱动舱（Open-Frame Octagonal Linear-Screw Tendon Forearm Bay）」** —— 透过八角骨架与可拆陶瓷白护板，清晰可见内部环绕布置的 **6 路微型不锈钢滚珠丝杠 + 祖母绿青阳极氧化直线滑台 + 磷青铜螺母 + 12 枚前导索滑轮**；当任意手指屈曲拨动魔方时，对应丝杠真实自转、滑台沿导轨直线往复拉动金色肌腱索！
2. **地道流畅的「单手盘拧与复原 27 块三阶魔方」写实步态仿真**：
   - 真 27 块（中心六轴十字轴芯 Spider + 6 弹簧中心块 + 12 棱块 + 8 角块）`SO(3)` 精确四元数层旋转与整块魔方掌内换面翻滚（支持 `U, U', R, R', F, F', L, L', D, D'` 层转与 `X, Y, Z` 掌内翻面，以及**「自动打乱 + 单手逆序完整复原回六面同色」循环演示**！）；
   - 每一拍魔方层转或翻面均由五指真实物理接触步态驱动（托举指贴合稳定下两层 + 拨层指预抬定位→贴合角块棱边→屈曲推动该层 9 块同步转过 `90°`→回位，严禁魔方悬空自转而手指不动，严禁手指穿入魔方内部！）。
3. **100% 严守精密机械单轴自由度铁律（Strict 1-DOF Mechanical Invariant — 零非主轴转动！）**：
   - **1 根物理圆柱销 = 1 个独立 `Object3D` 单一标量轴旋转节点**！
   - 每根手指基部必须做出**几何上一目了然的祖母绿青阳极氧化「正交双销十字 U 型鞍座（Orthogonal 2-Pin Universal U-Yoke）」**：后端竖向 `Y` 销孔与掌架铰接（唯一合法运动：`rotation.set(0, psi_abd, 0)` 侧摆外展），前端横向双耳叉口 `Z` 销孔承载近节指骨 `MCP` 横销；其下严格父子嵌套串联 `MCP [Z] -> PIP [Z] -> DIP [Z]`（唯一合法运动：`rotation.set(0, 0, theta)`），侧置平面耦合四连杆与中线滑轮肌腱严格共处于同一指矢状面（`XY` 平面）内！
   - 拇指具备完整 **5-DOF 正交串联对掌链**（斜置固定大鱼际基座 + 串联单轴鞍座与指节销），小指掌骨侧具备 **1-DOF `45°` 斜置掌弓内拢铰链（`LFJ5` Metacarpal Arch Hinge）** 以真实拢住魔方底角！
   - **全面禁用**在任何关节、指骨或连杆上调用三维 `lookAt` / `setFromUnitVectors` / `makeBasis`！全动作库采样（`>= 1,000` 姿态）下，所有单轴节点 Twist-Swing 越轴转角 `maxOffAxisJointAngle_rad < 1e-6`，**全部实体销轴网格轴线与父耳孔轴线**的世界共线性误差 `maxPinAxisMisalignment_rad < 1e-6`，每根手指 `[MCP, PIP, DIP, Tip]` 四点共面残差 `< 1e-4 mm`！
4. **全套 6 通道 `procedural-pbr-v2.1.0` 逆向材质拟合与 SolidWorks 级 350+ 件拆装工作台**：
   - 基于两张新参考图用 `$PBR_ROOT/src/cli.ts` 拟合、烘焙、校验并内嵌 6 套全新材质包，单文件离线 `dist/index.html <= 10 MB`，同时产出 11 张 `1920×1080` GPU 实拍图与 **120 帧 `20 fps` 高清流畅单手拧魔方循环 GIF（`captures/chronodex_rubik_demo.gif`）**！

> **环境与边界说明**：
> - 本项目所有文件读写**严格限制在 `/root/autodl-tmp/chronodex-rubik-cad-codex` 目录内**，严禁修改任何外部目录或回显任何 API 密钥。
> - `refs/` 下已预置离线字体 `han.woff2`、`inter.woff2`、`technical.woff2`（及 `OFL.txt`），`scripts/env.sh` 已配好 `PBR_ROOT`、`PBR_BROWSER` 与 Vulkan EGL ICD。可只读参考 `/root/autodl-tmp/helios-arm-cad-codex/scripts/browser.mjs` 的无头 GPU 启动封装，但所有业务几何、机构与材质必须在当前项目内全新实现。

---

## 2. 十组子总成与 350+ 细粒度零件 BOM 架构（`1 unit = 1 mm`）

全机独立可拾取实体零件实例总数须 **`>= 350` 件（涵盖 `>= 38` 种高精度参数化 CAD 几何料号，拒绝粗模！）**：

1. **`SUB:lab_pedestal` — 光学多孔面包板与航空立柱安装座（约 22 件，高度还原 `chronodex_rubik_hero_ref.jpg` 左下角特征！）**：
   - 带规则阵列沉头螺纹孔的**拉丝不锈钢光学实验台板（Optical Breadboard Base）** + 左侧 L 型厚板机加工安装立柱、黑色阳极氧化方形转接法兰、内六角锁紧螺栓及后出编织护套电缆；实验室纯净模式下背景使用从 `refs/chronodex_rubik_hero_ref.jpg` 上方空景提取并等比虚化的洁净光学实验室背景。
2. **`SUB:octa_forearm_bay` — 开放式八角外骨骼线性丝杠-肌腱驱动舱（约 72 件，高度还原 `chronodex_rubik_hero_ref.jpg` 前臂构型！）**：
   - 前/后枪灰钛八角隔框 + **框边镶嵌丝缎极地陶瓷白镂空长窗外框护板（配微型沉头螺钉，爆炸与拆装时沿径向分层退开！）**；
   - 开放式长窗内清晰外露环绕布置的 **6 套微型滚珠丝杠线性肌腱张紧器**：不锈钢螺旋滚珠丝杠（`1-DOF` 自转）、双光轴直线导杆、机加工直线轴承滑块（`1-DOF` 直线往复移动）、**前后端大直径祖母绿青阳极氧化导索轮盘与分度滑轮**（`1-DOF` 自转），以及紧绷穿行的**香槟金凯夫拉编织肌腱索**！
3. **`SUB:wrist_gimbal` — 外露磷青铜四伞齿双轴正交万向节手腕（约 30 件，高度还原 `chronodex_rubik_macro_ref.jpg` 左侧手腕特写！）**：
   - 枪灰钛双耳外叉架（第一级 `wristPitch` 严格绕 `Z` 销轴 `1-DOF` 转动，`±18°`）+ 十字万向中心轴芯 + 内回转偏航叉座（第二级 `wristYaw` 严格绕正交 `Y` 销轴 `1-DOF` 转动，`±20°`），**叉腔内清晰外露正交啮合的 4 枚香槟磷青铜精密锥齿轮（Bevel Gear Differential Cluster）**、4 颗带卡簧法兰滚珠轴承与实心不锈钢主销轴！
4. **`SUB:palm_arch_chassis` — 三角桁架镂空掌弓机匣、`CHRONO-DEX V5` 铭牌与 `LFJ5` 斜置掌骨铰链（约 32 件，还原 `hero_ref` 掌心朝上托举姿态！）**：
   - **掌心朝向侧上方稳固托举三阶魔方**（与 `chronodex_rubik_hero_ref.jpg` 构图一致！）：深枪灰拉丝钛三角桁架镂空掌框（侧面弧形鱼际环带刻有 `CHRONO-DEX V5` 标识，镂空窗内可见内部微型拉杆与传感 PCB）、掌背与侧缘可拆陶瓷白倒角护甲板、小指根部 **`LFJ5` 45° 斜置单轴掌弓内拢铰链座（`1-DOF`）**！
5. **`SUB:finger_thumb` — 5-DOF 正交串联大鱼际对掌拇指总成（约 36 件）**：
   - 斜置固定大鱼际 CMC 安装座 → 第一级 `THJ5` 对掌回转单轴座（`1-DOF`） → 第二级祖母绿青正交 U 型外展鞍座 `THJ4`（`1-DOF`） → 近节 `MCP`（`1-DOF [Z]`） → 中节 `PIP`（`1-DOF [Z]`） → 远节 `DIP`（`1-DOF [Z]`）；每节均含深枪灰钛双耳镂空指骨、可拆陶瓷白倒角背甲、磷青铜法兰衬套、实心不锈钢圆柱销、法兰微型轴承、E 型卡簧、侧置平面四连杆、导索滑轮、金色肌腱索与炭灰微凹弹性体触觉指尖头！
6–9. **`SUB:finger_index / middle / ring / pinky` — 四组 4-DOF 正交双销十字鞍座手指总成（4 × 约 34 件 = 约 136 件）**：
   - 每根手指均具备几何结构自洽的 **祖母绿青阳极氧化正交双销 U 型鞍座（后端 `Y` 向外展销轴 $\perp$ 前端双耳 `Z` 向 `MCP` 屈曲销轴）** + 嵌套串联 `MCP -> PIP -> DIP` 横向单轴销接指骨（枪灰钛骨架 + 陶瓷白倒角背甲 + 磷青铜法兰轴套 + 实心钢销 + 微型轴承 + E 型卡簧 + **共面侧置 `PIP-DIP` 耦合四连杆** + 滑轮与圆弧包络金色肌腱 + 炭灰氟橡胶触觉指肚）！
   - `ring` 与 `pinky`（尤其 `pinky` 挂载于 `LFJ5` 斜置掌弓铰链座上）在托举魔方时自然内收形成稳固掌窝包络！
10. **`SUB:rubiks_speedcube` — 真 27 块竞速三阶魔方总成（约 33+ 件，含中心十字轴芯、6 弹簧中心盖、6 中心块、12 棱块、8 角块）**：
    - 碳岩黑圆角竞速防粘块体 + 54 片微凹镶嵌高辨识度标准 WCA 六色贴片（顶白、底黄、前绿、后蓝、右红、左橙），既可在运动模式下被五指单手拨层拧转与掌内翻面复原，也可在爆炸/拆装模式下沿三轴炸开露出内部六轴十字轴芯与中心预紧弹簧！

---

## 3. 核心交互体验（单手盘魔方自动打乱复原 + SolidWorks 六大工程视图）

1. **单手拧魔方运动仿真（Motion Study — 开屏默认进入纯净实验室视角自动循环演示！）**：
   - **完整「单手打乱 + 掌内翻面 + 单手逐步复原回六面同色」循环剧本**：编排一段包含多方向层转（如 `U`, `R`, `F'`, `U'`）与掌内整颗魔方 `90°` 换面翻滚（In-Hand Tumble），再精确逆序单手拨回六面完全还原态的无缝循环（周期约 16–20 秒，`seek(t ∈ [0,1])` 确定性可寻址！）；
   - **手动交互魔方指令台**：支持在界面点击或按键触发 `U, U', R, R', F, F', L, L', D, D'` 单步五指真实拨层、`X / Y / Z 掌内翻面`、`随机打乱`、`单手自动复原`、`五指波浪巡检`、`精密对捏`、`零位标定`，以及手动微调各指屈曲/外展与手腕俯仰/偏航滑块；
   - **真实断链因果反馈**：在拆装模式下拆掉食指/拇指的销轴、四连杆或对应前臂丝杠滑台后，切回运动仿真时该指失去驱动力、对应层拨转被真实阻断并弹出断链诊断提示，回装后立即恢复！
2. **SolidWorks 级三栏 CAD 工作台（按 `C` 或顶部按钮与纯净实验室模式无缝切换，`H` 键隐藏实验室浮层）**：
   - **装配检视**：左侧 350+ 件中英文特征树（搜索、显隐、独显、半透明透视、聚焦）+ 视口引线标注 + 右侧带实时 3D 零件缩略图的属性公差与前置锁紧件卡；
   - **静止 5 级孔轴向爆炸视图**：支持全机爆炸、单子总成局部爆炸（如单独炸开「八角前臂线性丝杠舱」、「食指四连杆总成」或「27 块三阶魔方十字轴芯」）、正交轴向爆炸轨迹虚线与 BOM 全零件平铺台；
   - **无环 DAG 逐件拆装**：前置件锁止提示、一键按序拆前置件、底部/侧方检修零件托盘与青色全息回装虚影；
   - **45° 斜纹封口实时剖面（紧固件/轴承/销轴/丝杠/齿轮/弹簧免剖切）** + **单画布第三角法正交三视图（带毫米尺寸线）与等轴测四视口**。

---

## 4. `procedural-pbr-v2.1.0` 六套全新材质逆向拟合规范（必做）

调用 `$PBR_ROOT/src/cli.ts`（使用 Node 24+ 或 tsx，执行 `init -> fit -> bake --size 512 -> preview --suite game -> verify -> bundle --check-rebuild`），基于 `refs/chronodex_rubik_hero_ref.jpg` 与 `refs/chronodex_rubik_macro_ref.jpg` 采样拟合、验证并交付以下 **6 套全新材质包**至 `pbr/shipped/<id>/`（全部 `qa.json` 必须 `technical: "pass", issues: []`，无损内嵌进单文件 HTML）：
1. `ceramic_arctic_white`：丝缎极地陶瓷白航空倒角护甲板（细腻微珠陶瓷哑光丝缎感、CNC 倒角微高光与极轻微装配擦痕，`roughness: 0.24–0.42, metallic: 0.04–0.12`）；
2. `gunmetal_brushed_titanium`：深枪灰拉丝钛合金镂空指骨与八角前臂梁（定向细拉丝金属微槽法线与硬质 PVD 枪灰金属光泽，`metallic: 0.86–0.96, roughness: 0.28–0.44`）；
3. `emerald_teal_anodized`：祖母绿青硬质阳极氧化 7075-T6 铝合金正交十字鞍座、滑轮与直线滑台（CNC 精密走刀微纹与丝缎阳极氧化金属色泽，`metallic: 0.78–0.92, roughness: 0.22–0.38`）；
4. `phosphor_bronze_gold`：车削香槟磷青铜法兰轴套、差动锥齿与滚珠螺母（同心车削细刀纹与暖金青铜高金属度反射，`metallic: 0.90–0.98, roughness: 0.18–0.34`）；
5. `carbon_speedcube_core`：竞速三阶魔方碳岩黑防粘圆角塑胶核芯（细腻微磨砂防粘纹理与棱边柔光，`roughness: 0.34–0.52, metallic: 0.02–0.08`）；
6. `charcoal_viton_tactile`：深炭灰微凹点阵氟橡胶触觉指尖垫与掌心防滑垫（规则微凹防滑点阵法线/AO 与高阻尼哑光粗糙度 `0.68–0.86`）。

---

## 5. 机器硬门禁测试与 GPU 11 态实拍 + 高清流畅 20fps GIF 验收

1. **挂载完整 `window.__CAD_APP__`**（包含 `getBOMSummary()`, `getBOM()`, `runDiagnostics()`, `getState()`, `setMode()`, `setLabView(enabled, clean)`, `setCameraPreset()`, `setExplode()`, `setFlatLayCatalog()`, `disassemblePart()`, `reassemblePart()`, `disassembleStep()`, `reassembleStep()`, `disassembleAll()`, `assembleAll()`, `setSection()`, `triggerCubeMove()`, `seek(t)`, `play()`）。
2. **编写严密 Node 自动化测试套件（`tests/chronodex-mechanics.test.mjs` 与 `tests/chronodex-pbr.test.mjs`）**：
   - BOM 实例总数 `>= 350`、10 大子总成齐备、无环 DAG 100% 全拆与逆序全装；
   - **单轴机械逻辑与实体销轴硬门禁**：遍历全部魔方层转/翻面序列与循环采样（`>= 1,000` 个姿态），断言：
     - 所有 1-DOF 关节节点的 Twist-Swing 非主轴转角 `maxOffAxisJointAngle_rad < 1e-6`；
     - **全部实体销轴网格（`>= 30` 根实心销钉）与其对应父耳孔轴线**的世界叉乘偏斜 `maxPinAxisMisalignment_rad < 1e-6`（并包含**故障注入反例测试**：故意偏转/平移单根销轴网格或注入非主轴 swing 时诊断必须报错检出！）；
     - 全部侧置四连杆与前臂线性丝杠滑台闭合误差 `maxLinkagePinError_mm < 0.01`；
     - 每根手指 `[MCP, PIP, DIP, Tip]` 四个世界铰点严格共面（混合积共面误差 `< 1e-4 mm`），`jointLimitViolations === 0`（严禁 PIP/DIP `< 0` 反向过伸）；
   - **魔方群论代数守恒与防穿模门禁**：连续执行 `[R, U, R', U'] × 6` 后 27 块坐标与四元数 100% 精确回到六面还原态；手指触觉垫与魔方包络在拨层与翻面中无深度穿模；拆下食指关键销钉后触发断链阻断对应拨层；
   - **PBR 门禁**：6 套 `pbr/shipped/<id>/qa.json` 均为 `technical: "pass", issues: []`，源码可重建校验通过，全网格公制 `UV0` 零退化。
3. **运行 `npm run build` 产出零外链 `dist/index.html <= 10 MB`，运行 `npm run verify:gpu` 在 NVIDIA Vulkan GPU 上实拍 11 张 `1920×1080` PNG + 1 支高清流畅 `20 fps` 循环动图 `captures/chronodex_rubik_demo.gif`（至少 80–100 帧，`960×540` 或 `1024×576`，`20 fps` 调色板抖动优化，完整展现单手拨层拧转 + 掌内翻面 + 复原动作！）**：
   - `01_lab_clean_rubik_hero.png`：纯净实验室全景（八角外骨骼线性丝杠前臂、正交万向腕、陶瓷白+枪灰钛+祖母绿青鞍座五指手单手托举三阶魔方）
   - `02_rubik_twist_mid_turn.png`：单手拨层半拧瞬间（顶层或右层正处于 `42°–48°` 半转态，食指指尖真实贴合角块推动、其余四指稳固托举下两层，各指节耳板与销轴严丝合缝平行共面）
   - `03_rubik_inhand_tumble.png`：掌内整颗魔方换面翻滚瞬间
   - `04_cad_workbench_assembled.png`：三栏 SolidWorks CAD 工程工作台全景（350+ 件特征树 + 引线标注 + 右侧三维零件缩略属性卡）
   - `05_exploded_stage3_half.png`：静止分级轴向爆炸 55%（陶瓷白护甲板径向退开露出八角丝杠舱，手指横向销轴沿耳孔抽出 + 正交爆炸轨迹线）
   - `06_exploded_full_100.png`：静止分级轴向爆炸 100%（含 27 块三阶魔方露出中心十字轴芯与弹簧）
   - `07_subassembly_local_explode.png`：单独局部爆炸「食指正交鞍座与四连杆总成」或「八角线性丝杠前臂舱」
   - `08_disassembly_tray_and_ghost.png`：DAG 逐件拆卸检修托盘与青色回装虚影
   - `09_section_cut_fasteners_intact.png`：45° 斜纹封口实时工程剖面（切开前臂护甲、万向腕、掌壳与魔方块体，内部滚珠丝杠、滑轮、法兰轴承、实心销轴与魔方十字轴芯弹簧完整免剖露出！）
   - `10_quad_orthographic_views.png`：单画布第三角法正交三视图 + 等轴测透视四视口（含毫米尺寸标注）
   - `11_pbr_macro_grazing_closeup.png`：微距掠射 PBR 特写（近摄祖母绿青正交双销 U 型鞍座、枪灰拉丝钛指骨、陶瓷白倒角背甲、磷青铜法兰轴套与魔方碳岩黑核芯/色片的六通道微观质感与严格共面咬合精度）
4. 导出 `docs/BOM.json`，亲自逐张复核全部 11 张实拍图与 `20 fps` GIF 动图（确认零外链、零报错、零越轴歪斜、零穿模），撰写详实的 `REPORT.md` 并执行 `git commit`。
