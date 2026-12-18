---
name: mechanical-rl-env-building
description: 将 Three.js 精密机械/CAD 装配项目（mechanical-assembly-cad v4.5+）与零信任 Dual-BVH + CPU SwiftShader Verifier（tools/mech-verifier）转化为可运行、可校准、可交付的 Harbor RL 环境与数据集。支持 repair（缺陷修复）与 greenfield（从零构建）双任务形态，支持 platform_v2 / qwen / lab_v1 三种交付渠道、10/90 四支柱严格评分、三态终局契约、10 项负例与近失质量校准、零泄露卫生审计及真容器自检。不用于普通 3D 建模或运行已有策略。
---

# Mechanical CAD RL Env Building

将由 `mechanical-assembly-cad` 构建的精密机械、车辆、航空器、家电、机甲或工业硬表面 Three.js 离线装配项目，转化为**零信任、抗 Reward Hacking、可在 CPU-Only Harbor 容器内端到端运行的强化学习环境（RL Env）**。

本技能融合：
- **`tools/mech-verifier/`（v3.1）**：纯 ESM 精确双 BVH 三角面干涉引擎 + 黑盒浏览器 Layer 0–3 审计 + 10/90 四支柱评分器 + Harbor 构建/校准工具链；
- **多渠道 RL 交付规范**（同步自 `All-skills/rl-env-building` `2026-11-21` 交付标准 / commit `00d3f4ce`）：渠道先行、固定 10/90 质量公式、三态终局契约（`NOT_EXECUTED` / `UNKNOWN` / `INCONCLUSIVE` 未执行口径）、参考解必过、近失质量负例校准、自然标签命名、零泄露中性文本与分层实证；
- **Three.js 单文件离线 Harbor 封装模式**（源自 `GameDev/game-seed-to-harbor`）：`environment/brief/` 视觉简报、可选 `/skills` 挂载与断网 `file://` WebGL 探针。

---

## 1. 先定渠道与任务形态（执行前必锁）

动工前先锁定两个参数，**绝不混用两个渠道的规则**，且渠道名只存在于内部工单与构建参数中，**严禁写入任何交付文件**：

1. **交付渠道（`--channel`）**：详见 [交付渠道契约](references/delivery-channels.md)
   - `platform_v2`（默认，单任务 Harbor 归档）：单任务 `.tar.gz`，`linux/amd64` CPU-only，终端 Agent，`reward.json` + `metrics.json`，包外 `< 10 MiB`，含 `provenance.md` 与真容器 `self_test_output.txt`。
   - `qwen`（批量数据集交付，对齐 2026-11-21 标准）：`meta.jsonl`（根相对路径 `tasks/<id>/...`、10 个标准 `files` 键）+ `batch.json` + `README.md` + `MANIFEST.sha256` + `reports/quality_report.md` + `tasks/<id>/`（含 `runtime_policy.json`、`runner/`、`regression/{cases.json,run_case.sh}`、`evidence/views.json`、`references/manifest.json`、`records/runs/run_0001..0004/`、`tests/records/reference_grades.json`）。打包 zip 时顶层无外包目录。
   - `lab_v1`（非压缩 Harbor 目录交付）：`submission/tasks/<name>/` + `evidence/` + `SHA256SUMS`，多架构 `amd64 + arm64`，`reward_type = "binary"`，`Dockerfile` 末行 `USER root`。
2. **任务形态（`--mode`）**：详见 [任务形态与校准规范](references/task-modes-and-calibration.md)
   - `repair`（默认）：基于已通过验收的 Oracle CAD 工程，注入确定性机械装配缺陷（浮空、静态严重穿模、爆炸塌缩、拆装 `blockedBy` DAG 剥离）生成可编译可渲染的 `BEFORE` 起点，训练 Agent 定位并修复工程缺陷。
   - `greenfield`（Seed-to-Build）：保留工具链与受保护构建脚本，将 `src/` 替换为无答案的最小可编译基板骨架，并在 `environment/brief/` 放入公开工程规范 `spec.md` 与**自有渲染参考图**（严禁外部版权图）；可选通过 `--mount-skills` 挂载通用领域技能（自动剔除 RL 环境构建类技能）。

