# 工程任务工单：CRYO-PRO 720 — 旗舰 720L 法式对开门双蒸发器冰箱精密 CAD 机械装配体

> **选用 Profile**：`appliance-thermal` | **叠加 Traits**：`thermal-loop`, `sheet-metal-enclosure`, `appliance-hinge-mullion`, `electronics-harness`, `gear-train`
> **参考图**：已通过 `-i` 传入 `refs/cryo_pro_720_hero_ref.jpg`（全景半剖参考）与 `refs/cryo_pro_720_macro_ref.jpg`（压缩机舱微距参考）。
> **项目目录**：`/root/autodl-tmp/cryo-pro-720-cad-codex`
> **工程参考（仅作 UI/视觉/架构打磨参考，严禁直接照搬汽车代码或硬编码）**：`/root/autodl-tmp/apex-v12-supercar-v3-codex/src/{studio,viewports,console,workbench,film,geometry,studio.css}`。

## 0. 目标规格与真实物理尺度（`1 unit = 1 mm`）
- 外形包络：**宽 `912 mm` × 深 `760 mm`（含门体/把手，箱体深 `660 mm`）× 高 `1785 mm`**，底部 4 只可调水平脚与 2 只后滚轮精确接地 `y = 0 ± 2 mm`。
- 右手系 Y-Up：`+Y` 向上，`+Z` 朝向冰箱正门，`+X` 朝向观察者右侧（面向冰箱正面时右门在 `+X`、左门在 `-X`）。
- 目标零件规模：**`360–520+` 独立实体零件实例（`130+` 独立料号，8–9 大可独立取出做专属爆炸的子总成）**，所有门禁严格达到与 `APEX-V12 GT v3` 同等工业级水准（零穿模 `exemptPairs = 0`、零悬浮 `floating = 0`、全轨迹 100 步爆炸 `hits = 0`、终态间隙 `≥ 3.0 mm`）。
- **必须先用 Skill v4 模板**：`src/spatial-audit.js`、`scripts/{trace-sweep,inspect-spatial,browser,compose,check-fonts-and-gif,env}.mjs/.sh` 均已预置或从 `/root/autodl-tmp/GameDev/WebGame/Skills/Custom/mechanical-assembly-cad/templates/` 复制；严禁重新发明会 OOM 的旧版审计器！
- **GPU 互斥锁**：执行 `npm run pbr` 与 `npm run verify:gpu` 时**必须**包裹 `flock -w 1800 /tmp/autodl-gpu.lock ...`，避免与并行任务争抢单卡。

## 1. 9 大可独立取出爆炸的子总成与反简模清单
1. **`cabinet_shell`（外壳与发泡箱体框架，~45–60 件）**：
   - 顶板、左右拉丝不锈钢侧板（带折边/压筋，**严禁零厚纸片或单一实心大盒**）、带百叶散热孔的可拆压缩机后检修盖板、底部镀锌冲压底座底盘、中隔梁（分隔冷藏与冷冻室）、4 只带螺纹的可调水平脚垫 + 2 只后滚轮 + 底部踢脚进风格栅、顶/中/底铰链加强安装板与紧固螺钉。
   - **独立保温层与内胆分离**：独立聚氨酯发泡保温内框件（可剖切/剥离观察夹层厚度）、冷藏室 HIPS/不锈钢背板金属匀冷内胆、冷冻室内胆。
2. **`compressor_bay`（底部变频压缩机与冷凝散热舱，~65–85 件，核心精雕！对标 `macro_ref`）**：
   - **变频往复压缩机总成（可剖视/独立炸开看到内部！）**：上下冲压钢制壳体（带焊缝法兰与螺栓）、4 只橡胶减振隔振垫圈（Grommets）与安装压片、内部硅钢定子叠片 + 铜漆包线绕组、转子、偏心曲轴、**精确解析滑块曲柄连杆 + 活塞 + 气缸座 + 阀板**（1-DOF 曲轴驱动，严禁正弦假活塞！）、内部减振吊簧、PTC/变频启动接线盒与过载保护器；
   - **翅片铜管冷凝器**：蛇形钎焊紫铜管束 + 密集铝散热翅片组（可用独立片组/InstancedMesh）+ 上下安装支架；
   - **轴流冷凝风扇**：导风罩（Shroud）+ 无刷电机毂 + 5–7 叶倾角扇叶 + 固定螺钉；
   - **冷媒控制与接水盘**：黄铜分子筛干燥过滤器（Filter-Drier）、储液器、三通步进分流阀（带阀体与线圈）、多路电磁进水阀、蒸发接水盘（冷凝水托盘）。
