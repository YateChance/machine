# 工程任务工单：PYRO-600 Pro — 旗舰 60 cm 嵌入式多功能对流烤炉精密 CAD 机械装配体

> **选用 Profile**：`appliance-thermal` | **叠加 Traits**：`thermal-loop`, `high-temp-insulation`, `sheet-metal-enclosure`, `appliance-hinge-mullion`, `electronics-harness`
> **参考图**：已通过 `-i` 传入 `refs/pyro_600_hero_ref.jpg`（全景半剖参考）与 `refs/pyro_600_macro_ref.jpg`（对流风机/加热管/铰链微距参考）。
> **项目目录**：`/root/autodl-tmp/pyro-600-cad-codex`
> **工程参考（仅作 UI/视觉/架构打磨参考，严禁照搬汽车代码）**：`/root/autodl-tmp/apex-v12-supercar-v3-codex/src/{studio,viewports,console,workbench,film,geometry,studio.css}`。

## 0. 目标规格与真实物理尺度（`1 unit = 1 mm`）
- 外形包络：**标准 60 cm 欧式嵌入式尺寸：面板宽 `595 mm` × 高 `595 mm`，机身宽 `558 mm` × 高 `575 mm` × 总深 `568 mm`**，底脚/底架精确接地 `y = 0 ± 2 mm`。
- 右手系 Y-Up：`+Y` 向上，`+Z` 朝向炉门正面，`+X` 朝向观察者右侧。
- 目标零件规模：**`320–480+` 独立实体零件实例（`120+` 独立料号，8 大可独立取出做专属爆炸的子总成）**，零穿模 `exemptPairs = 0`、零悬浮 `floating = 0`、全轨迹 100 步爆炸 `hits = 0`、终态间隙 `≥ 3.0 mm`。
- **必须先用 Skill v4 模板**（`spatial-audit.mjs` 等）；`npm run pbr` 与 `npm run verify:gpu` **必须**包裹 `flock -w 1800 /tmp/autodl-gpu.lock ...`。

## 1. 8 大可独立取出爆炸的子总成与反简模清单
1. **`outer_chassis`（外镀锌钣金机壳与安装框架，~40–55 件）**：
   - 带加强压筋与冲孔折边的上盖板、左/右侧钣金板、带散热百叶的后背板、底盘托架与 4 只支脚、前端 360° 嵌入式装饰安装框（带螺钉孔与侧提手）、顶部隔热防潮挡板、紧固自攻螺钉阵列（**严禁单一实心外盒**）。
2. **`insulation_blanket`（陶瓷纤维保温隔热层，~18–26 件）**：
   - 紧贴内胆顶/左/右/底/后的独立分层白色陶瓷纤维隔热棉块（带真实厚度 `25–35 mm` 与倒角）+ 2–3 道铝箔不锈钢扎带与固定卡扣（对照 `hero_ref`！一键剥离外壳后立即可见）。
3. **`enameled_cavity`（钴蓝点釉搪瓷内胆与门框密封，~35–48 件）**：
   - 带圆角拉深特征的深钴蓝点釉搪瓷内胆（顶/底/左/右/后，后壁真实开出风机轴孔、加热管陶瓷套孔与照明灯孔，顶壁开蒸汽排气孔！）；
   - 四周耐高温编织玻璃纤维门封条（带四角弹簧挂钩）；
   - 前框热风排出口格栅 + 炉门锁定机构（热解自清洁安全门锁钩 `1-DOF` + 微动开关）。
4. **`heating_elements`（多组管状加热元件，~32–44 件）**：
   - **顶部双环烧烤加热管（Broil Element）**：蛇形 U 型耐热合金管 + 不锈钢支撑吊架 + 陶瓷绝缘穿墙套管 + 接线插片；
   - **底部隐藏式烘焙加热管（Bake Element）**：压板 + 蛇形加热管 + 陶瓷套；
   - **背部环形对流加热管（Convection Ring Element，对照 `macro_ref`）**：双匝同心热变色 Inconel 环形管 + 4 只白色陶瓷绝缘支座（Standoffs）+ 压片与螺钉；
   - 加热管发光温度随 `targetTempC` / 加热功率实时渐变（`emissiveIntensity < 1.0` 防 Bloom 糊掉倒角）。
