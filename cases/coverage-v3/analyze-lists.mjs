import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
const fixtureText = await readFile(new URL('fixtures.json', here), 'utf8');
const fixtures = JSON.parse(fixtureText);
const lists = JSON.parse(await readFile(new URL('lists.json', here), 'utf8'));
const results = JSON.parse(await readFile(new URL('results.json', here), 'utf8'));
const fixtureHash = createHash('sha256').update(fixtureText).digest('hex');
if (lists.fixtureSha256 !== fixtureHash || results.fixtureSha256 !== fixtureHash) {
  throw new Error('실행 결과와 동결 입력의 SHA-256이 다릅니다.');
}
if (!lists.finishedAt || !results.finishedAt) throw new Error('측정 파일이 아직 완성되지 않았습니다.');

const { cases } = fixtures;
const bySource = new Map();
for (const item of cases) {
  const key = item.input.source.trim();
  if (!bySource.has(key)) bySource.set(key, { sourceId: item.sourceId, cases: [], humanRequired: new Set(), humanOptional: new Set() });
  const group = bySource.get(key);
  group.cases.push(item);
  for (const required of item.humanItems?.required ?? []) group.humanRequired.add(required);
  for (const optional of item.humanItems?.optional ?? []) group.humanOptional.add(optional);
}
// D044는 기존 human-reference.json 작성 뒤 PM이 정한 사례별 선택 정보다.
for (const group of bySource.values()) {
  if (group.cases.some((item) => item.id === 'd023-prison-original')) {
    group.humanOptional.add('탈옥 뒤 딸이 조사를 받은 후속 상황 — D044에서 이 대본의 요지에는 선택 정보로 결정');
  }
}

