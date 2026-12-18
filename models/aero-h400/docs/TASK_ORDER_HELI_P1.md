# 工程任务工单：AERO-H400 — 旗舰四叶单发涡轴轻型直升机（阶段 1 — 核心机械与动力总成精雕）

> **选用 Profile**：`aircraft-rotorcraft` | **叠加 Traits**：`rotor-swashplate`, `gear-train`, `fluid-hydraulic`, `sheet-metal-enclosure`, `electronics-harness`
> **参考图**：已通过 `-i` 传入 `refs/aero_h400_hero_ref.jpg`（全景半剖参考）。
> **项目目录**：`/root/autodl-tmp/aero-h400-cad-codex`
> **工程参考（仅作 UI/视觉/架构打磨参考，严禁照搬汽车代码）**：`/root/autodl-tmp/apex-v12-supercar-v3-codex/src/{studio,viewports,console,workbench,film,geometry,studio.css}`。

## 0. 两阶段精雕定位与物理尺度（`1 unit = 1 mm`）
- 本阶段（**阶段 1**）专注 **6 大核心机械动力系统 + 机身承力骨架**（外蒙皮 `fuselage_cowlings` 与座舱内饰 `cockpit_interior` 在阶段 1 仅建极简/占位参考或留空，**阶段 2 再精雕**，确保 100% 上下文预算投入精密旋翼/倾斜盘/主减/涡轴/尾传/起落架，彻底杜绝简模化！）。同时搭好完整的纯数学真源 `src/kin.js`、6 套 `procedural-pbr` 材质、Skill v4 `spatial-audit.mjs`、字体与双模式 UI 工作台底座。
- 外形包络：**机身长 `~10,600 mm`（含尾桨 `~11,200 mm`），主旋翼直径 `~10,800 mm`（单桨半径 `5,400 mm`），总高 `~3,180 mm`，双滑撬宽 `~2,280 mm`**，双滑撬底面耐磨鞋严格接地 `y = 0 ± 2 mm`。
- 右手系 Y-Up：`+Y` 向上，`+Z` 机头向前，`+X` 机身左侧（飞行员左座）。
- 阶段 1 目标规模：**`380–520+` 独立实体零件实例（`140+` 独立料号，7 大可独立取出爆炸的核心子总成）**。
- **必须使用 Skill v4 模板**（`spatial-audit.mjs`、`profiles/aircraft-rotorcraft.json` 含跨尺度子总成容差覆盖）；`npm run pbr` 与 `npm run verify:phase1` **必须**包裹 `flock -w 1800 /tmp/autodl-gpu.lock ...`。

## 1. 阶段 1 七大核心子总成与反简模清单
1. **`main_rotor_hub`（主旋翼 4 桨叶与铰接式桨毂，~75–95 件，核心精雕！）**：
   - 顶部防振整流帽/主轴锁紧大螺母 + 锻造钛合金 4 臂星形桨毂（带真实销孔与减重腔）；
   - 4 组双耳桨夹（Blade Grips）、变距摇臂（Pitch Horns）、弹性铰轴承/摆振阻尼器（Elastomeric Dampers）、挥舞/变距销轴与压紧螺栓；
   - **4 片真实 NACA 翼型截面（前圆后尖）扭转放样主桨叶**（含根部双螺栓连接套筒、金属前缘防蚀条、叶尖配重与识别色带；**严禁平板方块！**）。
2. **`swashplate_controls`（双环倾斜盘与飞行操纵系统，~75–95 件，绝对核心！）**：
   - 中央花键主轴（Mast）与球铰万向导套（Uniball）；
   - **静止下倾斜盘（Stationary Lower Ring，香槟金/深钛）**：仅随总距（Collective）上下平移、随周期距（Cyclic）俯仰/滚转倾斜，**绝对禁止绕主轴自转（世界偏航误差 `< 1e-6 rad`）**！由 **3 路 120° 均布液压伺服作动筒**（缸筒 + 镀铬活塞杆 + 双耳叉座 + 底座支架）+ 静止防扭剪刀臂驱动；
   - **大直径角接触滚珠轴承滚道**（外圈/保持架/滚珠/内圈，清晰隔开上下环）；
   - **旋转上倾斜盘（Rotating Upper Ring，银色）**：随主轴 1:1 同步旋转并跟随下盘倾斜，经 **双联驱动剪刀臂（Drive Scissors）** 连至主轴；
   - **4 根可调变距拉杆（Pitch Change Links）**：两端采用**显式声明的 3D 球铰 / 鱼眼杆端轴承（`Spherical` 副，球头+球碗）**，通过精确解析几何实时连接上倾斜盘球头与桨叶变距摇臂，驱动各桨叶随旋翼相位 $\theta$ 产生精确总距 + 周期变距角（Feathering）！
   - 基础飞行操纵连杆骨架：总距杆、周期距杆、脚蹬、混控器与推拉杆（连接至 3 路伺服阀与尾桨）。
