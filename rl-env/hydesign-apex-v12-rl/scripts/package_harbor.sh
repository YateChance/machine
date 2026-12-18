#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
python3 scripts/check_task_hygiene.py
mkdir -p dist
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
mkdir "$stage/task" "$stage/unpacked"
cp -R -- task.toml instruction.md environment solution tests "$stage/task/"
(
  cd "$stage/task"
  find environment solution tests instruction.md task.toml -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > MANIFEST.sha256
  tar --sort=name --mtime='@0' --owner=0 --group=0 --numeric-owner -cf - MANIFEST.sha256 environment instruction.md solution task.toml tests | gzip -n -9 > "$stage/task.tar.gz"
)
tar -xzf "$stage/task.tar.gz" --no-same-owner -C "$stage/unpacked"
python3 scripts/check_task_hygiene.py --strict --root "$stage/unpacked" --out captures/archive_hygiene.json
(cd "$stage/unpacked" && sha256sum --quiet -c MANIFEST.sha256)
mv -f -- "$stage/task.tar.gz" dist/apex-v12-cad-harbor.tar.gz
sha256sum dist/apex-v12-cad-harbor.tar.gz
