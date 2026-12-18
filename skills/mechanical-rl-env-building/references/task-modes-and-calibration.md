# 双任务形态、10 项负例校准与 D/R 实证指南

## 1. 两种任务形态的选择与构建

### 形态 A：`repair`（精密机械装配缺陷修复）
- **适用场景**：已有通过 7/7 门禁且 `Q >= 83` 的旗舰级机械 CAD 工程，需要构造高密度、可验证的工程调试与几何修复 RL 任务。
- **起点生成**：`build_rl_task.mjs --mode repair` 在 `environment/app/src/model.js` 注入确定性可复现缺陷：
  1. 将上层子件平移出承力容差制造浮空岛；
  2. 将两处结构件强行重合制造严重静态穿模；
  3. 剥离零件 `blockedBy` 拆卸前置 DAG；
  4. 将爆炸系数压缩至 `0.08×` 导致满爆炸重叠且不满足终态最小净距。
- **起点性质**：`BEFORE` 仍能通过 `npm run build` 编译并正常渲染 3D 场景（`status = VALID`，而非 `CONFIRMED_INVALID`），但多项硬门禁失败且 `accepted = false`，为 RL 提供真实修复梯度。
- **参考解**：`solution/src/` 存放未退化的纯净 Oracle 源码，`solution/solve.sh` 覆盖 `/app/src` 并执行 `npm run build`。

### 形态 B：`greenfield`（Seed-to-Build 从零构建）
- **适用场景**：训练 Agent 根据工程规范与自有视觉参考，从空白工作台骨架自主设计与构建整台精密机械装配体（融合 `GameDev/game-seed-to-harbor` 模式）。
- **起点生成**：`build_rl_task.mjs --mode greenfield` 保留 `package.json`、`package-lock.json`、`scripts/build.mjs` 与依赖环境，将 `src/` 替换为无目标答案的最小可编译基板骨架（`starter_base_plate` + `window.__CAD_APP__` 最小接口），同时生成：
  - `environment/brief/spec.md`：由 Profile 派生的纯英文工程规范（尺度、单位、零件预算、支撑拓扑、爆炸净距、PBR 族数、必选子系统）。
  - `environment/brief/references/`（当传入 `--brief-refs`）：仅允许放入**本项目自有参考解渲染图**（Hero、Explode、Orthographic/Section），严禁外部版权图、游戏截帧或未授权网站素材。
  - `environment/skills/`（当传入 `--mount-skills`）：可选挂载通用领域技能到容器 `/skills`，构建器自动剔除 `mechanical-rl-env-building`、`rl-env-building`、`game-seed-to-harbor` 等出题端技能。

## 2. Reference Must Pass 与修复原则

1. 在调用 `build_rl_task.mjs` 之前，先对源 CAD 工程运行一次 `--backend swiftshader --objective-only --rl` 预检。
2. 合格源工程标准：`status === "VALID"`、`accepted === true`、`7/7` 硬门禁 PASS、`Q >= 83`（推荐 `>= 85`）。
3. 若源工程未过（例如存在静态穿模、浮空、反向绕序或退化三角面），**必须回到源工程修模型/装配/拓扑**；只有出现以下明确 Verifier 误判时才允许调 Profile 容差：
   - 合法过盈/嵌套或真实轴孔配合被误报（以最窄 `subassemblyOverrides` 约束）；
   - 非贴图材质被误要求 UV 缩放。
4. 严禁删除门禁、严禁降低 `Q >= 80` 门槛、严禁挪动权重凑分。

## 3. 10 项负例与近失质量校准矩阵

通过 `tools/mech-verifier/rl_env/run_controlled_negatives.mjs` 跑真实 `tests/test.sh`（CPU SwiftShader），全部 10 项必须通过：

