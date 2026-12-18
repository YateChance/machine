# 交付渠道契约（platform_v2 / qwen / lab_v1）

每个 RL 任务在开始构建前必须声明唯一交付渠道（内部参数 `--channel`），**严禁混用两个渠道的规则**，且**严禁在任何交付文件（`instruction.md`、`task.toml`、`provenance.md`、JSON 注释等）中出现渠道名、`CHANNEL:` 标记或接收方名称**。

## 1. 三渠道规则对比

| 维度 | `platform_v2`（单任务默认） | `qwen`（批量数据集） | `lab_v1`（非压缩 Harbor） |
|---|---|---|---|
| **交付单元** | 单任务压缩包 `<task>-harbor.tar.gz` | 批次目录 `<batch>/` 含 `meta.jsonl`、`batch.json`、`MANIFEST.sha256`、`reports/quality_report.md`、`tasks/<id>/` | 非压缩目录 `submission/tasks/<name>/` + `evidence/` + `SHA256SUMS`（包内禁嵌套压缩包） |
| **容器架构** | 仅 `linux/amd64`（`FROM --platform=linux/amd64`），禁用 GPU（`CUDA_VISIBLE_DEVICES=""`） | `linux/amd64` 固定镜像摘要与锁定依赖 | 单 Dockerfile 同时兼容 `linux/amd64` 与 `linux/arm64`（不写 `--platform`） |
| **Dockerfile 末行用户** | `USER agent` | `USER agent` | `USER root`（Agent 身份由 `task.toml` 的 `[agent].user = "agent"` 控制） |
| **`task.toml` 形态** | `name = "org/<task>"`，`docker_image = "TO_BE_SET"`，`cpus = 16`，`memory_mb = 16384`，`agent = 7200s`，`verifier = 1800s`（无 `reward_type`） | Harbor 0.24 形态：`[task] name = "org/<task>"`, `reward_type = "binary"`；`[environment] workdir = "/app"`, `network_mode = "no-network"`；`[verifier] network_mode = "public"`；`[metadata] version = "1.0.0"`, `task_type = "cad_assembly"`；与 `runtime_policy.json` 严格一致 | `name = "org/<task>"`，`reward_type = "binary"`，`[agent]`/`[environment]`/`[verifier]` 三表均显式写 `network_mode = "no-network"` |
| **运行与验证入口** | `solution/solve.sh` + `tests/test.sh` | 额外提供 `runner/{run.sh,reset.sh,replay_reference.sh,grade.sh}` 与 `runtime_policy.json` | `solution/solve.sh` + `tests/test.sh` |
| **奖励输出** | `reward.json` + `metrics.json`；故障时无 `reward.json`，写 `verifier_fault.json`（exit 2） | `reward.json`（含 `status: PASS/FAIL/UNAVAILABLE`、`q`、`gates`、`rows`）+ `metrics.json`；不可用不写成 0 | `reward.txt`（`1`/`0`）+ `score.json`（故障写 `EVALUATION_FAULT`、`reward: null`、`training_mask: 0`） |
| **体积上限** | 非 `environment/` `< 10 MiB`（P-Z1），整包解压 `< 200 MiB`（P-Z2），`task.toml < 1 MiB` | `MANIFEST.sha256` 闭环覆盖全部非输出文件 | 无多余缓存/构建过程文件 |
| **来源与自检文件** | 根目录附 `provenance.md`（P-C1/P-C2）与真容器 `self_test_output.txt`（P-S5） | `README.md`、`references/manifest.json`、`evidence/views.json`、`regression/{cases.json,run_case.sh}`、`records/runs/run_0001..0004/`、`tests/records/reference_grades.json`（禁止交付 `FREEZE.json` / `REWORK_LOG.md` / `KNOWN_LIMITATIONS.md` / `records/authoring/`） | 外部 `evidence/` 放运行记录与任务卡，绝不放进 `tasks/<name>/` |

## 2. 渠道门禁分层（S / C / D / R）

交付汇报必须逐类给出真实状态，**严禁把静态检查通过当成容器自检通过**：