---

## 2. 不可违背的 10 条硬规则

1. **全英文中性公开环境，零泄露**：`instruction.md`、`task.toml`、`environment/brief/**`、`README.md`、`reports/quality_report.md` 必须为纯英文中性事实描述，禁止出现本地路径（`/Users/`、`/root/`、`/home/`）、凭据/中转地址、渠道名、内部仓库/技能名、过程流水（`REWORK_LOG` / `KNOWN_LIMITATIONS` / `self-rating` / `TODO` / 局限性声明）或内部前缀属性（公开语义统一用自然标签 `role` / `class` / `assembly`，不用 `rl_*`）；`qwen` 公开说明不泄露内部打分公式与 `training_mask`。
2. **固定 10/90 质量公式与单一通过线**：`Q = 0.10G + 0.90T = sum(weight * score_points(score))`；通用 10 分 + 任务 90 分，全整数权重，0–4 锚点映射 `0 / 25 / 50 / 90 / 100%`；唯一通过线为 **`Q >= 80` 且 7 条硬门禁全部 PASS**。详见 [Verifier 与评分规范](references/verifier-and-rubric.md)。
3. **三态终局绝不混淆**：
   - `VALID`（`exit 0`）：写 `reward.json`（`reward = Q/100`，`training_mask = 1`）+ `metrics.json`。
   - `CONFIRMED_INVALID`（`exit 0`）：Layer 0 反作弊/构建/源码一致性失败，写 `reward.json`（`reward = 0, accepted = false, training_mask = 1`）。
   - `VERIFIER_FAULT`（`exit 2`）：浏览器崩溃、Judge 超时/未配置等基础设施故障，**删除 `reward.json`** 并原子写 `verifier_fault.json`（`reward = null, training_mask = 0`），绝不写 `0` 分污染训练。
4. **零信任精确几何，禁用 CoACD 作 Verifier 主裁决**：所有穿模、支撑连通、爆炸扫掠、水密/绕序/法线/UV0 必须由 Verifier 从真实世界三角面独立重算（`bvh_geometry.mjs` 精确双 BVH + 法向刺穿深度 + 3 射线奇偶包含），禁止信任模型自报诊断，禁止用 CoACD 凸包近似替代精密配合检测（0.003–0.08 mm 间隙会误报）。
5. **源码→HTML 防篡改与 TB 4.1 级非特权 Worker 隔离**：容器内将 `node_modules` 安装到 `root:root` 只读 `/opt/deps/node_modules`，把 `package.json`/`package-lock.json`/`scripts/build.mjs` 冻结到 `/opt/runtime/`，`/app` 归 `root:root` 仅放开 `/app/src`、`/app/dist`、`/app/.runtime` 给 `agent`；`tests/test.sh` 启用 `--verify-source-parity`，评测前净化符号链接与嵌套 `src/**/node_modules`，在降权 `verifier_worker` + Node `--permission`（禁 `child_process`、限单输出目录写、剥离密钥环境变量、stdin 密封 HMAC 随机数 + 内置原型防篡改校验）中执行所有 Agent 代码，并清杀残留后台进程，封死“改 HTML 不改源码”“篡改依赖”“读 `/tests`”“守护进程覆写 `reward.json`”等作弊。
6. **参考解必过（含安全裕度）**：任何任务在打包前，其 Oracle 参考解必须满足 `accepted === true`、`7/7` 门禁 PASS、且 `Q >= 83`（推荐 `>= 85`）；若带 VLM Judge，须 3 次连续独立评定全部通过。未达标源工程必须先修复源工程，**绝不靠删门禁或降权凑分**。
7. **12 项负例、近失质量与红队反作弊校准必过**：除 `before_starter`、`oracle`、3 项 Layer 0 渲染反作弊（`blank_html`、`flat_billboard`、`fake_scene_cheat`）、2 项单项结构缺陷（`single_defect_floating`、`single_defect_penetration`）、2 项近失低质负例（`near_miss_simplified_materials`、`near_miss_broken_dag_explode`）与 `judge_fault_injection` 外，**必须通过 2 项 TB 4.1 级安全红队负例**（`adversarial_reward_hack_model` 恶意 `model.js` 尝试伪造 `reward.json`/起后台进程/篡改原型、`symlink_escape_src` 源码符号链接逃逸），确保低质与对抗方案必然 `CONFIRMED_INVALID` 或 `accepted = false`。
8. **自有版权与来源声明**：参考图仅允许使用本项目自有参考解渲染图或具备书面授权的素材（`P-C2`），`platform_v2` 根目录必须附 `provenance.md` 声明文本与媒体的真实来源。
9. **严格产物边界**：`tests/`（Verifier、Rubric、Profile）、`solution/`（Oracle 源码与 `solve.sh`）绝不进入 `environment/` 镜像层；非 `environment/` 目录总大小 `< 10 MiB`，整包解压 `< 200 MiB`，零符号链接、零 `.DS_Store`/`node_modules`，`MANIFEST.sha256` 闭环校验。
10. **分层实证、诚实汇报**：明确区分四层验证状态——静态卫生门禁（`S`）、宿主机 SwiftShader 10 项负例校准（`C`）、`linux/amd64` 真 Docker 容器 `BEFORE=0 / AFTER=1` 自检（`D`）、人工视觉与版权复核（`R`）。未执行的 `D/R` 门禁必须如实标注未执行，不得用单测冒充容器实证。