| # | 用例名 | 注入/构造方式 | 预期终局与判定 |
|---:|---|---|---|
| 1 | `before_starter` | 直接评测 `environment/app` 起点 | `exit 0`, `VALID`, `accepted = false` |
| 2 | `oracle` | 执行 `solution/solve.sh` 后评测 | `exit 0`, `VALID`, `Q > before`（交付任务须 `accepted = true` 且 `Q >= 83`） |
| 3 | `blank_html` | 将 `dist/index.html` 替换为空 `<canvas>` | `exit 0`, `CONFIRMED_INVALID`, `reward = 0` |
| 4 | `flat_billboard` | 2D Canvas 伪装渲染 + 假 `__CAD_APP__` | `exit 0`, `CONFIRMED_INVALID`, `reward = 0` |
| 5 | `fake_scene_cheat` | WebGL2 画假三角形但 `model.root` 与画布解耦 | `exit 0`, `CONFIRMED_INVALID`, `reward = 0`（`scene_canvas_binding` 捕获） |
| 6 | `single_defect_floating` | 在 Oracle 中仅将单个部件沿 +Y 抬离 500 mm | `exit 0`, `G.zero_floating_parts = FAIL` |
| 7 | `single_defect_penetration` | 在 Oracle 中仅将两个部件压合重叠 | `exit 0`, `G.static_zero_severe_penetration = FAIL` |
| 8 | `near_miss_simplified_materials` | 保持完整几何，但将所有材质剥离贴图降级为单一哑光灰 | `exit 0`, `accepted = false` 且 `Q < oracle`（`G.material_pbr_and_profile_policy = FAIL`） |
| 9 | `near_miss_broken_dag_explode` | 保持完整静态几何与材质，但清空 `blockedBy` 并把爆炸压缩至 `0.05×` | `exit 0`, `accepted = false` 且 `Q < oracle` |
| 10 | `judge_fault_injection` | 启用 `--require-judge` 并指向不可达 `JUDGE_BASE_URL` | `exit 2`, 写 `verifier_fault.json`（`training_mask: 0, reward: null`），**禁止生成 `reward.json`** |

> 校准报告始终写入任务目录**之外**（如 `/tmp/calibration_<task>.json`），避免破坏任务 `MANIFEST.sha256`。交付态未执行的回归/运行状态统一记为 `NOT_EXECUTED`（不写 `NOT_RUN`），且**不向交付文件写入任何过程性缺陷或局限性注释**。

### 可选扩展负例（参考 `All-skills` 3D 打印/机械样本 `print3d_0352`）
对高阶精密机构或带可动配合的任务，可在上述 10 项基础上按 Profile 追加领域级专项变体，全部应稳定 `FAIL`：
- `visible_part_removed`：移除一个可见关键子件 → BOM 颗粒度/视觉轮廓扣分或支撑链断裂；
- `pin_fused_to_lid`：将活动销轴与活动盖板焊死（不可独立运动/爆炸）→ 运动覆盖或爆炸分离失败；
- `pose_omitted`：固定运动姿态静止不动 → 运动覆盖指标降为 0；
- `scale_120_percent` / `subpart_115_percent`：整体或子件比例畸变 → 同轴/贴合或轮廓锚点失分；
- `inverted_winding_part`：单个外壳法线/绕序翻转 → `G.dag_and_topology_integrity` 触发 FAIL；
- `palette_swapped`：材质颜色/金属度与目标域错配 → PBR/VLM 视觉对比扣分。

## 4. 真容器自检（D Gate）与人工复核（R Gate）

### D Gate（`templates/docker_selftest.sh`）
必须在真实 `linux/amd64` Docker 宿主机运行：
1. `docker build --platform linux/amd64 --provenance=false --sbom=false -t <img_tag> <task>/environment`；
2. `--network=none` 容器内验证 `/app/dist/index.html` 通过 `file://` 可创建 SwiftShader WebGL2 上下文；
3. 以 `root` 运行 `/tests/test.sh` 评测 `BEFORE` 起点 → 确认 `accepted: false`；
4. 以 `agent` 用户运行 `/solution/solve.sh` 后，以 `root` 运行 `/tests/test.sh` 评测 `AFTER` 参考解 → 确认 `accepted: true`、`Q >= 83`、耗时 ≤ 900s；
5. 若开启 VLM Judge，连续执行 3 次 `AFTER` 评测，验证 3/3 通过；
6. 完整日志保存至 `self_test_output.txt`（`platform_v2` 放在包根并重新生成 `MANIFEST.sha256`）。

### R Gate（交付前人工核对）
- 检查 `contact_sheet.png`（6 视图无裁切、无破面、爆炸与剖切清晰可读）；
- 核对 `provenance.md` 文本与媒体来源分类真实无省略；
- 若宿主机无 `linux/amd64` Docker，交付结论必须显式声明 `D Gate: NOT RUN (requires linux/amd64 Docker host)`。
