# Zero-Trust Multi-Domain Mechanical CAD Verifier & Harbor RL Env (v3.2)

Profile-driven, zero-trust verification and single-container Harbor RL environment toolkit for Three.js mechanical, CAD, and hard-surface assemblies (`mechanical-assembly-cad` v4.5+), hardened with Terminal-Bench 4.1-grade RewardKit-style worker isolation.

## Components

| File | Purpose |
| :--- | :--- |
| `worker_sandbox.mjs` | RewardKit-style unprivileged worker isolation & host artifact sanitizer: rejects symlinks and nested `src/**/node_modules`, verifies frozen `/opt/runtime/{build.mjs,package.json,package-lock.json}` and immutable `/opt/deps/node_modules`, drops worker UID/GID to `verifier_worker`/`nobody`, enforces Node `--permission` (no `child_process`, exact FS allowlists), strips secret env vars, sweeps lingering daemons, and verifies stdin-sealed HMAC-SHA256 envelopes. |
| `bvh_geometry.mjs` | Pure-ESM Dual-BVH triangle-mesh engine (`Mesh` + `InstancedMesh`, multi-unit `unitToMm`, perpendicular piercing depth preventing grazing-span inflation, watertightness, non-manifold edges, signed volume / inverted winding, normals & UV0). |
| `audit_assembly.mjs` | Independent source/model auditor (`exportAuditScene()` / `createModel()` / legacy `chronodex` / `apex`): static penetration, topology/winding, non-penetrating profile-aware support DAG (`single_component` / `multi_root`), motion poses, exploded-view sweep (`0..1`), standalone isolation, roundtrip zero-drift, reversible DAG, and BOM multi-scale granularity. |
| `audit_browser_rl.mjs` | Black-box offline HTML Layer 0–3 verifier (`--backend swiftshader|auto`): `< 10 MB` offline & zero-network check, pre-init WebGL2 draw-call hooks (immune to `EffectComposer` resets), `G0.scene_canvas_binding` (hide-root pixel diff), `G0.anti_billboard_3d` (orbit parallax + 3D bbox span), visibility-diff exact foreground segmentation (never `null` on gradients), 5/6-ch PBR & UV0 live scan, interactive explode/section/quad/clay proof, and isolated-page 3×2 `contact_sheet.png`. |
| `mech_rubric_v3.json` | Universal profile-driven 4-pillar 100-pt rubric (`Q = 0.10*G + 0.90*T`, `points = [0, 0.25, 0.50, 0.90, 1.00]`, 7 hard gates). |
| `score_assembly.mjs` | Deterministic rubric scorer outputting `reward.json`, `metrics.json`, channel-loss diagnostics, and 3-state terminal verdict. |
| `run_verifier.mjs` | Unified 3-state RL verifier orchestrator (`exit 0` for `VALID` / `CONFIRMED_INVALID`, `exit 2` + `verifier_fault.json` with `training_mask: 0, reward: null` and NO `reward.json` on infrastructure/Judge faults; optional `--verify-source-parity` and `--require-judge`). |
| `rl_env/build_rl_task.mjs` | Generates a self-contained Harbor RL task (`--mode repair\|greenfield`, `--channel platform_v2\|qwen\|lab_v1`, `task.toml`, `instruction.md`, `environment/Dockerfile`, `environment/app/`, optional `environment/brief/` & `/skills`, `solution/solve.sh` Oracle, frozen `tests/verifier/`, `MANIFEST.sha256`) from any built CAD project + profile. |
| `rl_env/check_task_hygiene.mjs` | Validates Harbor layout, zero symlinks/junk, closed `MANIFEST.sha256` identity, executable scripts, pure-English zero-leak public text, 10/90 rubric integrity, and `< 10 MiB` non-env / `< 200 MiB` unpacked budgets. |
| `rl_env/package_harbor.sh` | Runs hygiene checks and packages `<task>-harbor.tar.gz` with SHA-256 digest. |
| `rl_env/run_controlled_negatives.mjs` | Executes 12 end-to-end CPU-only SwiftShader calibration cases (`before_starter`, `oracle`, `blank_html`, `flat_billboard`, `fake_scene_cheat`, `single_defect_floating`, `single_defect_penetration`, `near_miss_simplified_materials`, `near_miss_broken_dag_explode`, `judge_fault_injection`, `adversarial_reward_hack_model`, `symlink_escape_src`). |

Full RL environment construction workflow & multi-channel delivery skill: [mechanical-rl-env-building](../../.agents/skills/mechanical-rl-env-building/SKILL.md).

## Quick Usage

```bash
# 1. Self-test exact BVH engine (11 assertions)
node audit_assembly.mjs --self-test

# 2. Verify any built project (CPU SwiftShader RL mode or hardware GPU)
node run_verifier.mjs --project /path/to/project --profile ground-vehicle --out-dir /tmp/out --backend swiftshader --objective-only --rl

# 3. Build, package, and calibrate a Harbor RL task from any built project
node rl_env/build_rl_task.mjs --project /path/to/project --profile ground-vehicle --task-name my-cad-repair --out /tmp/rl_task
bash rl_env/package_harbor.sh /tmp/rl_task /tmp/my-cad-repair-harbor.tar.gz
node rl_env/run_controlled_negatives.mjs --task /tmp/rl_task --node-modules /path/to/node_modules --out /tmp/calibration.json
```