3. **`evaporators_piping`（双蒸发器与全机制冷铜管路，~50–65 件）**：
   - **冷藏室蒸发器**：背后翅片铝盘管 + 化霜加热管 + 化霜温控器/热敏电阻 + 接水槽 + 离心循环风机；
   - **冷冻室蒸发器**：独立更厚翅片铝盘管 + 石英/铝管化霜加热器 + 双金属温控/保险丝 + 独立送风风机；
   - **封闭制冷铜管路与风道**：高压排气管、冷凝器出口管、毛细管螺旋/电子膨胀阀（EEV）、双路回气吸气管、绝热泡棉套管、管夹与螺钉（全部 $C^1$ 切向走线、穿过箱体开孔而非硬插实心墙！）；
   - **多维立体风道背板（Air Tower）**：带多层出风百叶格栅、电动风门挡板（Damper，1-DOF 旋转调节）与卡扣。
4. **`french_doors`（法式左右对开门、铰链与翻转中梁，~70–95 件）**：
   - 左/右不锈钢拉丝门体（外门板 + 内胆 + 发泡层 + 上下装饰端盖 + 嵌入式钛灰把手槽）；
   - **上下/中多连杆重载铰链与凸轮闭门器（Cam Risers）**：含可拆顶铰链护盖、带真实轴孔的钢制铰链臂、黄铜/尼龙轴套垫圈、销轴与安装螺钉（门体严格绕唯一 `1-DOF` 竖直铰轴旋转 `0°..110°`）；
   - **标志性联动翻转中梁（Articulating Center Mullion Flap）**：装于左门内侧边缘，通过顶部固定导向凸轮槽 + 弹簧铰链实现**精确分段运动学联动**——左门 `0°..25°` 关闭/初开区间内中梁沿竖直轴自动 `90°` 折叠/展开（展开贴合密封左右门缝，折叠避让左门框零穿模！）；内置防凝露加热丝条；
   - 四周可拆磁性橡胶门封条（Gasket）+ 左/右门侧透明亚克力/金属边瓶框搁架（6 个）。
   - **双重归属**：门瓶框/中梁/门封在独立取出 `french_doors` 时跟随门组，若归属内部则在整机开门时严格随各自门轴旋转。
5. **`freezer_drawer`（底部冷冻抽屉与三节滚珠滑轨，~40–55 件）**：
   - 带拉丝不锈钢前面板 + 嵌入式把手 + 发泡层 + 磁性门封的冷冻大门；
   - **左右三节滚珠伸缩导轨（Telescopic Rails）**：外轨（固定内胆）、中轨（以 `0.5 ×` 抽屉位移随动！）、内轨（固连抽屉，以 `1.0 ×` 位移推进 `0..380 mm`）+ 同步传动齿轮/连杆轴（防抽屉偏斜）；
   - 下层深冷冻篮筐 + 上层独立滑动制冰/托盘篮筐 + 可调分隔板 + 紧固件。
6. **`interior_shelving`（冷藏室内搁板与保鲜果蔬抽屉，~35–45 件）**：
   - 背后双排悬臂调节齿条（金属卡槽条）；
   - 3–4 块钢化玻璃悬臂搁板（铝制前包边 + 左右金属悬臂挂钩支架，支持 1 块滑动折叠半层板）；
   - 2 个透明变温/高湿果蔬抽屉（含湿度调节滑阀）+ 顶部 LED 匀光灯带导光罩。
7. **`ice_water_system`（自动制冰机与净水系统，~25–35 件）**：
   - 自动制冰机模块（压铸铝冰模托盘 + 脱冰拨爪轴 `1-DOF` 旋转 + 驱动电机齿轮箱 + 满冰探测感应臂 + 进水杯 + 外壳）+ 独立储冰盒；
   - 旋拧式滤芯净水器（滤芯筒 + 滤座 + PE 供水管路与快插接头）。
8. **`electronics_controls`（变频主控、门显与线束，~25–35 件）**：
   - 底部/背部带铝散热鳍片的变频压缩机驱动 PCB 与主控 PCB（电容、电感、继电器、接插件细节）+ 阻燃保护盒；
   - 右门/内侧操控显示面板 PCB + 门开关干簧管/微动开关；
   - 穿过顶铰链空心孔道的主线束与分线扎带卡扣。

## 2. 纯数学真源（`src/kin.js`，零 Three.js）与实时 2D 工程仪表
- 接收物理输入：`crankAngle`（压缩机曲轴角）、`rpm`（压缩机变频转速 `1200–4500 RPM`）、`leftDoor`（`0..1` → `0°..105°`）、`rightDoor`（`0..1` → `0°..105°`）、`freezerDrawer`（`0..1` → `0..380 mm`）、`crisperDrawer`（`0..1`）、`damper`（`0..1` 电动风门开度）、`iceHarvest`（`0..1` 脱冰拨爪周期）、`ambientTempC`（`16..43 °C` 极限试错滑块）。
- 精确输出：
  - 压缩机解析滑块曲柄（拦截正弦假活塞）；
  - Condenser / 双蒸发器风扇连续角；
  - 左右门 1-DOF 铰链角 + **翻转中梁分段角度函数**；
  - 冷冻抽屉三节滑轨 `0 / 0.5s / 1.0s` 行程 + 同步齿轮角；
  - **简化蒸气压缩制冷循环热力学读数**（R600a 蒸发压力/温度、冷凝压力/温度、COP、制冷量 W、压缩机功率 W，随 `rpm` 与 `ambientTempC` 实时变化！）。
