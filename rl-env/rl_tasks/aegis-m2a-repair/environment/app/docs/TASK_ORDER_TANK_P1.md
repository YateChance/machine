# 工程任务工单：AEGIS-M2A — 旗舰现代楔形炮塔主战坦克（阶段 1 — 核心行走、炮塔座圈、火炮与动力包精雕）

> **选用 Profile**：`ground-vehicle` | **叠加 Traits**：`tracked-drivetrain`, `turret-gimbal`, `fluid-hydraulic`, `gear-train`, `thermal-loop`, `electronics-harness`
> **参考图**：已通过 `-i` 传入 `refs/aegis_m2a_hero_ref.jpg`（全景半剖参考）与 `refs/aegis_m2a_macro_ref.jpg`（座圈/火炮驻退/滑环/主动轮微距参考）。
> **项目目录**：`/root/autodl-tmp/aegis-m2a-cad-codex`
> **工程参考（仅作 UI/视觉/架构打磨参考，严禁照搬跑车代码）**：`/root/autodl-tmp/apex-v12-supercar-v3-codex/src/{studio,viewports,console,workbench,film,geometry,studio.css}`。

## 0. 两阶段精雕定位与物理尺度（`1 unit = 1 mm`）
- 本阶段（**阶段 1**）专注 **7 大核心机械与火力/动力系统**（外部楔形复合装甲壳 `armor_turret_shell` 与观瞄舱盖 `optics_crew_hatches` 在阶段 2 精雕），同时搭好 `src/kin.js`、6 套 `procedural-pbr` 材质、Skill v4 `spatial-audit.mjs`、字体与双模式 UI 底座。
- 外形包络：**车体长 `~7,700 mm`（含 120 mm 炮管总长 `~9,900 mm`），车宽 `~3,700 mm`，炮塔顶高 `~2,640 mm`**，左右履带挂胶块底面严格接地 `y = 0 ± 2 mm`。
- 右手系 Y-Up：`+Y` 向上，`+Z` 车头向前，`+X` 车左（驾驶员侧）。
- 阶段 1 目标规模：**`420–560+` 独立实体零件实例（`140+` 独立料号，7 大可独立取出爆炸的核心子总成）**。
- **必须使用 Skill v4 模板**（`spatial-audit.mjs`、`profiles/ground-vehicle.json`）；`npm run pbr` 与 `npm run verify:phase1` **必须**包裹 `flock -w 1800 /tmp/autodl-gpu.lock ...`。

## 1. 阶段 1 七大核心子总成与反简模清单
1. **`hull_tub`（车体装甲下盆与承力隔舱，~45–60 件）**：
   - 带真实壁厚与加强筋的底板（含 14 处扭杆端头锚座）、左右侧装甲板（**带真实摆臂轴通孔**）、首上/首下基体斜甲、驾驶舱隔墙、动力舱重型防火隔板（Firewall）、顶甲板（**真实开出大直径炮塔座圈圆孔与动力舱矩形吊装口！**）。
2. **`torsion_suspension`（扭杆悬架与负重轮，~110–135 件）**：
   - 左右交错 **14 根横向扭杆**（一端锚固对侧车壁，另一端花键连至摆臂）；
   - **14 根后拖式扭杆摆臂（Trailing Swing Arms）**（严格 `1-DOF` 绕局部 `X` 轴摆动）；
   - 第 1/2/3/6/7 对（共 10 只）**旋转液压减振器（Rotary Shock Absorbers）** + 限位缓冲块；
   - **14 组双轮缘橡胶负重轮**（带行星轮毂螺栓与防尘盖，滚动线速度严格匹配履带！）+ 左右各 3–4 只托带轮（Return Rollers）。