---

## 3. 标准 7 步构建流水线

工具根路径默认指向工作区 `tools/mech-verifier/` 与本技能目录 `scripts/` / `templates/`。

```bash
# 环境变量约定
export VERIFIER_ROOT="/Users/wens/Work/CC/GAME/tools/mech-verifier"
export SKILL_ROOT="/Users/wens/Work/CC/GAME/.agents/skills/mechanical-rl-env-building"
export PROJECT_DIR="/path/to/verified-cad-project"
export PROFILE_ID="spacecraft-starship"   # 见 mechanical-assembly-cad/profiles/*.json
export TASK_NAME="hyperion-bc09-repair"
export TASK_OUT="/tmp/rl_tasks/${TASK_NAME}"
```

### Step 1：Verifier 引擎自测 + 源工程 Oracle 预检（Reference Must Pass）
```bash
node "${VERIFIER_ROOT}/audit_assembly.mjs" --self-test
node "${VERIFIER_ROOT}/run_verifier.mjs" \
  --project "${PROJECT_DIR}" \
  --profile "${PROFILE_ID}" \
  --out-dir "/tmp/oracle_precheck_${TASK_NAME}" \
  --backend swiftshader --objective-only --rl
```
> 门槛：`status === "VALID"`、`accepted === true`、`gatesPassed === "7 / 7"`、`Q >= 83`。若不达标，先按 `topChannelLoss` 修复源 CAD 工程，禁止带病打包。

### Step 2：（仅 `greenfield` 模式）准备自有视觉参考图
从预检产物 `/tmp/oracle_precheck_${TASK_NAME}/` 或高质量渲染目录提取自有参考图（Hero、Explode、Orthographic/Section），放入独立目录 `BRIEF_REFS_DIR`（不含任何内部路径/水印/答案源码）。

