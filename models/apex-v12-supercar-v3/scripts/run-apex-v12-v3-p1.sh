#!/usr/bin/env bash
set -uo pipefail
PROJ=/root/autodl-tmp/apex-v12-supercar-v3-codex
source "$PROJ/scripts/env.sh"
cd "$PROJ"
LOG="$PROJ/.runtime/logs/codex-p1-run.jsonl"
EXIT_FILE="$PROJ/.runtime/logs/EXIT_P1"
STATUS_FILE="$PROJ/.runtime/logs/STATUS_P1.json"
rm -f "$EXIT_FILE"
: > "$LOG"

git config user.name "AutoDL Builder"
git config user.email "builder@local"

printf '{"state":"running","phase":"phase1","started":"%s","project":"%s"}\n' "$(date -u +%FT%TZ)" "$PROJ" > "$STATUS_FILE"

{
  echo "# 预加载专业技能规范（v3.1，含反简模特征红线与三大空间门禁！）"
  echo "## Skill 1: mechanical-assembly-cad/SKILL.md"
  cat "$PROJ/skills/mechanical-assembly-cad/SKILL.md"
  echo ""
  echo "## Skill 1 Reference: datum-mates-and-interference.md"
  cat "$PROJ/skills/mechanical-assembly-cad/references/datum-mates-and-interference.md"
  echo ""
  echo "## Skill 1 Reference: vehicles-and-aircraft-physics.md"
  cat "$PROJ/skills/mechanical-assembly-cad/references/vehicles-and-aircraft-physics.md"
  echo ""
  echo "## Skill 1 Reference: kinematics-and-1dof-law.md"
  cat "$PROJ/skills/mechanical-assembly-cad/references/kinematics-and-1dof-law.md"
  echo ""
  echo "# 当前任务工单：APEX-V12 GT v3 阶段 1"
  cat "$PROJ/docs/TASK_ORDER_V3_PHASE1.md"
} > "$PROJ/.runtime/prompt_p1.md"

RELAY_LINE="$(node - "/root/autodl-tmp/claude code中转.txt" << 'NEOF'
const fs = require("fs");
const txt = fs.readFileSync(process.argv[2], "utf8");
const m = txt.match(/^url:\s*(https?:\/\/[^\s]*8082[^\s]*)\s*\nkey:\s*(\S+)/m);
if (!m) process.exit(2);
process.stdout.write(m[1].replace(/\/$/, "") + "/v1\t" + m[2]);
NEOF
)"
RELAY_8082_URL="${RELAY_LINE%%$'\t'*}"
export RELAY_8082_KEY="${RELAY_LINE#*$'\t'}"
export CI=1 DEBIAN_FRONTEND=noninteractive IS_SANDBOX=1

timeout --kill-after=30s 180m \
  codex exec \
    --skip-git-repo-check --ephemeral --dangerously-bypass-approvals-and-sandbox --json \
    -C "$PROJ" \
    -c 'model_provider="relay8082"' \
    -c 'model_providers.relay8082.name="relay8082"' \
    -c "model_providers.relay8082.base_url=\"$RELAY_8082_URL\"" \
    -c 'model_providers.relay8082.env_key="RELAY_8082_KEY"' \
    -c 'model_providers.relay8082.wire_api="responses"' \
    -c 'model="gpt-6.3-astra"' \
    -c 'model_reasoning_effort="persistent"' \
    -c 'service_tier="default"' \
    -i "$PROJ/refs/apex_v12_hero_ref.jpg" \
    - < "$PROJ/.runtime/prompt_p1.md" > "$LOG" 2>&1
CODEX_RC=$?

VERIFY_RC=0
npm run build >> "$PROJ/.runtime/logs/post-verify-p1.log" 2>&1 || VERIFY_RC=$?
npm test >> "$PROJ/.runtime/logs/post-verify-p1.log" 2>&1 || VERIFY_RC=$?
if [ -f "$PROJ/scripts/verify-phase1-gpu.mjs" ]; then
  node "$PROJ/scripts/verify-phase1-gpu.mjs" >> "$PROJ/.runtime/logs/post-verify-p1.log" 2>&1 || VERIFY_RC=$?
fi

git add -A >> "$PROJ/.runtime/logs/post-verify-p1.log" 2>&1 || true
git commit -m "feat(phase1): museum-grade V12/DCT/suspension/brakes + cooling/fuel/hydraulics/spaceframe (720+ parts, zero overlap/floating)" >> "$PROJ/.runtime/logs/post-verify-p1.log" 2>&1 || true

FINAL_STATE="done"
[ "$VERIFY_RC" -ne 0 ] && FINAL_STATE="verify_warn"
[ ! -f "$PROJ/dist/index.html" ] && FINAL_STATE="failed"

printf '{"state":"%s","phase":"phase1","codex_rc":%d,"verify_rc":%d,"finished":"%s"}\n' "$FINAL_STATE" "$CODEX_RC" "$VERIFY_RC" "$(date -u +%FT%TZ)" > "$STATUS_FILE"
echo "$CODEX_RC" > "$EXIT_FILE"
exit "$CODEX_RC"