3. **`tracks_drives`（主动轮、诱导轮与闭合双销履带链，~120–155 件，核心精雕！对标 `macro_ref`）**：
   - 后置左右**带真实齿廓的双片主动链轮（Drive Sprockets）** + 侧减速器法兰壳与螺栓；
   - 前置左右**诱导轮（Idler Wheels）** + 偏心液压履带张紧曲臂；
   - **左右闭合双销铰接履带链（`closed_loop_track`）**：沿由主动轮、诱导轮、7 只负重轮与托带轮构成的精确参数化闭合周长等节距排布（每侧约 `40–52` 块真实履带板，每块含金属板体、黑色可拆挂胶块、中央诱导齿与双端销轴连接器；**前进、转向与原地中心转向 `pivotSteer` 时全部履带板沿闭合曲线按真实线速度连续巡航，且下支履带贴地 `y = 0`、零穿轮、零悬空！**；注意相邻履带板通过销轴铰接接触满足连通图，爆炸时可先分段解开再轴向展平或沿外侧分层分离）。
4. **`turret_ring`（大直径带齿炮塔座圈与中心滑环，~50–65 件，对标 `macro_ref`）**：
   - 固定下内齿座圈（螺栓锁紧车体顶板）+ 大直径钢球滚道与保持架 + 随动上座圈；
   - **炮塔方向机电动/液压驱动总成**（电机 + 行星减速箱 + **与座圈内齿精确啮合的小齿轮 Pinion**，按真实齿比 $z_{\text{ring}}/z_{\text{pinion}}$ 旋转！）；
   - **中心导电与液压旋转滑环（Electrical Slip Ring）**（多层紫铜导电环 + 电刷架 + 线束）；
   - 炮塔吊篮地板骨架。
5. **`main_gun_recoil`（120 mm L/55 滑膛炮、驻退复进机与炮闩，~75–95 件，核心精雕！对标 `macro_ref`）**：
   - 多段车削 120 mm 滑膛炮管 + 分段隔热护套（Thermal Sleeve）与紧箍带 + 偏心抽烟装置（Bore Evacuator）+ 炮口校准基准镜（MRS）；
   - 炮尾环 + **立楔式半自动炮闩（Sliding-Wedge Breech Block，开火后坐复位末段 `Prismatic` 上下开启！）** + 护手框与退壳槽；
   - 左右耳轴座（Trunnions，`1-DOF` 俯仰 `-9°..+20°`）+ 摇架（Cradle）+ 高低机俯仰作动筒（双圆求交闭合）；
   - **双联香槟铜/钢制液气驻退机与复进机（Recoil & Recuperator Cylinders）**：`fireRecoil` 周期内炮管+炮尾+活塞杆沿炮管轴向 `Prismatic` 真实后坐 `~300 mm` 再平滑复进，驻退缸体固连摇架不动！
   - 并列 `7.62 mm` 同轴机枪与弹箱。
6. **`powerpack_v12`（后置可整体吊装 V12 双涡轮柴油动力包，~75–95 件，对标 `hero_ref`）**：
   - 整体可吊装副车架托架（支持独立取出与向上整包吊出！）；
   - 90° V12 柴油机（带筋铸造缸体、双列缸盖与 12 支喷油器、可见曲轴飞轮、双涡轮增压器与热变色排气管、空滤进气箱）；
   - 横置综合液力机械变速箱（含分动齿轮与左右终传动输出法兰 + 制动盘）；
   - **顶置双大型水平散热水箱与 2 组多叶轴流冷却风扇** + 冷却液管路 + 油箱。
7. **`turret_bustle_ammo`（炮塔尾舱待发弹药架与泄压系统，~45–60 件）**：
   - 防爆隔离滑动门（Blast Door，`Prismatic` 滑开）与隔墙；
   - 12–16 发 120 mm 模拟定装弹（尾翼穿甲弹头 + 金属底火药筒，整齐插装在弹架卡槽内）；
   - 顶部 2 块可拆/铰接**防爆泄压板（Blowout Panels）**。
   - **预留** `armor_turret_shell` 与 `optics_crew_hatches` 两个子总成接口供阶段 2 扩展至 9 大子总成。