3. **`main_gearbox`（行星主减速齿轮箱 MGB，~65–85 件）**：
   - 带放射状散热加强筋的镁铝上下分体铸造机匣（**严禁光滑圆筒/方盒**）、主轴顶盖轴承座与螺栓圈；
   - **太阳轮 + 4/5 颗行星轮 + 行星架 + 内齿圈**完整行星减速级（按真实齿比精确旋转！）；
   - **90° 螺旋伞齿轮输入级**（水平涡轴输入 → 竖直主轴输出）+ 单向超越离合器（Freewheeling Unit）；
   - 尾桨动力输出法兰、润滑油冷却泵与附件驱动口。
4. **`turboshaft_engine`（自由涡轮涡轴发动机，~75–95 件）**：
   - 进气口与粒子分离器（I-SEP）、带加强筋与螺栓法兰的分体压气机/涡轮机匣（支持玻璃透视与剖面）；
   - **N1 燃气发生器轴**：多级轴流压气机转子叶片 + 离心叶轮 + **级间严格静止的导向静子叶片（Stator Vanes，严禁随轴旋转！）** + 环形燃烧室火焰筒与燃油喷嘴环 + 高压涡轮转子；
   - **N2 独立自由动力涡轮轴**（按独立速比旋转）：低压动力涡轮 + 输出传动轴与花键联轴器直连 MGB；
   - 热变色钛合金排气管（Exhaust Stack）、燃油调节器（FCU）、点火盒与硬管线束。
5. **`tail_drive_rotor`（尾传动轴、90° 尾减与尾桨，~60–75 件）**：
   - 多段空心铝合金尾传动轴、柔性联轴器（Thomas Couplings）、沿尾梁分布的 3–4 个吊架轴承座（Hanger Bearings）；
   - 90° 尾减速器分体铸壳 + 一对精确啮合伞齿轮（按真实速比驱动尾桨）；
   - 尾桨桨毂 + **变距滑套（Pitch Slider，`Prismatic` 沿尾桨轴平移受脚蹬驱动）** + 变距连杆 + 2 片 NACA 翼型尾桨叶；
   - **断链因果铁律**：拆掉尾传动轴或联轴器后，尾桨真实停转并在 UI 与 `brokenChains` 中触发**反扭矩失衡告警（Anti-Torque Loss）**！
6. **`landing_skids_fuel`（双滑撬起落架与油箱/液压/航电，~55–70 件）**：
   - 左右铝合金圆管滑撬（前端上翘弯头 + 耐磨钢鞋 + 登机脚踏杆）、前后弧形横梁（Cross-Tubes）+ 机身橡胶阻尼挂耳支架；
   - 机腹防爆防撞燃油箱（带箍带/油泵法兰/供油管连至涡轴）；
   - 主液压油箱与泵、锂电池与托盘、航电控制盒、主线束。
7. **`airframe_keel`（机身龙骨隔框与尾梁承力骨架，~55–70 件）**：
   - 中央双龙骨梁、6–8 道带真实减重圆孔的立式铝合金/碳纤隔框（Bulkheads）；
   - 旋翼/MGB 承力甲板与 **4–6 根斜置钛合金承力斜撑（Transmission Deck Struts）**；
   - 机身纵桁条（Stringers）、锥形尾梁内环框、水平/垂直安定面主梁骨架。
   - **预留** `fuselage_cowlings` 与 `cockpit_interior` 两个空/占位子总成接口，以便阶段 2 无缝扩展至 9 大子总成。

