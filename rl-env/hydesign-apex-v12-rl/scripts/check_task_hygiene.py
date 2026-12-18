#!/usr/bin/env python3
import argparse
import hashlib
import json
import re
import stat
import sys
import tomllib
from pathlib import Path


REPO = Path(__file__).resolve().parents[1]
PAYLOAD = ('instruction.md', 'task.toml', 'environment', 'tests', 'solution')
REQUIRED = ('environment/Dockerfile', 'environment/app/package.json', 'environment/app/package-lock.json',
            'environment/app/scripts/build.mjs', 'environment/app/src/app.js', 'tests/test.sh',
            'tests/verifier.mjs', 'tests/rubric.json', 'tests/unit/verifier_math.test.mjs',
            'solution/solve.sh', 'solution/src/app.js', 'tests/lib/anti_cheat.mjs',
            'tests/lib/geometry_checks.mjs', 'tests/lib/mechanics_checks.mjs', 'tests/lib/visual_judge.mjs')
PRIVATE = re.compile(r'(?i)(/root/|/home/[^/]+/|/Users/|[a-z]:\\users\\|\.staging|\.runtime/|hydesign|tencent|autodl|'
                     r'codex|claude|gpt|antigravity|openai|anthropic|copilot|gemini|chatgpt|\bCHANNEL\s*:|'
                     r'platform_v2|lab_v1|seetacloud|tosky|sketchfab|polyhaven|ambientcg|oracle_ref)')
