# 工程任务工单：AEGIS-M2A — 旗舰现代楔形炮塔主战坦克（阶段 2 — 楔形复合装甲、侧裙、观瞄与终版收官）

> 在阶段 1 全部通过的 `/root/autodl-tmp/aegis-m2a-cad-codex` 底座上继续精雕（保留阶段 1 全部 7 大核心总成、PBR 材质、UI 与审计器）。
> 参考图：`refs/aegis_m2a_hero_ref.jpg` & `refs/aegis_m2a_macro_ref.jpg`。`npm run verify:gpu` 必须包裹 `flock -w 1800 /tmp/autodl-gpu.lock`。

## 1. 阶段 2 新增 2 大精细子总成（全机跃升至 `620–820+` 件，9 大可独立取出子总成）
1. **`armor_turret_shell`（楔形复合装甲炮塔壳、侧裙与外部附件，~110–140 件）**：
   - 标志性前部**多面楔形间隙复合装甲（Arrowhead Wedge Armor）**（外斜装甲板 + 内部 NERA 夹层模块，可独立炸开展示复合结构！）+ 左右炮塔侧装甲 + 带舱口真实开洞的顶甲板 + 尾舱储物栅栏（Bustle Rack）；
   - 防盾装甲（Gun Mantlet，随火炮 `1-DOF` 俯仰联动）；
   - 车体左右 **分段铰接式 NERA 重型侧裙板**（支持 `setStripShell(true)` 一键剥离/掀开对照 `hero_ref`！）；
   - 首上附加复合装甲块、前后挡泥板、车灯护罩、拖曳钩环、发动机舱顶可掀开散热百叶护栅、双侧 4×2 烟幕弹发射器（16 管带支架）。
2. **`optics_crew_hatches`（观瞄火控、舱盖与乘员工位，~65–85 件）**：
   - **车长周视独立热像仪（CITV Panoramic Sight）**：独立 `1-DOF` 360° 水平旋转 + 俯仰光学镜窗；
   - **炮长主瞄准镜（EMES Primary Sight）**：带可开合装甲保护门 + 多透镜光学窗口；
   - 车长 / 装填手 / 驾驶员 **3 具 `1-DOF` 铰接/平推装甲舱盖**（含潜望镜环与**双重归属**内衬缓冲垫，整车开盖/爆炸随装甲壳，独立取出归 `optics_crew_hatches`！）；
   - 炮塔顶机枪架、双通信天线底座、驾驶员座椅 + 方向轭 + 仪表盒、车长/炮长座椅与火控手柄。

## 2. 终版验收（`npm test` + `npm run verify:gpu`）
- 全部 9 大子总成接入动态脏重绘 3D 缩略图与 `setStandaloneExplode`；
- 全机 `620+` 件 `overlaps = 0`（`exemptPairs = 0`）、`floating = 0`、`ALL` + 全部 9 个独立子总成 100 步爆炸 `hits = 0`、`minTerminalGapMm ≥ 3.0 mm`；
- 耦合极端工况与初开态：`hatchOpen = 0.12`、炮塔转 `±90°/180°` + 满俯角 `-9°` / 满仰角 `+20°` + 满后坐 `fireRecoil = 1` + 侧裙掀开；双重归属单测（舱盖内衬随舱盖轴）；
- 字体 `cmap` 覆盖、36 张 PBR 逐字节重建、单 HTML `< 10 MB` 零外链；
- 终版 RTX 4080 SUPER 验收（`captures/final/`）：**14–16 张 1280×720 PNG**（完整装配 Hero、剥裙/掀盖机械全景对照 `hero_ref`、炮塔座圈+火炮驻退微距对照 `macro_ref`、全车 35%/65%/100% 爆炸、核心子总成独立爆炸×6、三栏 CAD 工作台、炮塔/动力包免剖切剖面、正交四视图）+ `contact-sheet.png` + `beats.png` + `transitions-200ms.png` + **120 帧 20fps `rgb24` 闭环 GIF**（反向解码断言首尾一致）+ `verification.json`（含 `drawCalls` / `triangles` / `offlineBytes` / `sha256`）。

## 3. 互斥锁防重入补充要求
请将 `package.json` 中的 `verify:gpu` / `verify:phase1` 改为可重入锁脚本（可参考 `scripts/gpu-lock-ref.sh`，在已持有 `/tmp/autodl-gpu.lock` 的父进程下直接执行，避免嵌套 `flock` 死锁），或保留无锁命令交由外层启动器加锁。