- **S（Static Hygiene Gate）**：由 `tools/mech-verifier/rl_env/check_task_hygiene.mjs` 机器判定：
  - 必需文件齐全、脚本具备可执行权限（`chmod +x`）；
  - 零符号链接、零 `.DS_Store` / `__MACOSX` / `__pycache__` / `*.pyc` / `node_modules` / `.git`；
  - `MANIFEST.sha256` 闭环零缺失、零多余、零哈希漂移；
  - 公开文本（`instruction.md`、`task.toml`、`environment/brief/**`）纯英文、零凭据/路径/内部工具/渠道名泄露；
  - Rubric 通过 10/90 整数权重与 0–4 锚点结构校验；
  - 体积预算全部达标（`< 10 MiB` 非环境区、`< 200 MiB` 整包）。
- **C（Calibration Gate）**：由 `tools/mech-verifier/rl_env/run_controlled_negatives.mjs` 在真实 CPU SwiftShader 环境下执行 10 项负例与近失控制实验，10/10 通过。
- **D（Docker Self-Test Gate）**：由 `templates/docker_selftest.sh` 在真实 `linux/amd64` Docker 宿主机上完成：
  1. `docker build --platform linux/amd64 --provenance=false --sbom=false`；
  2. 容器断网（`--network=none`）下运行 `file://` WebGL2 探针；
  3. 初始 `BEFORE` 状态运行 `tests/test.sh` → `accepted: false`（`0`）；
  4. 以 `agent` 用户执行 `solution/solve.sh` 后重跑 `tests/test.sh` → `accepted: true`（`1`），记录耗时（须 ≤ `[verifier].timeout_sec / 2`）；
  5. 若启用 VLM Judge，连续 3 次评定参考解全部通过，输出落盘 `self_test_output.txt`。
- **R（Human Visual & Rights Review）**：人工复核 3×2 `contact_sheet.png` 视觉质量、`provenance.md` 版权合规与任务难度多样性。

## 3. `qwen` 批次布局规范（对齐 2026-11-21 交付标准）

使用 `scripts/build_qwen_batch.mjs` 生成与校验（`--validate`）标准批次目录：

```text
<batch>/
  meta.jsonl                  # UTF-8 / LF / 无 BOM / 无空行；根相对路径 tasks/<id>/...；含 task_dir、status="submitted" 与 10 个标准 files 键
  batch.json                  # batch_id, task_count, accepted_count: null, task_categories, task_type_counts, rework_round, freeze{version,frozen_at,manifest}, reports{quality}
  README.md                   # 中性事实索引（分类与数量、目录布局、校验命令；严禁写缺口/局限性/过程记录）
  MANIFEST.sha256             # 覆盖批次内除自身与 output/ 外全部文件
  reports/
    quality_report.md         # "# Quality report" + 批次概况 + 每类任务表（严格中性，无返工流水）
  tasks/<task_id>/
    task.toml
    instruction.md            # 纯英文简洁工程说明（不泄露内部评分公式与 training_mask）
    runtime_policy.json
    environment/
      Dockerfile
      app/
      brief/                  # 可选（greenfield 必含）
    runner/
      run.sh / reset.sh / replay_reference.sh / grade.sh
    regression/
      cases.json              # qualified / wrong_solution / constraint_violation / evaluator_unavailable
      run_case.sh
    solution/
      solve.sh / src/
    tests/
      test.sh / verifier/
      records/reference_grades.json
    references/
      manifest.json           # source[], frames[], processing[]
    evidence/
      views.json              # overview / key_local / supplementary / reopen 四类视角
    records/
      runs/run_0001..0004/    # 4 类回归运行记录；未执行标 NOT_EXECUTED，未跑真容器 image_id 必为 null
        run.json / trace.jsonl
    MANIFEST.sha256
```

- **10 个标准 `files` 键**（全部使用根相对路径 `tasks/<id>/...`）：`instruction`、`config`、`build`、`deps_lock`（数组）、`runner`、`runtime_policy`、`verifier`、`tests`、`reference_solution`、`hash_manifest`。
- **`visibility.public`**：仅含 `instruction.md`、`environment/`、`references/manifest.json`，**严禁**暴露 `tests/`、`solution/`、`regression/`、`records/`、`evidence/`。
- **Zip 打包规则**：顶层直接为 `meta.jsonl batch.json MANIFEST.sha256 README.md reports tasks`，**禁止多套一层外包目录**，以确保平台按批次根目录直接解析 `meta.jsonl` 路径。