5. **`convection_drive`（背部对流离心风机与罩极电机，~45–60 件，核心精雕！对标 `macro_ref`）**：
   - **穿孔对流导流板（Fan Baffle）**：内胆后壁可拆方形/八角形搪瓷导流罩，带中央吸风百叶/放射状导流槽与 4 颗固定螺钉；
   - **多叶不锈钢离心风轮（Impeller）**：带冲压后盘、8–10 片倾角叶片、中央反牙**黄铜盖形螺母（Reverse-Threaded Acorn Nut）**与垫片；
   - **后置罩极交流电机（Shaded-Pole Motor）**：安装法兰板、减振垫、堆叠硅钢定子铁芯（C 型/E 型叠片）、可见紫铜漆包线绕组骨架、铝端盖与含油轴承、散热小辅助叶轮（位于内胆外侧防止电机过热）、驱动轴（穿过内胆后壁真实开孔，`1-DOF` 连续旋转）。
6. **`cooling_exhaust`（顶部贯流冷却风机与排气风道，~35–48 件，对标 `hero_ref`）**：
   - 顶部钣金排气风道壳体（上下分体 + 导流隔板），将内胆蒸汽排气孔与冷却空气混合后由炉门上方缝隙排出；
   - **长滚筒式贯流冷却风机（Tangential Blower）**：金属蜗壳 + 多片细长叶片滚筒叶轮（`1-DOF` 旋转）+ 侧面小罩极驱动电机与减振支架；
   - 内胆排气烟道管（Vent Tube）与催化除味滤网。
7. **`oven_door_hinges`（三层玻璃下拉门与配重多连杆弹簧铰链，~65–85 件，核心精雕！对标 `hero_ref` & `macro_ref`）**：
   - 外层拉丝不锈钢/黑曜石玻璃门板 + CNC 铝合金管状横拉手（带左右隔热支座与螺栓）+ 顶部热风对流散热槽盖板；
   - **三层可拆耐高温钢化/Low-E 玻璃**（外/中/内三片独立玻璃，中间留清晰空气隔热夹层与硅胶防震垫块，内玻璃可独立沿槽抽出清洗！）；
   - 左右铝合金门侧框立柱与底框；
   - **左右重载配重多连杆弹簧铰链（Counterbalanced Multi-Link Spring Hinges）**：固定于机身底角的铰链接收槽（带可翻起拆卸锁扣）+ 多连杆杠杆摇臂（`1-DOF` 销轴 + 滚轮凸轮）+ **真实 3D 螺旋拉力/压力弹簧**（随门打开 `0°..88°` 真实压缩/伸长，提供阻尼配重平衡！）。
8. **`racks_controls`（伸缩滚珠烤架与电控面板，~50–68 件）**：
   - 左右 5 层镀铬钢丝侧挂梯架（带卡扣螺母）；
   - **2 组三节滚珠伸缩滑轨**（外轨 `0` / 中轨 `0.5s` / 内轨 `1.0s` 同步推出 `0..320 mm`）+ 1 个镀铬烤网 + 1 个深搪瓷烤盘；
   - **顶部不锈钢操控面板（Fascia）**：居中齐平玻璃显示屏 + **2 枚带滚花纹理的 CNC 铝合金旋转编码器旋钮**（`1-DOF` 旋转）+ 背面主控/显示 PCB（按键/继电器/接插件）+ 隔热挡板；
   - **背部陶瓷高温接线柱（Ceramic Terminal Block，对标 `macro_ref`）**（3/5 极黄铜螺钉）、PT100/NTC 炉温探针、双金属过热保护温控器、耐高温玻璃纤维编织线束与线夹、侧壁卤素炉灯（耐热玻璃罩 + 陶瓷灯座）。

