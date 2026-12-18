# APEX V12 GT assembly repair

`dist/apex-v12-cad-harbor.tar.gz` is the single-container task. It includes the brief, image context, replacement sources, evaluator and a SHA-256 manifest. Only `environment/` is the image build context. Provide `solution/` and `tests/` separately at their respective execution stages. The image reference in `task.toml` is a deployment placeholder.

The development host needs Node 22, Python 3.11+, the locked Node dependencies at the workspace root and the matching full Chromium executable. The image installs dependencies during construction; builds and software rendering are offline at runtime.

```bash
source scripts/env.sh
python3 scripts/check_task_hygiene.py
node --test tests/unit/verifier_math.test.mjs
mkdir -p .runtime/work_before .runtime/work_oracle
cp -R environment/app/. .runtime/work_before/
cp -R environment/app/. .runtime/work_oracle/
npm --prefix .runtime/work_before run build
APP_DIR=.runtime/work_before VERIFIER_OUT_DIR=captures/before_run ./tests/test.sh --objective-only
APP_DIR=.runtime/work_oracle ./solution/solve.sh
APP_DIR=.runtime/work_oracle VERIFIER_OUT_DIR=captures/oracle_run ./tests/test.sh --objective-only
node scripts/run_controlled_negatives.mjs
bash scripts/package_harbor.sh
```

Open `.runtime/work_oracle/dist/index.html` to inspect the repaired viewer. Press `C` for the engineering controls. See `captures/oracle_run/evidence/contact_sheet.png` for the six fixed views.

The default app and result directories are `/app` and `/logs/verifier`. With no judge configuration, the score is measured points divided by 75. `--objective-only` forces that mode. Supply `JUDGE_BASE_URL` (including the API prefix), `JUDGE_API_KEY` and `JUDGE_MODEL` for the additional 25 visual points. `--require-judge` fails closed without a working endpoint. Never bake credentials into the image.

Read `reward.json` only after exit 0. `VALID` includes low-quality work; `CONFIRMED_INVALID` is a scored zero. Exit 2 leaves only fault diagnostics and any evidence already collected, not a numeric reward. `REPORT.md` records the validation boundary.
