# Precision Mechanical CAD, Skills & Harbor RL Environments (`mechine`)

本仓库归档了围绕 **Three.js 精密机械与硬表面 CAD 装配** 的全套资产，包括：

1. **领域建模与 RL 环境构建 Skills (`skills/`)**：覆盖从多领域精密装配建构、程序化 PBR 材质反演，到多渠道 Harbor RL 环境生成与红队校准的完整工程规范。
2. **13 个已完成的精密机械 CAD 装配模型 (`models/`)**：包含完整可复现源码、Shipped PBR 材质贴图以及**单文件离线可交互 HTML 预览包**（`dist/index.html`）。
3. **零信任 Dual-BVH Verifier 与 Harbor RL 环境 (`rl-env/`)**：包含纯 ESM 双 BVH 几何干涉引擎、CPU SwiftShader 黑盒浏览器审计器、10/90 四支柱评分器、3 个已构建校准的 Repair Harbor 任务、`hydesign-apex-v12-rl` 独立任务，以及 9 个跨领域模型的 v3 实测审计报告与六视图 `contact_sheet.png`。

---

## 目录结构

```text
mechine/
├── README.md                              # 本说明文档
├── .gitignore                             # 忽略 node_modules/.runtime/重复打包的 .tar.gz 等
├── skills/                                # 精密机械建模与 RL 环境构建 Skill 集合
│   ├── mechanical-assembly-cad/           # 核心建模 Skill v4.5（7 份内核 + 10 领域 Profile + Trait + 审计模板）
│   ├── mechanical-rl-env-building/        # RL 环境构建 Skill（3 渠道规范 + TB 4.1 级 12 项红队校准）
│   ├── procedural-pbr/                    # 配套程序化 PBR 材质反演与生成 Skill
│   ├── threejs-cad-assembly/              # 早期 CAD 装配工作台基础 Skill
│   └── threejs-physical-spatial-scene/    # 配套现实物理空间与榫卯/家具建模 Skill
├── models/                                # 13 个精密机械 Three.js CAD 装配模型（源码 + Shipped PBR + 离线 HTML）
│   ├── aegis-m2a/
│   ├── aero-h400/
│   ├── apex-f1r/
│   ├── apex-v12-supercar-v3/              # 收录最新 v3 版本
│   ├── chronodex-rubik/
│   ├── cryo-pro-720/
│   ├── dactyl-rubik/
│   ├── dex-hand/
│   ├── helios-arm/
│   ├── hero-props-suite/
│   ├── hyperion-bc09/
│   ├── kestrel-er12/
│   └── pyro-600/
└── rl-env/                                # 零信任 Verifier 与 Harbor RL 环境全套资产
    ├── mech-verifier/                     # v3.2 Dual-BVH + CPU SwiftShader Verifier & Harbor 构建/校准工具链
    ├── rl_tasks/                          # 3 个已生成的 Harbor Repair 任务 + v3.2 校准报告
    ├── hydesign-apex-v12-rl/              # APEX V12 GT 装配修复独立 Harbor RL 环境
    ├── audits_v3/                         # 9 个模型的跨项目 v3 实测审计报告与六视图 contact_sheet
    └── dist/                              # （本地可存放打包好的 *-harbor.tar.gz；Git 默认忽略，可由脚本一键复现）
```

---

## 1. Skills 说明 (`skills/`)

| Skill 目录 | 定位与核心内容 |
| :--- | :--- |
| `skills/mechanical-assembly-cad/` | **核心建模 Skill（v4.5，兼容 v4.0）**：通用 7 份内核（分阶段精雕、单真源架构、运动与物理、空间审计、工作台与 UI、硬表面 Lookdev、PBR/UV 交付门禁）+ 10 个领域 Profile（`precision-mechanism`、`ground-vehicle`、`spacecraft-starship`、`mech-weapon-gear`、`hero-prop-kit`、`aircraft-rotorcraft`、`appliance-thermal`、`furniture-joinery`、`indoor-architecture`、`generic-fallback`）+ 可组合 Trait + 自动化审计模板与回归测试。 |
| `skills/mechanical-rl-env-building/` | **RL 环境构建 Skill**：将 `mechanical-assembly-cad` 项目与 `mech-verifier` 转化为可在 CPU-Only Harbor 容器端到端运行的 RL 环境。支持 `repair` / `greenfield` 双模式、`platform_v2` / `qwen` / `lab_v1` 三交付渠道、固定 10/90 四支柱评分、三态终局契约与 Terminal-Bench 4.1 级 12 项负例/红队反作弊校准。 |
| `skills/procedural-pbr/` | **程序化 PBR 材质 Skill**：从文本或本地参考反演可编辑的 TypeScript 程序化贴图生成器，导出六通道 PBR 贴图并支持离线重建。 |
| `skills/threejs-cad-assembly/` | **早期 CAD 装配工作台基础 Skill**：百级细粒度 BOM 拆解、Socket/Mate 配合、分级轴向爆炸与前置依赖 DAG 拆装规范。 |
| `skills/threejs-physical-spatial-scene/` | **现实物理场景与家具结构 Skill**：人体工学比例、榫卯/五金板式家具结构、2D/3D 联动与刚体/关节约束。 |

