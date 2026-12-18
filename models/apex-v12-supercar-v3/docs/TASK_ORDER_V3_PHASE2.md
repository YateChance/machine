# 工程任务工单：APEX-V12 GT v3（阶段 2 — 车身内骨架 + 多功能座舱精雕 + 11 系统终版 16 机位与 20fps 高清动图交付）

## 0. 阶段 2 目标
阶段 1 已完成 **842+ 件**博物馆级核心机械与四大缺失系统（V12 232+ 件、7 速铸造加强筋 DCT 93+ 件、CNC 镂空羊角悬架 142+ 件、通风盘 6 活塞制动 92+ 件、冷却 62+ 件、中置油箱 31+ 件、液压电气 51+ 件、含防滚架与轮拱内衬的单体壳 68+ 件）并全部通过零豁免零穿模/零悬浮/100 步全轨迹无碰撞审计。

**阶段 2 只做 4 件高价值收官精雕，绝不破坏阶段 1 已验证的机械底座**：
1. **精雕 `src/parts/bodywork.js`（气动覆盖件 `aero_bodywork`，45 → 80+ 件）**：
   - 为**前蚌式机盖、左右剪刀门**补齐真实的**碳纤维内层加强骨架（Inner Skin Rib Frame）**、真实门锁扣机构与外露车门铰链耳座；
   - 为**前/后保险杠进气口**增加真实**蜂窝/横条进气格栅与导风风道框**；
   - 强化前后灯组外部透镜罩与尾灯内部精细导光条结构；
   - 保持冰川白流线外观高度贴合 `refs/apex_v12_hero_ref.jpg` 且与前舱散热器、轮拱内衬、剪刀门开合全行程严格零穿模。
2. **精雕 `cockpit_interior`（驾驶座舱，26 → 65+ 件）**：
   - 升级平底碳纤维赛车方向盘：新增**正面多色旋钮拨盘（Manettino / 牵引力 / 差速器旋钮）、顶部 LED 换挡转速灯带、背部双 CNC 碳纤换挡拨片与快拆毂（Quick-Release Hub）**；
   - 升级左右碳纤维桶形座椅：增加**头枕碳纤安全带穿孔护框、四点式织带安全带与中央铝合金快拆卡扣（4-Point Harness & Buckle）**、带调节滑齿的金属座椅滑轨；
   - 增加**左右碳纤维内门饰板与拉手**、仪表台空调出风口、碳纤换挡拨杆/启动键中控岛与方向盘同步转向联动。
3. **升级工作台与交互细节（适配全部 11 大子总成，目标总计 `900–960+` 件，350+ 独立料号）**：
   - 底部快捷栏与 CAD 工作台右侧 PropertyManager 完整展示 **全部 11 个子总成的实时 3D 渲染缩略图卡片与独立取出爆炸按钮**（支持一键切换任意 1 个系统单独居中爆炸、剖切、逐件拆装与运动预览，以及一键「去壳裸底盘视图（Chassis Strip View）」展示滚底盘全部机械）；
   - 保持默认纯净实验室模式 + 实时 2D 工程读数/曲线（由 `src/kin.js` 单源驱动：V12 转速、720° 气门/缸压示功图、阿克曼内外轮转角与挡位速比）+ 单缸玻璃透视开关 + `C` 键无缝切换三栏 SolidWorks CAD 工作台（四视口正交比例尺 + 紧固件免剖切 45° 斜纹断面 + DAG 逐件拆装与全息虚影）。
4. **终版全量验证与 16 机位 RTX 4080 SUPER 实拍 + 20fps 高清闭环动图**：
   - 全量 `npm test` 全部通过（请在 `package.json` 的 `test` 脚本中显式启用 `node --max-old-space-size=16384 --test tests/*.test.mjs` 或在 `spatial-audit.js` 复用三角缓冲，确保裸跑 `npm test` 绝不触发 V8 默认 4 GB 堆 OOM！）：**`exemptPairs = 0` 装配态零穿模、`floating = 0` 单连通零悬浮、整车 5 级 + 全部 11 个单部件独立爆炸全轨迹零碰撞且终态最小间隙 `≥ 3.0 mm`、空间+机械双故障注入 100% 拦截、1,081 姿态运动学、36 张 PBR 逐字节重建、全三角形 Metric UV0 100%、单文件 `< 10 MB` 零外链**；
   - 更新并运行 `npm run verify:gpu`（拒绝 SwiftShader），导出 **16 张 1280×720 高清诊断图**至 `captures/final/` + 节拍拼图 `beats.png` + 转场拼图 `transitions-200ms.png` + `spatial-audit.json` + **120 帧 1024×576 20fps 闭环高清动图 `captures/final/apex_v12_v3_demo.gif`**（全部帧统一 24-bit RGB 编码防截断，首尾 RGB 严格相等）：
     - `01_lab_clean_supercar_hero.png`（整车纯净实验室主视觉）
     - `02_rolling_chassis_stripped.png`（一键去壳完整滚底盘全景：单体壳+防滚架+散热器+油箱+V12+DCT+悬架+液压电气）
     - `03_doors_open_cockpit_and_v12_macro.png`（剪刀门开启内骨 + 多按键 LED 方向盘/四点安全带座舱 + 后机舱 V12 微距）
     - `04_full_car_exploded_35.png`（整车 35% 爆炸过程态）
     - `05_full_car_exploded_65.png`（整车 65% 爆炸过程态）
     - `06_full_car_exploded_100.png`（整车 900+ 件 100% 5 级完整爆炸全景）
     - `07_standalone_v12_engine_exploded.png`（独立爆炸：V12 发动机 230+ 件）
     - `08_standalone_v12_macro_accessories.png`（V12 装配态微距：点火线圈、油轨、附件皮带轮系、加强筋缸体）
     - `09_standalone_dct_exploded.png`（独立爆炸：7 速双离合 90+ 件）
     - `10_standalone_front_suspension_exploded.png`（独立爆炸：前双叉臂悬架与转向 75+ 件）
     - `11_standalone_wheel_brake_macro_exploded.png`（独立爆炸微距：通风风道盘 + 6 活塞钛卡钳 + 钢喉）
     - `12_standalone_cooling_fuel_hydraulics_exploded.png`（独立爆炸：冷却散热器/双风扇 + 马鞍油箱 + 液压电气）
     - `13_standalone_bodywork_cockpit_exploded.png`（独立爆炸：带碳纤内骨覆盖件与赛车座舱）
     - `14_cad_workbench_11_subassemblies.png`（三栏 SolidWorks CAD 工作台 + 全部 11 大子总成独立取出入口）
     - `15_section_cut_fasteners_intact.png`（X 轴免剖切剖面 / 玻璃透视）
     - `16_quad_orthographic_views.png`（单画布正交四视口 + 底部 11 子总成实时 3D 缩略图栏）
