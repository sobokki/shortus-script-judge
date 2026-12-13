import { readFile, writeFile } from 'node:fs/promises';

const load = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const main = await load('results.json');
const additional = await load('directed-results.json');
const definite = new Set(['충족', '미충족']);
const valid = new Set([...definite, '검토 필요']);

function count(rows, expectation) {
  const summary = {
    cases: rows.length, runs: 0, labeledCases: 0, expectedComparisons: 0,
    definite: 0, correct: 0, falsePass: 0, falseFail: 0,
    review: 0, unevaluated: 0, stableValidCases: 0,
    caseStatuses: [],
  };
  for (const item of rows) {
    const statuses = [1, 2, 3].map((round) => item.runs.find((run) => run.round === round)?.row.status);
    if (statuses.some((status) => status === undefined)) throw new Error(`${item.id}: 세 회차가 완성되지 않았습니다.`);
    const expected = expectation(item);
    summary.runs += statuses.length;
    if (expected !== null) {
      summary.labeledCases++;
      summary.expectedComparisons += statuses.length;
    }
    if (valid.has(statuses[0]) && statuses.every((status) => status === statuses[0])) summary.stableValidCases++;
    for (const status of statuses) {
      if (status === null) summary.unevaluated++;
      else if (status === '검토 필요') summary.review++;
      else if (definite.has(status)) {
        summary.definite++;
        if (expected !== null) {
          if (status === expected) summary.correct++;
          else if (status === '충족') summary.falsePass++;
          else summary.falseFail++;
        }
      } else throw new Error(`${item.id}: 알 수 없는 판정값 ${status}`);
    }
    summary.caseStatuses.push({ id: item.id, expected, statuses });
  }
  return summary;
}

const output = {
  mainFinishedAt: main.finishedAt,
  additionalFinishedAt: additional.finishedAt,
  fixtureSha256: main.fixtureSha256,
  directedFixtureSha256: main.directedFixtureSha256,
  configSha256: main.configSha256,
  main: {
    all: count(main.results, (item) => item.expected.coverage),
    trigger: count(main.results.filter((item) => item.trigger), (item) => item.expected.coverage),
    nonTrigger: count(main.results.filter((item) => !item.trigger), (item) => item.expected.coverage),
  },
  additional: {
    directed: count(additional.results.filter((item) => item.class === 'directed'), (item) => item.expected),
    descriptive: count(additional.results.filter((item) => item.class === 'descriptive'), () => null),
  },
};
await writeFile(new URL('counts.json', import.meta.url), `${JSON.stringify(output, null, 2)}\n`);
console.log(JSON.stringify({
  main: Object.fromEntries(Object.entries(output.main).map(([key, value]) => [key, {
    cases: value.cases, expectedComparisons: value.expectedComparisons, correct: value.correct,
    review: value.review, unevaluated: value.unevaluated, stableValidCases: value.stableValidCases,
  }])),
  directed: { expectedComparisons: output.additional.directed.expectedComparisons,
    correct: output.additional.directed.correct, review: output.additional.directed.review,
    unevaluated: output.additional.directed.unevaluated },
  descriptive: { runs: output.additional.descriptive.runs,
    unevaluated: output.additional.descriptive.unevaluated },
}, null, 2));