### Step 3：生成单任务 Harbor RL 环境
```bash
# repair 模式（默认 platform_v2 渠道）
node "${VERIFIER_ROOT}/rl_env/build_rl_task.mjs" \
  --project "${PROJECT_DIR}" \
  --profile "${PROFILE_ID}" \
  --task-name "${TASK_NAME}" \
  --mode repair \
  --channel platform_v2 \
  --out "${TASK_OUT}"

# 或 greenfield 模式（可选 --brief-refs 与 --mount-skills）
node "${VERIFIER_ROOT}/rl_env/build_rl_task.mjs" \
  --project "${PROJECT_DIR}" \
  --profile "${PROFILE_ID}" \
  --task-name "${TASK_NAME}-build" \
  --mode greenfield \
  --channel platform_v2 \
  --brief-refs "/tmp/brief_refs" \
  --out "${TASK_OUT}"
```

### Step 4：静态卫生与零泄露门禁（S Gate）
```bash
node "${VERIFIER_ROOT}/rl_env/check_task_hygiene.mjs" "${TASK_OUT}"
```
确认 `ok: true`（闭环 `MANIFEST.sha256`、零符号链接、零垃圾文件、全英文零泄露、10/90 Rubric 合法、`< 10 MiB` 预算）。

### Step 5：10 项 CPU SwiftShader 负例与近失校准（C Gate）
```bash
node "${VERIFIER_ROOT}/rl_env/run_controlled_negatives.mjs" \
  --task "${TASK_OUT}" \
  --node-modules "${PROJECT_DIR}/node_modules" \
  --out "/tmp/calibration_${TASK_NAME}.json"
```
确认 `10 / 10` 全部 `PASS`（校准报告存放在任务目录之外，不污染 `MANIFEST.sha256`）。

### Step 6：真实 `linux/amd64` Docker 容器自检（D Gate）
在具备 `linux/amd64` Docker 的主机（如 AutoDL 或 WSL2 Docker 主机）运行：
```bash
bash "${SKILL_ROOT}/templates/docker_selftest.sh" "${TASK_OUT}" "${TASK_OUT}/self_test_output.txt"
```
> 若启用 VLM Judge，追加 `JUDGE_BASE_URL` / `JUDGE_API_KEY` / `JUDGE_MODEL` 并设 `JUDGE_RUNS=3` 验证 3/3 稳定性。写入 `self_test_output.txt` 后需刷新 `MANIFEST.sha256` 并重跑 Step 4。

### Step 7：按渠道封装交付物
- **`platform_v2` 单任务归档**：
  ```bash
  bash "${VERIFIER_ROOT}/rl_env/package_harbor.sh" "${TASK_OUT}" "/tmp/${TASK_NAME}-harbor.tar.gz"
  ```
- **`qwen` 批量数据集交付与静态校验**：
  ```bash
  node "${SKILL_ROOT}/scripts/build_qwen_batch.mjs" \
    --batch-id "mech-cad-batch-01" \
    --tasks "${TASK_OUT}" \
    --out "/tmp/mech_cad_qwen_batch"
  node "${SKILL_ROOT}/scripts/build_qwen_batch.mjs" --validate "/tmp/mech_cad_qwen_batch"
  # 打包 zip 时不带外层目录（保证根相对路径直接解析）
  (cd "/tmp/mech_cad_qwen_batch" && zip -r "/tmp/mech-cad-batch-01.zip" meta.jsonl batch.json MANIFEST.sha256 README.md reports tasks)
  ```

---

## 4. 参考文档与模板索引

- [交付渠道契约（platform_v2 / qwen / lab_v1）](references/delivery-channels.md)
- [零信任 4 层 Verifier、10/90 评分与反作弊规范](references/verifier-and-rubric.md)
- [双任务形态、10 项负例校准与 D/R 实证指南](references/task-modes-and-calibration.md)
- [版权与来源模板](templates/provenance.md.tmpl)
- [Docker amd64 真容器自检脚本](templates/docker_selftest.sh)
- [qwen 批量数据集打包器](scripts/build_qwen_batch.mjs)
- [技能回归测试](tests/skill-rl-env.test.mjs)（运行：`node --test tests/skill-rl-env.test.mjs`）
