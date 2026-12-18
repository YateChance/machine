import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const options=['--profile','mech-weapon-gear','--model','src/model.js']
const run=(script,...args)=>execFileSync(process.execPath,[`templates/${script}.mjs`,...options,...args],{encoding:'utf8'})
console.log(run('spatial-audit','--self-test'))
const report=JSON.parse(run('trace-sweep','^(cup-|qd-key-|upper-ring-|lower-ring-|objective-(pin|cap)|cheek-post-)','all','0','100','--rl'))
assert.deepEqual(report.hits,{})
assert.deepEqual(report.gaps,[])
assert.deepEqual(report.withdrawal,[])
assert.deepEqual(report.noContacts,[])
console.log(report)