- **实时 2D 工程曲线（由 `kin.js` 同步重绘）**：
  - 主读数：`RPM` / `COP` / `冷藏 4.0°C · 冷冻 -18.0°C`；
  - 动态 2D **R600a 压焓图（P-h 循环闭合图）** + 制冷/化霜温度与风扇状态条；
  - 玻璃透视追踪：点击压缩机/蒸发器可切为高透玻璃壳观察内部活塞往复与热/冷管路单一强调色高亮！
  - 双模式切换：纯净实验室 ↔ `C` 键三栏 SolidWorks CAD 工作台 + 紧固件免剖切 45° 剖面 + 正交工程四视图 + `setStripShell(enabled)`（一键剥离外壳与保温层直看内部热工管路，对照 `hero_ref`！）+ 全部 8 个子总成动态脏重绘 3D 缩略图与 `setStandaloneExplode`。

## 3. 材质（`procedural-pbr` v2.1.0 6 通道）与字体
- 使用 `procedural-pbr` v2.1.0 生成并嵌入 **6 套共 36 张无损母图**（并写逐字节离线重建单测）：
  1. `brushed_stainless_steel`（拉丝不锈钢外壳/门板）
  2. `dark_anodized_titanium`（钛灰把手/门框/装饰件）
  3. `raw_brazed_copper`（制冷铜管/冷凝器）
  4. `machined_brass_alloy`（干燥过滤器/阀体/轴套）
  5. `galvanized_chassis_steel`（镀锌底座/冲压压缩机壳）
  6. `matte_rubber_foam`（磁性门封/减振垫圈/保温发泡）
  （玻璃搁板/透明瓶框使用 `MeshPhysicalMaterial` 真实 `transmission` / `ior`。）
- 复用 `refs/*.woff2` 基础字体，并调用 `check-fonts-and-gif.mjs` 用 `fontTools` 检查全部 UI/BOM 中文字符覆盖率，若有缺字立即从 `/root/autodl-tmp/dactyl-rubik-cad-codex/.runtime/noto.ttf` 生成 `refs/appliance.woff2` 并内嵌，确保零豆腐块！

## 4. 验收硬门禁（`npm test` + `npm run verify:gpu`）
- 使用 Skill v4 扁平 `Float64Array` `spatial-audit.mjs` + `profiles/appliance-thermal.json`：
  - 装配态 `overlaps = 0`（`exemptPairs = 0`）、`floating = 0`（4 只接地脚/滚轮连通）、`validateCoaxialPairs = []`；
  - **全轨迹 100 步爆炸**（`ALL` + 全部 8 个独立子总成）`hits = 0`、`minTerminalGapMm ≥ 3.0 mm`、同轴拔出零侧移零回退；
  - **耦合极端工况 + 初开态**：`leftDoor = 0.08`（中梁翻转中段，验证零穿门框/右门！）、`leftDoor = 1 + rightDoor = 1 + freezerDrawer = 1`、压缩机曲轴 360° 解析闭合；
  - 机械与空间反向故障注入 100% 拦截（含深孔脱离安全偏移、正弦假活塞、门轴越权 Swing、中梁卡死不折叠、抽屉脱轨、断链冻结、NaN）；
  - 全三角形 Metric UV0 100% 有限非退化；字体 `cmap` 100% 覆盖；离线单 HTML `< 10 MB` 零外链；36 张 PBR 逐字节重建。
- **RTX 4080 SUPER 真 GPU 验收（`captures/final/`，必须 `flock -w 1800 /tmp/autodl-gpu.lock`）**：
  - 输出 **12–14 张 1280×720 高清 PNG**（纯净 Hero、剥壳热工全景、开门+中梁翻转+抽屉拉出微距、压缩机舱微距、全机 35%/65%/100% 爆炸、核心子总成独立爆炸×5、三栏 CAD 工作台、压缩机/整机免剖切剖面、正交四视图）+ `contact-sheet.png` + `beats.png` + `transitions-200ms.png` + **120 帧 20fps `rgb24` 闭环高清 GIF**（反向解码断言首尾像素完全一致）+ `verification.json`。
  - 尽可能对重复紧固件/翅片使用合理分组或 `InstancedMesh` 控制 `drawCalls`。
