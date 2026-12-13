import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {evaluateCoverage, generateCoverageChecklist} from '../../evaluate.mjs';

const location = name => new URL(name, import.meta.url);
const read = async name => JSON.parse(await readFile(location(name), 'utf8'));
const hash = text => createHash('sha256').update(text).digest('hex');
const std = '../coverage-slots/results.json';
const cases = (await read(std)).results.filter(row => row.expected.coverage !== null).map(row => ({
  id: row.id,
  group: row.historicalTrigger || row.causalSports ? 'trigger' : 'remaining',
  reference: std,
  expected: row.expected.coverage,
  expectationBasis: row.expected.basis,
  ...row.input,
}));
if (cases.length !== 33) throw new Error('기존 기대 사례 33건 필요');
for (const id of ['galaxy-buds-plus', 'google-mountain-view', 'wedding-guests']) {
  const reference = '../holdout/' + id + '.json';
  const item = await read(reference);
  cases.push({id, group: 'quasi', originalSet: item.set, reference, baseline: '../holdout/' + id + '/baseline.json',
    expected: item.expected.coverage, expectationBasis: '실행 전 원래 기대 보존', source: item.source, script: item.script});
}
const reference = '../coverage-template/directed-fixtures.json';
const feature = (await read(reference)).directed.find(row => row.id === 'directed-app-fee-and-feature');
cases.push({id: feature.id, group: 'directed', reference, expected: feature.expectedCoverage,
  expectationBasis: feature.expectedBasis, source: feature.source, script: feature.script});

const fixtureCases = cases.map(({source, script, ...row}) => {
  if (!source?.trim() || !script?.trim() || !['충족', '미충족'].includes(row.expected)) {
    throw new Error('검증 입력 누락: ' + row.id);
  }
  return {...row, sourceSha256: hash(source.trim()), scriptSha256: hash(script.trim())};
});
if (new Set(cases.map(row => row.id)).size !== 37) throw new Error('고유 사례 37건 필요');
if (process.argv.includes('--freeze')) {
  await writeFile(location('fixtures.json'), JSON.stringify({frozenAt: new Date().toISOString(), cases: fixtureCases}, null, 2) + '\n',
    {flag: 'wx'});
  process.exit(0);
}
const fixture = await read('fixtures.json');
if (JSON.stringify(fixtureCases) !== JSON.stringify(fixture.cases)) throw new Error('동결된 입력 또는 기대와 다릅니다');
await mkdir(location('runs'));
const checklistDir = await mkdtemp(join(tmpdir(), 'shortus-v7-measure-'));
const config = {checklistDir, coverageVersion: '7'};
const startedAt = new Date().toISOString();
const judgeFiles = ['evaluate.mjs', 'coverage-core-one.mjs', 'config/coverage-core-one.json', 'coverage.mjs'];
async function fingerprints() {
  return Object.fromEntries(await Promise.all(judgeFiles.map(async filename => [
    filename, hash(await readFile(location('../../' + filename))),
  ])));
}
const codeSha256 = await fingerprints();
async function assertFrozenJudge() {
  if (JSON.stringify(await fingerprints()) !== JSON.stringify(codeSha256)) throw new Error('측정 중 판정기 코드 변경');
}
if ((await read('../../config/coverage-core-one.json')).version !== '7') {
  throw new Error('판정기 v7 필요');
}
const proof = {startedAt, version: '7', codeSha256, cli: execFileSync('codex', ['--version'], {encoding: 'utf8'}).trim(),
  actualModelVersion: null, fixtureSha256: hash(await readFile(location('fixtures.json'))),
  method: '핵심 전달만 실행. D057 전체 판정은 새 핵심 전달과 기존 충실도·명료성의 조합으로 별도 계산합니다.'};
const save = async (name, data) => {
  await writeFile(location(name + '.tmp'), JSON.stringify(data, null, 2) + '\n');
  await rename(location(name + '.tmp'), location(name));
};
async function parallel(queue, visit) {
  await Promise.all(Array.from({length: 8}, async () => {
    while (queue.length) await visit(queue.shift());
  }));
}
const unique = [...new Map(cases.map(unit => [hash(unit.source.trim()), unit.source])).entries()];
const generations = {};
try {
  console.log('v7 측정 시작', cases.length, '사례 /', unique.length, '고유 원문');
  await save('results.json', {...proof});
  await parallel(unique.slice(), async ([sourceSha256, source]) => {
    await assertFrozenJudge();
    const start = new Date().toISOString();
    try {
      await generateCoverageChecklist(source, config);
      const rawPlan = JSON.parse(await readFile(join(checklistDir, 'versions', '7', sourceSha256 + '.json'), 'utf8'));
      generations[sourceSha256] = {start, finishedAt: new Date().toISOString(), rawPlan};
    } catch (error) {
      generations[sourceSha256] = {start, finishedAt: new Date().toISOString(), error: error.message};
    }
  });
  await save('source-plans.json', generations);
  console.log('v7 원문 목록 준비 완료', Object.values(generations).filter(row => !row.error).length, '/', unique.length);
  await parallel(cases.map((unit, index) => [unit, fixtureCases[index]]), async ([unit, fixed]) => {
    const runs = [];
    const generation = generations[fixed.sourceSha256];
    for (let round = 1; round <= 3; round++) {
      await assertFrozenJudge();
      const start = new Date().toISOString();
      const row = generation.error ? {criterion: '핵심 전달', status: null, reason: '원문 핵심 구조를 생성하지 못했어요.', generationError: generation.error}
        : await evaluateCoverage({source: unit.source, script: unit.script}, config);
      runs.push({round, start, finishedAt: new Date().toISOString(), row});
      await save('runs/' + unit.id + '.json', {...fixed, runs});
    }
    console.log(unit.id, runs.map(run => run.row.status).join(' / '));
  });
  await assertFrozenJudge();
  await save('results.json', {...proof, finishedAt: new Date().toISOString(),
    uniqueSources: unique.length, generationFailures: Object.values(generations).filter(row => row.error).length,
    results: await Promise.all(cases.map(row => read('runs/' + row.id + '.json')))});
} finally {
  await rm(checklistDir, {recursive: true, force: true});
}