## 2. 纯数学真源（`src/kin.js`，零 Three.js）与实时 2D 工程仪表
- 接收物理输入：`doorOpen`（`0..1` → `0°..88°` 下拉门）、`rackSlide`（`0..1` → `0..320 mm` 烤架抽出，带互锁：门未开到 `≥ 70°` 时烤架自动限位防撞门玻璃！）、`targetTempC`（`50..480 °C` 含热解自清洁档，极限试错滑块）、`mode`（`convection` / `bake` / `broil` / `pyrolytic`）、`knobMode`、`knobTemp`、`timeSec`。
- 精确输出：下拉门 `1-DOF` 铰链角 + **多连杆铰链摇臂双圆求交角度 + 螺旋弹簧实时长度**；热解门锁钩位置（`> 300 °C` 且关门时自动锁止！）；对流风机与贯流冷却风机连续角；三节烤架滑轨 `0 / 0.5s / 1.0s`；加热管功率与表面色温；**一阶/二阶集总参数热力学升温曲线**（内胆温度、隔热棉外表面温度、外层玻璃安全触摸温度、PID 占空比、实时功率 W）。
- **实时 2D 工程曲线**：动态 **PID 升温与三层玻璃温度梯度图** + 散热风道/热流 2D 原理图；玻璃透视追踪（一键切透明内胆看环形加热管与风轮）；`setStripShell(enabled)` 一键剥离外壳/保温棉。

## 3. 材质（`procedural-pbr` v2.1.0 6 通道）与字体
- 生成并嵌入 **6 套共 36 张无损母图**（逐字节离线重建单测）：
  1. `brushed_stainless_fascia`（拉丝不锈钢面板/风轮/把手）
  2. `cobalt_speckled_enamel`（深钴蓝点釉耐高温搪瓷内胆与烤盘）
  3. `ceramic_fiber_insulation`（米白色纤维质感陶瓷保温棉）
  4. `galvanized_sheet_steel`（镀锌冲压外机壳与风道）
  5. `heat_tinted_inconel`（热变色蓝紫/琥珀管状加热元件）
  6. `obsidian_ceramic_brass`（黑曜石面板/陶瓷绝缘座/黄铜接线柱）
- 用 `check-fonts-and-gif.mjs` 检查全部 UI/BOM 中文字覆盖率，缺字从 `/root/autodl-tmp/dactyl-rubik-cad-codex/.runtime/noto.ttf` 生成 `refs/oven.woff2` 并内嵌。

## 4. 验收硬门禁
- 装配态 `overlaps = 0`（`exemptPairs = 0`）、`floating = 0`、`validateCoaxialPairs = []`；
- 全轨迹 100 步爆炸（`ALL` + 全部 8 个独立子总成）`hits = 0`、`minTerminalGapMm ≥ 3.0 mm`；
- **耦合极端工况 + 初开态**：`doorOpen = 0.12`（初开）、`doorOpen = 1 + rackSlide = 1`（满开拉出烤架，零撞门玻璃！）、`pyrolytic` 高温门锁互锁、反向故障注入（弹簧铰链越权 Swing、烤架在关门时穿出玻璃门、断链风机停转、深孔脱离悬浮、NaN）；
- 100% Metric UV0、字体 `cmap` 覆盖、单 HTML `< 10 MB`、36 张 PBR 逐字节重建；
- **RTX 4080 SUPER 真 GPU 验收（`flock -w 1800 /tmp/autodl-gpu.lock`）**：12–14 张 1280×720 PNG + `contact-sheet.png` + `beats.png` + `transitions-200ms.png` + 120 帧 20fps `rgb24` 闭环 GIF（反向解码验证）+ `verification.json`。