const normalized = (text) => String(text ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
const factKey = (item) => `${normalized(item.sourceQuote)}\u0000${normalized(item.text)}`;
const gradeKey = (item) => `${factKey(item)}\u0000${item.grade}`;
const sortedKeys = (items, key) => items.map(key).sort().join('\u0001');
const escapeCell = (text) => String(text ?? '').replaceAll('|', '\\|').replaceAll('\n', '<br>');
const same = (a, b, c) => a === b && b === c;
let exactFactsStable = 0;
let exactGradesStable = 0;
let listErrors = 0;
const listMetrics = [];
let report = '# v3 원문 목록 비교\n\n'
  + '동결한 50개 입력의 고유 원문 26개에 대해 각 원문에서 목록을 3회 독립 생성했다. 1회차 목록만 실제 대본 판정에 재사용했다. 아래의 자동 안정성은 발췌·항목 문구의 **정규화한 문자열이 같은지** 보는 보수적 수치다. 의역으로 같은 뜻을 적었는지는 사람이 표를 읽고 따로 판단해야 한다.\n\n';

for (const [source, group] of bySource) {
  const saved = lists.sources.find((entry) => entry.source === source);
  if (!saved || saved.lists.length !== 3) throw new Error(`${group.sourceId}: 목록 3회가 없습니다.`);
  const rounds = [1, 2, 3].map((round) => {
    const row = saved.lists.find((entry) => entry.round === round);
    if (!row) throw new Error(`${group.sourceId}: ${round}회차 목록이 없습니다.`);
    return row;
  });
  const hasError = rounds.some((round) => round.error || !Array.isArray(round.items) || !round.items.length);
  if (hasError) listErrors++;
  const facts = rounds.map((round) => sortedKeys(round.items ?? [], factKey));
  const grades = rounds.map((round) => sortedKeys(round.items ?? [], gradeKey));
  const factStable = !hasError && same(...facts);
  const gradeStable = !hasError && same(...grades);
  if (factStable) exactFactsStable++;
  if (gradeStable) exactGradesStable++;
  listMetrics.push({
    sourceId: group.sourceId,
    caseIds: group.cases.map((item) => item.id),
    trigger: group.cases.some((item) => item.trigger),
    listErrors: rounds.map((round) => round.error),
    itemCounts: rounds.map((round) => round.items?.length ?? 0),
    exactFactsStable: factStable,
    exactFactsAndGradesStable: gradeStable,
    humanItemReferenceAvailable: Boolean(group.humanRequired.size || group.humanOptional.size),
  });
  report += `## ${group.sourceId}${group.cases.some((item) => item.trigger) ? ' · 계기 원문' : ''}\n\n`;
  report += `사례 ${group.cases.map((item) => `\`${item.id}\``).join(', ')}. 문자열 기준 사실 목록 동일 ${factStable ? '예' : '아니요'}, 등급까지 동일 ${gradeStable ? '예' : '아니요'}.\n\n`;
  if (group.humanRequired.size || group.humanOptional.size) {
    report += '| 기존 PM 분류 | 내용 |\n| --- | --- |\n';
    for (const text of group.humanRequired) report += `| 필수 | ${escapeCell(text)} |\n`;
    for (const text of group.humanOptional) report += `| 선택 | ${escapeCell(text)} |\n`;
    report += '\n기존 PM 분류는 일부 명시적으로 결정한 정보만 포함한다. 목록에 없는 항목을 자동으로 PM의 선택 판단으로 간주하지 않는다.\n\n';
  }
  report += '| 회차 | 모델 등급 | 모델 항목 | 원문 발췌 | 이유 |\n| ---: | --- | --- | --- | --- |\n';
  for (const round of rounds) {
    if (round.error) report += `| ${round.round} | 생성 실패 | ${escapeCell(round.error)} | | |\n`;
    else for (const item of round.items) {
      report += `| ${round.round} | ${escapeCell(item.grade)} | ${escapeCell(item.text)} | ${escapeCell(item.sourceQuote)} | ${escapeCell(item.rationale)} |\n`;
    }
  }
  report += '\n';
}

const labeled = cases.filter((item) => item.expected.coverage !== null);
let agreement = 0;
let definite = 0;
let review = 0;
let unevaluated = 0;
let stableCases = 0;
for (const item of cases) {
  const output = results.results.find((entry) => entry.id === item.id);
  if (!output || output.runs.length !== 3) throw new Error(`${item.id}: 판정 3회가 없습니다.`);
  const statuses = [1, 2, 3].map((round) => output.runs.find((entry) => entry.round === round)?.row?.status);
  if (statuses.some((status) => status === undefined)) throw new Error(`${item.id}: 회차 번호가 잘못되었습니다.`);
  if (statuses.every((status) => status === statuses[0] && status !== null)) stableCases++;
  if (item.expected.coverage === null) continue;
  for (const status of statuses) {
    if (status === '검토 필요') review++;
    else if (status === null) unevaluated++;
    else if (status === '충족' || status === '미충족') {
      definite++;
      if (status === item.expected.coverage) agreement++;
    } else throw new Error(`${item.id}: 알 수 없는 판정값 ${status}`);
  }
}

const metrics = {
  fixtureSha256: fixtureHash,
  cases: cases.length,
  labeledCases: labeled.length,
  uniqueSources: bySource.size,
  threeFreshListsPerSource: true,
  sourceListErrors: listErrors,
  exactFactsStableSources: exactFactsStable,
  exactFactsAndGradesStableSources: exactGradesStable,
  stableCaseVerdicts: stableCases,
  coverage: { expectedComparisons: labeled.length * 3, agreement, definite, review, unevaluated },
  perSource: listMetrics,
};
report = report.replace('## S01', `**자동 집계.** 원문 ${bySource.size}개 중 문자열 기준 사실 목록 동일 ${exactFactsStable}개, 등급까지 동일 ${exactGradesStable}개. 판정값 3회 동일 ${stableCases}/${cases.length}개. 사전 기대가 있는 ${labeled.length}개 × 3회 중 확정 판정 ${definite}회, 기대 일치 ${agreement}회, 검토 필요 ${review}회, 평가 불가 ${unevaluated}회. PM의 의미 기준과 모델 등급의 일치 여부는 아래 항목별 대조를 읽고 별도로 확인한다.\n\n## S01`);
await writeFile(new URL('list-metrics.json', here), `${JSON.stringify(metrics, null, 2)}\n`);
await writeFile(new URL('list-report.md', here), report);
console.log(`원문 ${bySource.size}개, 기대 비교 ${labeled.length * 3}회, 결과는 list-metrics.json 및 list-report.md`);
