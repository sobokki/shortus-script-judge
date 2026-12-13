import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { evaluateCoverage } from '../../evaluate.mjs';

const path = name => new URL(name, import.meta.url);
const read = async name => JSON.parse(await readFile(path(name), 'utf8'));
const hash = data => createHash('sha256').update(data).digest('hex');
const units = (await read('../coverage-slots/results.json')).results
  .filter(row => row.expected.coverage !== null)
  .map(row => ({id:row.id, group:row.historicalTrigger || row.causalSports ? 'trigger' : 'remaining',
    ...row.input, expected:row.expected.coverage, before:row.runs.map(run => run.row.status)}));
for (const id of ['galaxy-buds-plus','google-mountain-view']) {
  const c = await read('../holdout/' + id + '.json');
  const b = await read('../holdout/' + id + '/baseline.json');
  units.push({id, group:'quasi', source:c.source, script:c.script, expected:c.expected.coverage,
    before:b.runs.map(run => run.result.checks.find(check => check.criterion === '핵심 전달').status)});
}
if (units.length !== 35) throw Error('기대값이 있는 33+2건 필요');
const files = ['evaluate.mjs','coverage.mjs','coverage-slots.mjs','config/coverage-templates.json'];
async function fingerprints() {
  return Object.fromEntries(await Promise.all(files.map(async name => [name,hash(await readFile(path('../../'+name)))])));
}
const hashes = await fingerprints();
const version = (await read('../../config/coverage-templates.json')).version;
if (version !== '6') throw Error('version 6 required');
const cli = execFileSync('codex',['--version'],{encoding:'utf8'}).trim();
const queue = units.slice();
async function worker() {
  while (queue.length) {
    const unit = queue.shift();
    const runs = [];
    for(let round=1; round<=3; round++) {
      if (JSON.stringify(await fingerprints()) !== JSON.stringify(hashes)) throw Error('측정 중 코드 변경');
      const start = new Date().toISOString();
      const row = await evaluateCoverage({source:unit.source,script:unit.script},{});
      runs.push({round,start,finishedAt:new Date().toISOString(),row});
      await writeFile(path('runs/'+unit.id+'.json'),JSON.stringify({...unit,version,hashes,cli,runs},null,2)+'\n',
        {flag:round===1?'wx':'w'});
    }
    console.log(unit.id, runs.map(run => run.row.status));
  }
}
await Promise.all(Array.from({length:8},worker));
