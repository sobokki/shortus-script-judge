import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const path = (name) => new URL(name, import.meta.url);
const read = async (name) => JSON.parse(await readFile(path(name), 'utf8'));
const methodNames = { manual: '수작업 판정', auto: 'AI 슬롯 + AI 대조(v6)', humanSlots: '사람 슬롯 + AI 대조(v6)' };
const groupNames = { total: '전체', trigger: '개선 계기', remaining: '계기 제외' };
const pass = '충족';
const fail = '미충족';
const review = '검토 필요';
const validStatuses = [pass, fail, review, null];

const { matched } = await read('../coverage-slots/fixtures.json');
const eligible = matched.filter(({ expected }) => expected.coverage !== null);
assert.equal(eligible.length, 33, '수작업 비교에 사용한 최초 고정 기대 사례는 33건입니다.');
const proposal = await readFile(path('../../docs/proposals/coverage-template.md'), 'utf8');
const proposalRows = new Map(proposal.split('\n').map((line) => line.split('|'))
  .filter((row) => /^\s*C\d+\s/.test(row[1] ?? ''))
  .map((row) => [row[1].trim().split(' ')[0], row[6]?.match(/검토 필요|미충족|충족/)?.[0]]));
const manualReference = eligible.map((fixture) => {
  const manual = proposalRows.get(fixture.blindId);
  assert.ok([pass, fail, review].includes(manual), `${fixture.blindId} 수작업 판정 확인 실패`);
  return { ...fixture, manual };
});
const referenceCorrect = manualReference.filter(({ manual, expected }) => manual === expected.coverage).length;
assert.equal(referenceCorrect, 28, '고정 33건의 기존 수작업 집계와 일치해야 합니다.');

const exclusions = await read('./exclusions.json');
assert.ok(Array.isArray(exclusions), '제외 자료는 배열이어야 합니다.');
const excludedIds = new Set();
for (const { id, reason } of exclusions) {
  assert.ok(typeof id === 'string' && id.trim() && !excludedIds.has(id), '제외된 사례 ID가 없거나 중복입니다.');
  assert.ok(typeof reason === 'string' && reason.trim(), `${id} 제외 사유가 필요합니다.`);
  excludedIds.add(id);
}

const included = manualReference.filter(({ id }) => !excludedIds.has(id));
assert.ok(included.length, '비교할 사례가 없습니다.');
const expectedFiles = new Set(included.map(({ id }) => id + '.json'));
const files = (await readdir(path('./runs/'))).filter((file) => file.endsWith('.json'));
const actualFiles = new Set(files);
const missingFiles = [...expectedFiles].filter((file) => !actualFiles.has(file));
const unlistedFiles = files.filter((file) => !expectedFiles.has(file));
assert.deepEqual(missingFiles, [], '미완료인 사례 결과가 있습니다.');
assert.deepEqual(unlistedFiles, [], '동일 비교 집합에 속하지 않는 실행 결과가 있습니다.');

function statuses(runs, id) {
  assert.equal(runs?.length, 3, `${id}의 3회 기록이 필요합니다.`);
  return runs.map((run, index) => {
    if (run.round !== undefined) assert.equal(run.round, index + 1, `${id}의 회차 순서가 다릅니다.`);
    assert.ok(validStatuses.includes(run.row?.status), `${id} 평가 결과 형식 오류`);
    return run.row.status;
  });
}

const rows = await Promise.all(included.map(async (fixture) => {
  const { id, blindId, sourceId, manual, expected, historicalTrigger, causalSports } = fixture;
  const group = historicalTrigger || causalSports ? 'trigger' : 'remaining';
  const selected = await read(`./runs/${id}.json`);
  const auto = await read(`../coverage-slots-ab/runs/${id}.json`);
  assert.deepEqual(
    { id: selected.id, blindId: selected.blindId, sourceId: selected.sourceId, group: selected.group, expected: selected.expected, manual: selected.manual },
    { id, blindId, sourceId, group, expected: expected.coverage, manual },
    `${id} 기대·수작업·그룹 출처가 일치하지 않습니다.`,
  );
  assert.equal(auto.version, '6', `${id} 자동 슬롯 결과의 판정기 버전이 다릅니다.`);
  assert.deepEqual(
    { id: auto.id, group: auto.group, expected: auto.expected, source: auto.source, script: auto.script },
    { id, group, expected: expected.coverage, ...fixture.input },
    `${id} 자동 슬롯 결과의 입력·기대가 다릅니다.`,
  );
  if (selected.input) assert.deepEqual(selected.input, fixture.input, `${id} 사람 슬롯 실행의 입력이 다릅니다.`);
  if (selected.version) assert.equal(selected.version, auto.version, `${id} 실행 버전이 서로 다릅니다.`);
  if (selected.hashes) {
    for (const [file, hash] of Object.entries(auto.hashes)) {
      assert.equal(selected.hashes['../../' + file], hash, `${id} 실행 시 ${file} 해시가 다릅니다.`);
    }
  }
  assert.deepEqual(selected.auto, statuses(auto.runs, id), `${id} 자동 슬롯 판정 이력이 v6과 다릅니다.`);
  return { id, blindId, sourceId, group, expected: expected.coverage, manual: [manual], auto: selected.auto, humanSlots: statuses(selected.runs, id) };
}));