---

## 2. 已完成精密机械模型清单 (`models/`)

共收录 **13 个**独立精密机械装配工程（注：`apex-v12-supercar` 收录最新 **v3** 版本；为控制仓库体积，各模型均保留完整可重建源码、`pbr/shipped` 或 `materials/` 终版材质以及单文件离线 `dist/index.html`，不包含 `.runtime`、`captures`、`node_modules` 及中间 PBR 拟合缓存 `pbr/work`、`pbr/fits`）。

所有模型均可通过浏览器**直接双击打开 `models/<name>/dist/index.html`** 进行离线 3D 交互、爆炸视图、剖切与拆装体验。

| 模型目录 | 类型 / 所属 Profile | 零件数 / 三角面数 | v3 Verifier 实测 (`Q` / 门禁) | 离线预览入口 |
| :--- | :--- | :---: | :---: | :--- |
| `hyperion-bc09` | 太空战列巡洋舰 (`spacecraft-starship`) | 561 / 953,624 | **94.56** · `7/7 PASS` (`accepted`) | `models/hyperion-bc09/dist/index.html` |
| `kestrel-er12` | 机甲 / 外骨骼装备 (`mech-weapon-gear`) | 384 / 435,832 | **91.69** · `7/7 PASS` (`accepted`) | `models/kestrel-er12/dist/index.html` |
| `apex-f1r` | F1 赛车 (`ground-vehicle`) | 557 / 866,256 | **88.86** · `7/7 PASS` (`accepted`) | `models/apex-f1r/dist/index.html` |
| `cryo-pro-720` | 工业制冷冰箱 (`appliance-thermal`) | 405 / 188,934 | **86.00** · `7/7 PASS` (`accepted`) | `models/cryo-pro-720/dist/index.html` |
| `pyro-600` | 工业热工烤炉 (`appliance-thermal`) | 384 / 242,742 | 89.90 · `6/7` (`G.static_zero_severe_penetration`) | `models/pyro-600/dist/index.html` |
| `aegis-m2a` | 轮式步战车 / 装甲车 (`ground-vehicle`) | 904 / 1,160,356 | 89.79 · `6/7` (`G.dag_and_topology_integrity`) | `models/aegis-m2a/dist/index.html` |
| `aero-h400` | 旋翼直升机 (`aircraft-rotorcraft`) | 693 / 669,368 | 85.06 · `5/7` (`floating` / `topology`) | `models/aero-h400/dist/index.html` |
| `hero-props-suite` | Hero Props 10 件套 (`hero-prop-kit`) | 638 / 1,106,552 | 84.82 · `6/7` (`G.dag_and_topology_integrity`) | `models/hero-props-suite/dist/index.html` |
| `apex-v12-supercar-v3` | V12 赛博超跑 v3 (`ground-vehicle`) | 966 / 1,233,184 | 77.89 · `4/7` | `models/apex-v12-supercar-v3/dist/index.html` |
| `chronodex-rubik` | Chronodex v5 精密机械魔方钟表 (`precision-mechanism`) | 早期批次 | 未纳入 v3 跨项目批次 | `models/chronodex-rubik/dist/index.html` |
| `dactyl-rubik` | 灵巧手 + 机械魔方 (`precision-mechanism`) | 早期批次 | 未纳入 v3 跨项目批次 | `models/dactyl-rubik/dist/index.html` |
| `dex-hand` | DexHand Mk4 灵巧手 (`precision-mechanism`) | 早期批次 | 未纳入 v3 跨项目批次 | `models/dex-hand/dist/index.html` |
| `helios-arm` | Helios-7 七自由度机械臂 (`precision-mechanism`) | 早期批次 | 未纳入 v3 跨项目批次 | `models/helios-arm/dist/index.html` |

> 完整 9 项跨领域实测明细见 [`rl-env/audits_v3/cross_project_audit_v3.json`](rl-env/audits_v3/cross_project_audit_v3.json)。

---

## 3. RL Env 与零信任 Verifier (`rl-env/`)