## 2. 纯数学真源（`src/kin.js`，零 Three.js）与实时 2D 仪表
- 输入：`rotorAngle`（主旋翼相位）、`rotorRpm`（`0..420 RPM`，极限滑块）、`n1Pct` / `n2Pct`、`collective`（`-0.2..1.0` 总距）、`cyclicPitch`（`-1..1`）、`cyclicRoll`（`-1..1`）、`pedal`（`-1..1` 尾桨变距）、`leftDoor` / `rightDoor` / `slidingDoor`（预留供阶段 2）。
- 输出：
  - 主旋翼连续角 + **4 片桨叶实时总距+周期变距角** + 随升力微扬的**旋翼锥度角（Coning Angle）**；
  - 倾斜盘高度与俯仰/滚转角、3 路伺服作动筒行程、4 根变距拉杆两端 3D 球铰世界坐标（**球心重合误差 `< 0.05 mm`**）；
  - 行星主减太阳轮/行星轮公转自转角、伞齿轮连续角、N1/N2 独立连续角、尾传动轴与尾桨连续角、尾桨变距滑套位移与桨距角；
  - 简化气动读数：总升力 kN、桨尖马赫数、涡轴功率 kW、反扭矩 N·m、尾桨平衡推力 N。
- 实时 2D 图表：**360° 桨叶周期变距角波形图**（4 桨叶相位实时追踪）+ 俯视/侧视倾斜盘矢量示图；玻璃透视追踪（透视 MGB / 涡轴机匣）；Lab ↔ `C` 键三栏 CAD + 四视口 + 免剖切剖面 + `setStandaloneExplode`。

## 3. 材质（`procedural-pbr` v2.1.0 6 通道）与字体
- 生成并嵌入 **6 套共 36 张无损母图**（逐字节离线重建单测）：
  1. `pearl_white_composite`（珍珠白航空复合材料漆面）
  2. `forged_carbon_aero`（锻造/斜纹碳纤腹板与框架）
  3. `machined_titanium_alloy`（CNC 钛合金/钢制桨毂与连杆）
  4. `magnesium_cast_gold`（镁铝/香槟金阳极氧化主减与下倾斜盘）
  5. `heat_tinted_titanium_exhaust`（热变色涡轴排气管与燃烧室）
  6. `matte_elastomer_rubber`（弹性轴承/线束/阻尼器/隔热件）
- `check-fonts-and-gif.mjs` 检查全量中文覆盖率，缺字从 `noto.ttf` 生成 `refs/aviation.woff2` 内嵌。

## 4. 阶段 1 验收硬门禁（`npm test` + `npm run verify:phase1`）
- `overlaps = 0`（`exemptPairs = 0`）、`floating = 0`（双滑撬耐磨鞋接地连通）、`validateCoaxialPairs = []`；
- 全轨迹 100 步爆炸（`ALL` + 全部 7 个核心子总成）`hits = 0`、`minTerminalGapMm ≥ 3.0 mm`（注意长桨叶须先沿变距/向上轴向分级抽出再分离，严禁与尾梁交叉！）；
- 机械运动学 + 反向故障注入：**静止下倾斜盘自转 `< 1e-6 rad`**、**涡轴静子静止 `< 1e-6 rad`**、3D 球铰球心闭合、N1/N2 独立速比、行星齿比、尾桨断链触发反扭矩失衡告警、单轴越权 Swing、深孔脱离悬浮、NaN；
- 100% Metric UV0、字体 `cmap` 覆盖、36 张 PBR 逐字节重建、单 HTML `< 10 MB`；
- 阶段 1 GPU 验收（`flock -w 1800 /tmp/autodl-gpu.lock`，`captures/phase1/`）：导出 **8 张 1280×720 PNG**（去壳全机机械全景、桨毂+倾斜盘微距、倾斜盘独立爆炸、主减 MGB 独立爆炸、涡轴发动机独立爆炸、尾传动+尾桨独立爆炸、起落架+油箱骨架、全机核心 100% 爆炸）+ `contact-sheet.png` + `phase1-verification.json`。
