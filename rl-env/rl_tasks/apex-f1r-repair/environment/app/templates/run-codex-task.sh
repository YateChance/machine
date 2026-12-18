#!/usr/bin/env bash
set +x
set -euo pipefail
unset RELAY_8082_KEY RELAY_8082_URL
umask 077
if (( $# < 3 )); then echo 'usage: run-codex-task.sh <project_dir> <profile_id> <task_order_md> [images...]' >&2; exit 2; fi
skill=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
profile=$2
[[ $profile =~ ^[a-z0-9-]+$ && -f $skill/profiles/$profile.json && -s $3 ]] || exit 2
order=$(realpath "$3")
mkdir -p "$1"
PROJ=$(cd "$1" && pwd -P)
shift 3
images=()
for image in "$@"; do
  [[ -f $image ]] || exit 2
  images+=(-i "$(realpath "$image")")
done
source "$skill/templates/env.sh"
cd "$PROJ"
export CAD_PROFILE="$profile" CODEX_HOME="$HOME/.codex"
mkdir -p "$CODEX_HOME"
status="$PROJ/STATUS.json"
codex_rc=-1 verify_rc=-1
write_status() {
  node --input-type=module - "$status" "$1" "$codex_rc" "$verify_rc" <<'NODE'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const [file, state, codex, verify] = process.argv.slice(2)
const artifact = state !== 'running' && existsSync('dist/index.html') ? readFileSync('dist/index.html') : null
const status = { state, codex_rc: Number(codex), verify_rc: Number(verify), offlineBytes: artifact?.length ?? 0,
  sha256: artifact ? createHash('sha256').update(artifact).digest('hex') : null, finished: state === 'running' ? null : new Date().toISOString() }
const temp = `${file}.${process.pid}.tmp`
writeFileSync(temp, JSON.stringify(status) + '\n', { flag: 'wx' })
renameSync(temp, file)
NODE
}
finish() {
  local result=$? state=failed
  if (( result == 0 && codex_rc == 0 && verify_rc == 0 )); then state=done; fi
  write_status "$state"
}
trap finish EXIT
write_status running
[[ ! -L .gitignore ]]
touch .gitignore
for rule in '.runtime/' 'node_modules/' '/STATUS.json'; do
  if ! grep -Fxq "$rule" .gitignore; then printf '\n%s\n' "$rule" >> .gitignore; fi
done
prompt=$(mktemp "$PROJ/.runtime/tmp/order.XXXXXX")
for source in "$skill/SKILL.md" "$skill"/core/*.md "$skill/profiles/$profile.md" "$skill/profiles/$profile.json" "$skill/profiles/traits.md" "$skill/profiles/schema.md" "$order"; do
  [[ -s $source ]]
  printf '\n\n===== %s =====\n' "$source" >> "$prompt"
  cat "$source" >> "$prompt"
done
printf '\n只写项目目录；不要提交，禁止全量暂存；不得读取、复制或输出环境凭据。\n' >> "$prompt"
relay=$(node - "${CAD_RELAY_FILE:-/root/autodl-tmp/claude code中转.txt}" <<'NODE'
const fs = require('node:fs')
process.exitCode = 2
try {
  const entries = fs.readFileSync(process.argv[2], 'utf8').matchAll(/^url:\s*(https?:\/\/\S+)\s*\r?\nkey:\s*(\S+)/gm)
  for (const [, address, key] of entries) {
    const endpoint = new URL(address)
    if (endpoint.port !== '8082' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) continue
    const base = endpoint.href.replace(/\/$/, '').replace(/\/v1$/, '')
    process.stdout.write(`${base}/v1\t${key}`)
    process.exitCode = 0
    break
  }
} catch {}
NODE
) || { echo 'Relay configuration unavailable' >&2; exit 2; }
endpoint=${relay%%$'\t'*}
codex_rc=0
RELAY_8082_KEY="${relay#*$'\t'}" codex exec --ephemeral --skip-git-repo-check --sandbox workspace-write -C "$PROJ" \
  -c 'model_provider="relay8082"' -c 'model_providers.relay8082.name="relay8082"' \
  -c "model_providers.relay8082.base_url=\"$endpoint\"" -c 'model_providers.relay8082.env_key="RELAY_8082_KEY"' \
  -c 'model_providers.relay8082.wire_api="responses"' -c 'model="gpt-6.3-astra"' -c 'model_reasoning_effort="persistent"' \
  "${images[@]}" - < "$prompt" >/dev/null 2>&1 || codex_rc=$?
unset relay endpoint
if (( codex_rc != 0 )); then exit "$codex_rc"; fi
verify_rc=0
verify_artifact() {
  node --input-type=module - "${CAD_VERIFY_REPORT:-captures/final/verification.json}" <<'NODE'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const html = readFileSync('dist/index.html')
const report = JSON.parse(readFileSync(process.argv[2], 'utf8'))
assert.ok(html.length > 0 && report.hardware === true)
assert.equal(report.offlineBytes, html.length)
assert.equal(report.sha256, createHash('sha256').update(html).digest('hex'))
NODE
}
run_gpu_verify() {
  if [[ -n ${CAD_GPU_LOCKED:-} ]] || { [[ -f package.json ]] && grep -Eq '"verify:gpu"[^"]*"[^"]*(flock|gpu-lock)' package.json; }; then
    npm run verify:gpu
  else
    CAD_GPU_LOCKED=1 flock -w 1800 "${CAD_GPU_LOCK:-/tmp/autodl-gpu.lock}" npm run verify:gpu
  fi
}
{
  npm test && run_gpu_verify && verify_artifact
} > "$PROJ/.runtime/logs/post-verify.log" 2>&1 || verify_rc=$?
exit "$verify_rc"