HARDWARE = re.compile(r'(?i)\b(?:nvidia\w*|libegl\w*|vulkan\w*|optix|webgpu|cuda|gpus?)\b|--enable-gpu')
JUNK = re.compile(r'(^|/)(?:\.\w+|__pycache__|node_modules|dist|captures|__MACOSX)(?:/|$)|\.(?:bak|pyc|log|map|tmp|blend\d*)$')
GUIDANCE = re.compile(r'(?i)####|(?:^|[\s`(])\.{1,2}/|step.by.step|think (?:through|carefully)|you are (?:an? |the )|'
                      r'chain.of.thought|as an expert|一步一步|你是.{0,12}专家|\b(?:rubric|reward|grading|exam|quiz|oracle)\b')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def audit(root, strict=False):
    rows = []

    def check(name, condition, detail=''):
        rows.append({'gate': name, 'status': 'PASS' if condition else 'FAIL', 'detail': detail})

    missing = [name for name in (*PAYLOAD, *REQUIRED) if not (root / name).exists()]
    check('layout', not missing, missing)
    if missing:
        return rows
    members = []
    for name in PAYLOAD:
        item = root / name
        members.append(item)
        if item.is_dir():
            members.extend(item.rglob('*'))
    if strict:
        extras = sorted(item.name for item in root.iterdir() if item.name not in (*PAYLOAD, 'MANIFEST.sha256'))
        check('closed-root', not extras, extras)
    junk = [str(item.relative_to(root)) for item in members if item.is_symlink() or not (item.is_file() or item.is_dir()) or JUNK.search(str(item.relative_to(root)))]
    check('clean-tree', not junk, junk)
    if junk:
        return rows
    files = sorted(item for item in members if item.is_file())
    if strict:
        manifest = root / 'MANIFEST.sha256'
        expected = ''.join(f'{sha(item)}  {item.relative_to(root)}\n' for item in files)
        check('closed-sha256', manifest.is_file() and not manifest.is_symlink() and manifest.read_text() == expected)
        if manifest.is_file():
            files.append(manifest)
    size = sum(item.stat().st_size for item in files if 'environment' not in item.relative_to(root).parts[:1])
    check('outside-environment', size < 10 * 1024**2, {'bytes': size})
    check('payload-size', sum(item.stat().st_size for item in files) < 200 * 1024**2 and all(0 < item.stat().st_size < 2**31 for item in files))
    check('entry-modes', all((root / name).stat().st_mode & stat.S_IXUSR for name in ['tests/test.sh', 'solution/solve.sh']))
    text = {str(item.relative_to(root)): item.read_text(encoding='utf-8') for item in files if item.suffix not in {'.png', '.woff2'}}
    for name, pattern in [('private-terms', PRIVATE), ('cpu-only', HARDWARE)]:
        hits = sorted(path for path, data in text.items() if pattern.search(data.replace('--ignore-gpu-blocklist', '')) or pattern.search(path))
        check(name, not hits, hits)
    contract = tomllib.loads(text['task.toml'])
    check('single-container', contract == {
        'task': {'name': 'assembly/apex-v12-gt'},
        'environment': {'docker_image': 'TO_BE_SET', 'cpus': 16, 'memory_mb': 16384, 'storage_mb': 16384, 'network_mode': 'no-network'},
        'agent': {'user': 'agent', 'timeout_sec': 7200}, 'verifier': {'user': 'root', 'timeout_sec': 1800}})
    brief = text['instruction.md']
    words = len(brief.split())
    check('engineering-brief', 600 <= words <= 1200 and not GUIDANCE.search(brief), {'words': words})
    paths = [value for value in re.findall(r'`([^`]+)`', brief) if '/' in value or re.search(r'\.(?:js|mjs|html|json|css)$', value)]
    check('absolute-paths', all((path == '/app' or path.startswith('/app/')) and '..' not in path for path in paths) and {'/app/dist/index.html', '/app/src/'} <= set(paths))
    docker = text['environment/Dockerfile']
    check('locked-image', bool(re.match(r'^FROM --platform=linux/amd64 \S+:v\d+\.\d+\.\d+-noble@sha256:[a-f0-9]{64}\n', docker)))
    check('image-isolation', 'npm ci --ignore-scripts' in docker and 'npm run build' in docker and not re.search(r'(?i)tests|solution|oracle|\bADD\b|/tmp/|COPY\s+\.', docker))
    package = json.loads(text['environment/app/package.json'])
    lock = json.loads(text['environment/app/package-lock.json'])['packages']
    pins = {**package['dependencies'], **package['devDependencies']}
    check('dependency-lock', all(re.fullmatch(r'\d+\.\d+\.\d+', version) and lock['node_modules/' + name]['version'] == version for name, version in pins.items()) and
          all(item.get('integrity', '').startswith('sha512-') for name, item in lock.items() if name) and f"v{pins['playwright']}-noble" in docker)
    public = '\n'.join(data for path, data in text.items() if path.startswith('environment/app/src/'))
    check('starter-no-hints', not re.search(r'(?i)\b(?:bug|todo|fixme|fix me|oracle|answer|verifier|rubric)\b|/solution|/tests', public))
    app = root / 'environment/app'
    assets = list((app / 'assets/pbr').glob('*/game/*.png'))
    fonts = list((app / 'refs').glob('*.woff2'))
    check('assets', len(assets) == 18 and len({item.parent for item in assets}) == 6 and
          all(item.name in {'basecolor.png', 'normal.png', 'orm.png'} and item.read_bytes().startswith(b'\x89PNG\r\n\x1a\n') for item in assets) and
          {item.stem for item in fonts} == {'inter', 'technical', 'han', 'supplement', 'automotive'} and all(item.read_bytes()[:4] == b'wOF2' for item in fonts))
    tests = '\n'.join(data for path, data in text.items() if path.startswith('tests/'))
    check('no-self-score', 'runDiagnostics' not in tests and all(name in tests for name in ['drawElements', 'drawArrays', 'readPixels', 'matrixWorld', 'addInitScript', '15000']))
    check('software-renderer', all(flag in tests for flag in ['--headless=new', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox']) and
          all('CUDA_VISIBLE_DEVICES' in text[name] for name in ['tests/test.sh', 'tests/verifier.mjs']))
    runtime = tests + text['solution/solve.sh']
    check('offline-runtime', not re.search(r'\b(?:npm (?:install|ci)|curl |wget |pip install|apt-get|git clone)\b|https?://(?!127\.0\.0\.1|www\.w3\.org)', runtime))
    check('single-reward', 'reward.txt' not in tests and not re.search(r'echo\s+["\']?0|>\s*[^\n]*reward\.json', text['tests/test.sh']) and
          all(term in tests for term in ["atomic('reward.json'", 'CONFIRMED_INVALID', 'VERIFIER_FAULT', 'metrics.json', 'verifier_fault.json', 'exit 2']))
    check('review-modes', all(term in tests for term in ['JUDGE_MODEL', 'JUDGE_BASE_URL', 'JUDGE_API_KEY', '--require-judge', '--objective-only', 'SKIPPED_OFFLINE', 'temperature: 0', 'seed: 42']))
    rubric = json.loads(text['tests/rubric.json'])
    all_rows = rubric['objective'] + rubric['visual']
    check('frozen-weights', all(type(row['weight']) is int and row['weight'] > 0 for row in all_rows) and len({row['id'] for row in all_rows}) == 15 and
          all(len(rubric[key]) == count and sum(row['weight'] for row in rubric[key]) == total for key, count, total in [('objective', 10, 75), ('visual', 5, 25)]) and
          all(len(row['anchors']) == 5 for row in rubric['visual']) and rubric['points'] == [0, .25, .5, .9, 1] and rubric['threshold'] == .8)
    return rows


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path, default=REPO)
    parser.add_argument('--strict', action='store_true')
    parser.add_argument('--out', type=Path, default=REPO / 'captures/hygiene_report.json')
    args = parser.parse_args()
    try:
        rows = audit(args.root, args.strict)
    except (ValueError, OSError, KeyError, TypeError) as error:
        rows = [{'gate': 'readable-contract', 'status': 'FAIL', 'detail': type(error).__name__}]
    passed = all(row['status'] == 'PASS' for row in rows)
    report = {'status': 'PASS' if passed else 'FAIL', 'checks': rows}
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2) + '\n')
    for row in rows:
        print(row['status'], row['gate'], row['detail'] or '')
    return 0 if passed else 1


if __name__ == '__main__':
    sys.exit(main())