## 2. 纯数学真源（`src/kin.js`，零 Three.js）与实时 2D 仪表
- 输入：`driveSpeed`（`-10..+20 m/s`）、`pivotSteer`（`-1..1` 差速/原地转向）、`turretYaw`（`-π..π` 连续 360°）、`gunElev`（`-9°..+20°`）、`fireRecoil`（`0..1` 开火后坐与炮闩开启周期）、`suspensionWave`（`0..1` 地形起伏）、`blastDoor`（`0..1`）、`hatchOpen`（预留供阶段 2）、`citvYaw`（预留供阶段 2）。
- 输出：左右履带累计位移 $s_L, s_R$、主动轮/负重轮/诱导轮/托带轮精确连续角（严格 $s = \theta R$）、每块履带板沿闭合曲线的精确 `(y, z, pitch)` 位姿、14 根摆臂 `1-DOF` 角度与扭杆扭转角、炮塔座圈与方向机小齿轮精确齿比角、火炮俯仰角 + 高低机作动筒双圆闭合、炮管轴向后坐位移 + 炮闩开度、动力包曲轴/双风扇连续角。
- 实时 2D 图表：**开火后坐位移/驻退液压力曲线** + 7 对扭杆悬架地形跳动波形图；玻璃透视追踪（透视座圈/动力包/炮尾）；Lab ↔ `C` 键三栏 CAD + 四视口 + 免剖切剖面 + `setStandaloneExplode`。

## 3. 材质（`procedural-pbr` v2.1.0 6 通道）与字体
- 生成并嵌入 **6 套共 36 张无损母图**（逐字节离线重建单测）：
  1. `olive_titanium_armor`（博物馆级哑光橄榄钛灰复合装甲）
  2. `dark_gunmetal_steel`（深枪灰炮塔/车体/炮管结构钢）
  3. `cnc_brushed_steel`（拉丝钢制座圈齿/滑环架/摆臂/主动轮）
  4. `bronze_hydraulic_alloy`（香槟铜驻退机/复进机/铜滑环）
  5. `heat_tinted_diesel_exhaust`（热变色柴油机涡轮与排气管）
  6. `vulcanized_track_rubber`（硫化橡胶负重轮缘与履带挂胶块）
- `check-fonts-and-gif.mjs` 检查全量中文覆盖率，缺字从 `noto.ttf` 生成 `refs/armor.woff2` 内嵌。

## 4. 阶段 1 验收硬门禁（`npm test` + `npm run verify:phase1`）
- `overlaps = 0`（`exemptPairs = 0`）、`floating = 0`（左右履带底面胶块接地连通）、`validateCoaxialPairs = []`；
- 全轨迹 100 步爆炸（`ALL` + 全部 7 个核心子总成）`hits = 0`、`minTerminalGapMm ≥ 3.0 mm`；
- 机械运动学 + 反向故障注入：1-DOF 摆臂/耳轴/座圈、履带线速度与轮转速同步、方向机小齿轮齿比（连续角防回绕）、**炮管后坐缸体静止而炮管沿轴移动**、炮塔 360° 与火炮满仰俯不穿车体顶甲板/动力舱、**拆掉方向机小齿轮后炮塔停转**、深孔脱离悬浮、NaN；
- 100% Metric UV0、字体 `cmap` 覆盖、36 张 PBR 逐字节重建、单 HTML `< 10 MB`；
- 阶段 1 GPU 验收（`flock -w 1800 /tmp/autodl-gpu.lock`，`captures/phase1/`）：导出 **8 张 1280×720 PNG**（去壳全车机械全景、座圈+火炮驻退+滑环微距、主动轮+履带+扭杆摆臂微距、火炮与驻退机独立爆炸、炮塔座圈独立爆炸、V12 动力包独立爆炸、扭杆悬架独立爆炸、全车核心 100% 爆炸）+ `contact-sheet.png` + `phase1-verification.json`。
