# 工程任务工单：AERO-H400 — 旗舰四叶单发涡轴轻型直升机（阶段 2 — 雕塑机身蒙皮、座舱与终版收官）

> 在阶段 1 全部通过的 `/root/autodl-tmp/aero-h400-cad-codex` 底座上继续精雕（保留阶段 1 全部 7 大核心机械总成、PBR 材质、UI 与审计器）。
> 参考图：`refs/aero_h400_hero_ref.jpg`。`npm run verify:gpu` 必须包裹 `flock -w 1800 /tmp/autodl-gpu.lock`。

## 1. 阶段 2 新增 2 大精细子总成（全机跃升至 `560–720+` 件，9 大可独立取出子总成）
1. **`fuselage_cowlings`（雕塑外蒙皮、可拆整流罩与舱门，~100–130 件）**：
   - 多截面放样流线珍珠白机头罩、底腹锻造碳整流板、左右机身侧蒙皮（带真实门窗开洞与加强内骨，**严禁盒状积木**）；
   - **上置可拆 MGB / 涡轴发动机整流罩**（带进气口格栅、快拆卡扣螺钉与散热百叶，支持 `setStripShell(true)` 一键剥离对照 `hero_ref`！）；
   - 锥形尾梁外蒙皮 + **背脊可拆尾轴检修盖板**（剥离后露出尾传动轴与联轴器）；
   - **NACA 翼型水平安定面（带端板）+ 垂直安定面 + 防尾碰尾撬（Tail Bumper）**；
   - 全景透明曲面气泡风挡（主前风挡、顶部天窗、下视观察窗，`MeshPhysicalMaterial` 真实 `transmission` / `ior`）与雨刮器；
   - **左右 `1-DOF` 铰接驾驶舱门 + 后部滑轨客舱门**（`Prismatic` 后滑）。
2. **`cockpit_interior`（双座驾驶舱与航电内饰，~55–75 件）**：
   - 左右双抗坠毁吸能飞行员座椅（骨架 + 靠背坐垫 + 头枕 + 四点安全带与锚点）+ 后排双座；
   - 前仪表台 + 3 块玻璃 MFD 显示屏 + 备用仪表 + 遮光罩；
   - 中央航电控制台 + 顶部断路器/开关仪表板（Overhead Console）；
   - 驾驶舱门内饰板与把手（**双重归属**：独立取出归 `cockpit_interior`，整机开门与整机爆炸跟随 `fuselage_cowlings` 舱门轴！）。

## 2. 终版验收（`npm test` + `npm run verify:gpu`）
- 全部 9 大子总成接入动态脏重绘 3D 缩略图与 `setStandaloneExplode`；
- 全机 `560+` 件 `overlaps = 0`（`exemptPairs = 0`）、`floating = 0`、`ALL` + 全部 9 个独立子总成 100 步爆炸 `hits = 0`、`minTerminalGapMm ≥ 3.0 mm`；
- 耦合极端工况与初开态：`leftDoor = 0.10`、全开门 + 滑门全开 + 满总距 + 满周期距 + 满脚蹬；双重归属单测（门内饰随门轴旋转）；
- 字体 `cmap` 覆盖（如有新增字补子集）、36 张 PBR 逐字节重建、单 HTML `< 10 MB` 零外链；
- 终版 RTX 4080 SUPER 验收（`captures/final/`）：**14–16 张 1280×720 PNG**（完整装配 Hero、剥壳机械全景对照 `hero_ref`、开门+座舱+倾斜盘微距、全机 35%/65%/100% 爆炸、核心子总成独立爆炸×6、三栏 CAD 工作台、MGB/涡轴免剖切剖面、正交四视图）+ `contact-sheet.png` + `beats.png` + `transitions-200ms.png` + **120 帧 20fps `rgb24` 闭环 GIF**（反向解码断言首尾一致）+ `verification.json`（含 `drawCalls` / `triangles` / `offlineBytes` / `sha256`）。

## 3. 工程衔接补充
- 请扩展已有可重入锁脚本 `scripts/gpu-lock.sh`，支持 `final` 参数（执行 `node scripts/verify-gpu.mjs`），并将 `package.json` 的 `"verify:gpu"` 指向 `"bash scripts/gpu-lock.sh final"`（保持防嵌套 `flock` 死锁能力）。
- 阶段 1 当前 `drawCalls = 2,279`，阶段 2 新增紧固件/铆钉/重复饰件请尽量合并几何或使用 `InstancedMesh`，尽量保持整体 `drawCalls` 可控（参考告警线 `2,500`）并维持流畅帧率。
- 注意 `01-airframe` 与 `02-rotor-head`/`04-gearbox`/`05-turboshaft` 质感极佳，请保持同级金属/珍珠白/锻造碳材质水准与清晰倒角。