function summarize(groupRows, method) {
  const repeated = method !== 'manual';
  const counts = {
    cases: groupRows.length, observations: 0, expectedFail: 0, expectedPass: 0,
    caught: 0, passed: 0, falsePass: 0, falseFail: 0, review: 0, unavailable: 0, correct: 0,
    consistent: repeated ? { hits: 0, total: groupRows.length } : null,
    all3pass: repeated ? { hits: 0, total: 0 } : null,
    all3catch: repeated ? { hits: 0, total: 0 } : null,
  };
  for (const row of groupRows) {
    const output = row[method];
    const expectedPass = row.expected === pass;
    if (repeated) {
      const tally = expectedPass ? counts.all3pass : counts.all3catch;
      tally.total++;
      if (output.every((status) => status === row.expected)) tally.hits++;
      if (output[0] !== null && output.every((status) => status === output[0])) counts.consistent.hits++;
    }

    counts.observations += output.length;
    counts[expectedPass ? 'expectedPass' : 'expectedFail'] += output.length;
    for (const status of output) {
      if (status === null) counts.unavailable++;
      else if (status === review) counts.review++;
      else if (expectedPass) counts[status === pass ? 'passed' : 'falseFail']++;
      else counts[status === fail ? 'caught' : 'falsePass']++;
    }
  }
  counts.correct = counts.caught + counts.passed;
  assert.equal(counts.observations, counts.correct + counts.falsePass + counts.falseFail + counts.review + counts.unavailable);
  return counts;
}

const groupRows = {
  total: rows,
  trigger: rows.filter(({ group }) => group === 'trigger'),
  remaining: rows.filter(({ group }) => group === 'remaining'),
};
const groups = Object.fromEntries(Object.entries(groupRows).map(([group, records]) => [group,
  Object.fromEntries(Object.keys(methodNames).map((method) => [method, summarize(records, method)])),
]));
const report = {
  references: {
    fixtures: '../coverage-slots/fixtures.json',
    manual: '../../docs/proposals/coverage-template.md',
    auto: '../coverage-slots-ab/runs/',
    humanSlots: './runs/',
    exclusions: './exclusions.json',
  },
  originalManual: { correct: referenceCorrect, total: eligible.length },
  included: rows.length,
  excludedFromOriginal: eligible.filter(({ id }) => excludedIds.has(id)).map(({ id }) => id),
  exclusions,
  groups,
  rows,
};

const ratio = (hits, total) => total ? `${hits}/${total}` : '—';
const caseRatio = (entry) => entry ? ratio(entry.hits, entry.total) : '—';
const table = [
  '# 사람이 작성한 슬롯과 자동 슬롯 대조',
  '',
  `동결된 수작업 기준 28/33에서 제외 사례를 빼고, 세 방식에 동일한 ${rows.length}개 입력을 사용했다. 수작업은 사례당 1회, 자동 슬롯과 사람 슬롯을 적용한 대조는 각각 사례당 3회다. 검토와 평가 불가도 기대 일치의 실행 분모에 포함했다.`,
  '',
  '- 미충족 적발은 미충족이 기대인 실행, 정상 통과는 충족이 기대인 실행을 각각 분모로 삼는다.',
  '- 3회 동일은 평가 불가를 제외한 같은 상태가 세 번 나온 사례 수다. 3회 모두 충족은 충족이 기대인 사례에서 실제 세 번 모두 충족인 수다. 3회 모두 적발은 미충족이 기대인 사례의 해당 수다.',
  '- 수작업의 3회 지표는 적용하지 않는다. 수작업 1회와 나머지 방식의 3회 일치 횟수는 분모가 다르다.',
  '',
  '| 범위 | 방식 | 기대 일치 | 미충족 적발 | 정상 통과 | 잘못된 충족 | 잘못된 미충족 | 검토 필요 | 평가 불가 | 3회 동일 | 3회 모두 충족 | 3회 모두 적발 |',
  '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
];
for (const [group, methods] of Object.entries(groups)) {
  for (const [method, counts] of Object.entries(methods)) {
    table.push('| ' + [
      groupNames[group], methodNames[method], ratio(counts.correct, counts.observations),
      ratio(counts.caught, counts.expectedFail), ratio(counts.passed, counts.expectedPass),
      counts.falsePass, counts.falseFail, counts.review, counts.unavailable,
      caseRatio(counts.consistent), caseRatio(counts.all3pass), caseRatio(counts.all3catch),
    ].join(' | ') + ' |');
  }
}
table.push('', '[사례별 집계](comparison.json) · [제외 기록](exclusions.json) · [수작업 원본](../../docs/proposals/coverage-template.md) · [자동 슬롯 실행](../coverage-slots-ab/runs/) · [사람 슬롯 실행](runs/)');
await Promise.all([
  writeFile(path('./comparison.json'), JSON.stringify(report, null, 2) + '\n'),
  writeFile(path('./table.md'), table.join('\n') + '\n'),
]);
console.log(table.join('\n'));
