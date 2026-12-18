import {createHash, randomUUID} from 'node:crypto'
import {existsSync} from 'node:fs'
import {lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {collect} from './lib/browser.mjs'
import {invalid} from './lib/anti_cheat.mjs'
import {contactSheet, judge} from './lib/visual_judge.mjs'
import {score, validateRubric} from './lib/scoring.mjs'

process.env.CUDA_VISIBLE_DEVICES = ''
delete process.env.VK_DRIVER_FILES
delete process.env.VK_ICD_FILENAMES
const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(process.env.APP_DIR || '/app')
const output = resolve(process.env.VERIFIER_OUT_DIR || '/logs/verifier')
const evidence = join(output, 'evidence')
const start = performance.now(), timings = {}, bindings = {}
const digest = data => createHash('sha256').update(data).digest('hex')
const mark = name => { timings[name] = Math.round(performance.now() - start) }

async function atomic(name, data) {
  const temporary = join(output, '.' + randomUUID())
  await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', {flag: 'wx', mode: 0o600})
  await rename(temporary, join(output, name))
}

async function submission() {
  const path = existsSync('/opt/runtime/build.mjs') ? '/opt/runtime/build.mjs' : resolve(here, '../environment/app/scripts/build.mjs')
  const {bundle} = await import(pathToFileURL(path))
  const sandbox = await mkdtemp(join(tmpdir(), 'assembly-build-'))
  let total = 0, count = 0
  const sources = createHash('sha256')
  async function snapshot(relative, depth = 0) {
    const source = join(root, relative), target = join(sandbox, relative)
    const stat = await lstat(source)
    if (stat.isSymbolicLink() || ++count > 500 || depth > 10) invalid('Unsupported source tree')
    if (stat.isDirectory()) {
      await mkdir(target, {recursive: true})
      for (const child of (await readdir(source)).sort()) await snapshot(join(relative, child), depth + 1)
      return
    }
    total += stat.size
    if (!stat.isFile() || total > 32_000_000) invalid('Unsupported resource size or type')
    const data = await readFile(source)
    sources.update(relative + '\0' + digest(data))
    await writeFile(target, data)
  }
  try {
    const artifact = join(root, 'dist/index.html')
    try {
      if (!(await lstat(join(root, 'dist'))).isDirectory()) invalid('Missing output directory')
      const stat = await lstat(artifact)
      if (!stat.isFile() || !stat.size || stat.size >= 10_000_000) invalid('Missing, empty or oversized offline artifact')
      for (const name of ['src', 'assets', 'refs']) await snapshot(name)
      if (digest(await readFile(join(root, 'scripts/build.mjs'))) !== digest(await readFile(path))) invalid('Changed protected build entry')
    } catch (error) {
      if (['ENOENT', 'ENOTDIR', 'ELOOP'].includes(error.code)) invalid('Missing artifact, source or public resource')
      throw error
    }
    const html = await readFile(artifact)
    bindings.artifact_sha256 = digest(html)
    bindings.source_sha256 = sources.digest('hex')
    let rebuilt
    try { rebuilt = await bundle(sandbox) } catch (error) {
      if (error.errors?.length || error.code === 'ENOENT' || error.message === 'Offline size limit') invalid('Submitted source does not build with the offline toolchain')
      throw error
    }
    if (!rebuilt.equals(html)) invalid('Submitted HTML does not match the editable source')
    return html
  } finally {
    await rm(sandbox, {recursive: true, force: true})
  }
}

async function run() {
  await mkdir(output, {recursive: true})
  for (const name of ['reward.json', 'metrics.json', 'verifier_fault.json', 'evidence']) await rm(join(output, name), {recursive: true, force: true})
  const flags = process.argv.slice(2)
  if (flags.length > 1 || flags.some(flag => !['--objective-only', '--require-judge'].includes(flag))) throw Error('Unsupported or conflicting verifier mode')
  const mode = flags.includes('--require-judge') ? 'required' : flags.includes('--objective-only') ? 'objective' : 'auto'
  const contract = await readFile(join(here, 'rubric.json'))
  const rubric = JSON.parse(contract)
  validateRubric(rubric)
  bindings.rubric_sha256 = digest(contract)
  const html = await submission()
  mark('build')
  await mkdir(evidence)
  const frames = []
  const capture = async (index, bytes) => {
    frames[index - 1] = bytes
    const name = `0${index}.png`
    await writeFile(join(evidence, name), bytes)
    bindings[name] = digest(bytes)
  }
  const {proof, objective, browser} = await collect(html, capture, mark)
  const sheet = await contactSheet(frames, evidence)
  bindings['contact_sheet.png'] = digest(sheet)
  mark('evidence')
  const review = await judge(sheet, rubric, mode)
  const result = score(rubric, objective, review)
  mark('total')
  await atomic('metrics.json', {...result, proof, browser, bindings, elapsed_ms: timings.total, cumulative_ms: timings})
  await atomic('reward.json', result.terminal)
  console.log(JSON.stringify(result.terminal))
}

try {
  await run()
} catch (error) {
  mark('total')
  const reason = String(error.message).split('\n')[0]
  if (/^(?:\w+\.evaluate(?:Handle)?: Error: )?SUBMISSION: /.test(reason)) {
    const terminal = {status: 'CONFIRMED_INVALID', reward: 0, partial_reward: 0, Q: 0, pass: false, accepted: false, training_mask: 1, invalid_submission: true}
    await atomic('metrics.json', {terminal, reason: reason.split('SUBMISSION: ')[1], bindings, elapsed_ms: timings.total})
    await atomic('reward.json', terminal)
    console.log(JSON.stringify(terminal))
  } else {
    const detail = reason.replace(/\/[^\s:]+/g, '[path]').slice(0, 300)
    await atomic('verifier_fault.json', {status: 'VERIFIER_FAULT', reward: null, training_mask: 0, reason: detail, bindings, cumulative_ms: timings})
    console.error(detail)
    process.exitCode = 2
  }
}