### 3.1 `rl-env/mech-verifier/`（v3.2 零信任引擎）
- **`bvh_geometry.mjs`**：纯 ESM 双 BVH 精确三角面求交与法向刺穿深度引擎（兼容 `Mesh` / `InstancedMesh`、水密性、非流形边、有向体积/法线绕序、UV0 检查）。
- **`audit_assembly.mjs`**：独立源码/装配审计（静态穿模、支撑连通 DAG、运动极值、爆炸扫掠、往返零漂移、BOM 多尺度粒度）。
- **`audit_browser_rl.mjs`**：CPU-Only SwiftShader 黑盒离线 HTML Layer 0–3 审计（零外网校验、WebGL2 绘制拦截、`scene_canvas_binding`、`anti_billboard_3d`、前景分割、PBR 通道扫描、3×2 `contact_sheet.png`）。
- **`worker_sandbox.mjs`**：Terminal-Bench 4.1 / RewardKit 风格非特权 Worker 隔离、符号链接与依赖净化、Node `--permission` 沙箱与 stdin HMAC 密封校验。
- **`score_assembly.mjs` & `mech_rubric_v3.json`**：固定 `Q = 0.10*G + 0.90*T` 四支柱 100 分制与 7 条硬门禁评分器（通过线：`Q >= 80` 且 `7/7` 硬门禁 PASS）。
- **`run_verifier.mjs`**：三态终局编排器（`VALID` / `CONFIRMED_INVALID` 返回 `exit 0` 写 `reward.json`；基础设施/Judge 故障返回 `exit 2` 写 `verifier_fault.json` 且不写 `reward.json`）。
- **`rl_env/` 工具链**：
  - `build_rl_task.mjs`：从任意已验证 CAD 工程生成自包含 Harbor RL 任务（支持 `repair` / `greenfield` 与 `platform_v2` / `qwen` / `lab_v1`）。
  - `check_task_hygiene.mjs`：静态卫生、零泄露英文文本、闭环 `MANIFEST.sha256` 与体积预算门禁。
  - `package_harbor.sh`：执行卫生校验并打包 `<task>-harbor.tar.gz` 与 SHA-256 摘要。
  - `run_controlled_negatives.mjs`：12 项端到端 CPU SwiftShader 负例、近失低质与安全红队校准套件。

### 3.2 已构建的 Harbor RL 任务与审计证据
- **`rl-env/rl_tasks/`**：包含 3 个已生成的单容器 Repair Harbor 任务（`aegis-m2a-repair`、`apex-f1r-repair`、`hyperion-bc09-repair`）以及 `apex-f1r-calibration-v32.json` 校准结果。
- **`rl-env/hydesign-apex-v12-rl/`**：APEX V12 GT 装配修复独立 Harbor RL 环境（含 `environment/`、`solution/`、`tests/`、`instruction.md`、`task.toml`、`REPORT.md`）。
- **`rl-env/audits_v3/`**：9 个跨领域模型的 v3 审计结果、指标 JSON 与六视图 `contact_sheet.png`。
- **`rl-env/dist/`**：打包生成的 `*-harbor.tar.gz` 归档不会推送到 Git（避免与 `rl-env/rl_tasks/` 重复占位），在任意机器上均可通过下方 `package_harbor.sh` 一键重新生成。

---

## 4. 快速上手

### 4.1 离线预览任意模型
直接用现代浏览器打开对应目录的离线单文件包即可（零网络依赖）：
```bash
open models/hyperion-bc09/dist/index.html
```

### 4.2 运行 Verifier 自测与单模型验证
需 Node.js 22+ 及安装好 `three`、`three-mesh-bvh`、`esbuild`、`sharp`、`playwright`（带 Chromium）的 `node_modules`：

```bash
# 1. 运行双 BVH 精确几何自测（11 项断言）
node rl-env/mech-verifier/audit_assembly.mjs --self-test

# 2. 对单个模型运行 CPU SwiftShader 客观验证
node rl-env/mech-verifier/run_verifier.mjs \
  --project models/hyperion-bc09 \
  --profile spacecraft-starship \
  --out-dir /tmp/verify_hyperion \
  --backend swiftshader --objective-only --rl
```

### 4.3 生成、卫生审计、打包与校准 Harbor RL 任务
```bash
# 1. 从已验收模型生成 Repair Harbor 任务
node rl-env/mech-verifier/rl_env/build_rl_task.mjs \
  --project models/hyperion-bc09 \
  --profile spacecraft-starship \
  --task-name hyperion-bc09-repair \
  --mode repair \
  --channel platform_v2 \
  --out /tmp/rl_tasks/hyperion-bc09-repair

# 2. 静态卫生与零泄露校验
node rl-env/mech-verifier/rl_env/check_task_hygiene.mjs /tmp/rl_tasks/hyperion-bc09-repair

# 3. 打包成单文件 Harbor 归档（.tar.gz + sha256）
bash rl-env/mech-verifier/rl_env/package_harbor.sh \
  /tmp/rl_tasks/hyperion-bc09-repair \
  rl-env/dist/hyperion-bc09-repair-harbor.tar.gz

# 4. 运行 12 项 CPU SwiftShader 负例与红队反作弊校准
node rl-env/mech-verifier/rl_env/run_controlled_negatives.mjs \
  --task /tmp/rl_tasks/hyperion-bc09-repair \
  --node-modules /path/to/node_modules \
  --out /tmp/calibration_hyperion.json
```
