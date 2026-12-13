import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const read = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
const text = path => readFileSync(resolve(root, path), 'utf8');
const pathFor = id => `cases/coverage-core-one/runs/${id}.json`;
const fixture = read('cases/coverage-slots/fixtures.json');
const cases = fixture.matched.filter(item => item.expected.coverage !== null);
const caseById = new Map(cases.map(item => [item.id, item]));
const prior = new Map([
  ...read('cases/validation/existing-runs.json').results,
  ...read('cases/validation/mutations-runs.json').results,
].map(item => [item.id, item]));
const quasiIds = ['galaxy-buds-plus', 'google-mountain-view', 'wedding-guests'];
const directedId = 'directed-app-fee-and-feature';
const measurement = read('cases/coverage-core-one/results.json');
if (!measurement.finishedAt) throw Error('v7 측정이 끝나지 않았습니다.');

function coreAnswerMap() {
  const md = text('docs/validation/coverage-core-one.md');
  const section = md.split('### 자동 칸\n')[1]?.split(/\n### |\n## /)[0];
  if (!section) throw Error('자동 칸 원문별 답 ID 표를 찾지 못했습니다.');
  const map = new Map();
  for (const line of section.split('\n')) {
    const cells = line.split('|').map(item => item.trim()).filter(Boolean);
    if (cells.length !== 3 || !cells[0].startsWith('[')) continue;
    const match = cells[0].match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (!match) continue;
    const linked = resolve(root, 'docs/validation', match[2]);
    const item = JSON.parse(readFileSync(linked, 'utf8'));
    const source = item.source ?? item.input?.source ?? read(`cases/holdout/${match[1]}.json`).source;
    const ids = [cells[1], ...cells[2].split(',').map(x => x.trim()).filter(x => x && x !== '없음')];
    if (map.has(source)) throw Error(`원문 답 중복: ${match[1]}`);
    map.set(source, {representative:match[1], ids});
  }
  if (!map.size) throw Error('자동 칸 답 ID를 읽지 못했습니다.');
  return map;
}
const coreMap = coreAnswerMap();

function baseline(id) {
  if (id === 'wedding-guests') return read('cases/holdout/wedding-guests/baseline.json');
  return read(`cases/coverage-slots-ab/runs/${id}.json`);
}
function baselineRow(id, run) {
  if (id === 'wedding-guests') return run.result.checks.find(check => check.criterion === '핵심 전달');
  return run.row;
}
function coreStatus(id, source, row) {
  const selected = coreMap.get(source);
  if (!selected) throw Error(`재집계 답 없음: ${id}`);
  const states = selected.ids.map(answerId => {
    const answer = row.items?.find(item => item.id === answerId);
    if (!answer) throw Error(`답 ID 없음: ${id} / ${answerId}`);
    return answer.status;
  });
  if (states.some(state => !['있음', '없음', '의미 바뀜'].includes(state))) {
    throw Error(`답 상태 오류: ${id}`);
  }
  return states.every(state => state === '있음') ? '충족' : '미충족';
}
function update(summary, expected, status) {
  summary.rounds++;
  summary.status[status ?? 'null'] = (summary.status[status ?? 'null'] ?? 0) + 1;
  if (status === expected) summary.matches++;
  else if (expected === '미충족' && status === '충족') summary.falsePass++;
  else if (expected === '충족' && status === '미충족') summary.falseFail++;
  else if (status === '검토 필요') summary.review++;
  else if (status === null) summary.unavailable++;
  else throw Error(`기대·출력 조합 오류: ${expected} / ${status}`);
}
const fresh = () => ({cases:0,rounds:0,matches:0,falsePass:0,falseFail:0,review:0,unavailable:0,stable:0,expectedPassCases:0,allThreePassCases:0,gateCases:0,gateRounds:0,gateMatches:0,gateFalsePass:0,gateFalseBlock:0,status:{}});
const groups = Object.fromEntries(['existing','trigger','remaining','quasi','directed','common32'].map(key => [
  key,Object.fromEntries(['v6','recount','v7'].map(version => [version,fresh()]))
]));
const rows = [];
for (const id of [...cases.map(item => item.id),...quasiIds,directedId]) {
  const next = read(pathFor(id));
  const old = id === directedId ? null : baseline(id);
  const expected = next.expected ?? caseById.get(id)?.expected.coverage;
  if (!['충족','미충족'].includes(expected) || next.runs?.length !== 3) throw Error(`신규 출력 누락: ${id}`);
  if (caseById.has(id) && expected !== caseById.get(id).expected.coverage) throw Error(`기대값 변경: ${id}`);
  const group = id === directedId ? 'directed' : quasiIds.includes(id) ? 'quasi' : 'existing';
  const source = next.source ?? next.input?.source ?? old?.source ??
    (quasiIds.includes(id) ? read(`cases/holdout/${id}.json`).source : null);
  const statuses = {v6:[],recount:[],v7:next.runs.map(run => run.row?.status ?? null)};
  if (old) {
    if (old.runs?.length !== 3) throw Error(`기존 출력 누락: ${id}`);
    statuses.v6 = old.runs.map(run => baselineRow(id,run).status);
    statuses.recount = old.runs.map(run => coreStatus(id,source,baselineRow(id,run)));
  }
  const subsets = [group];
  if (group === 'existing') {
    subsets.push(next.group === 'trigger' ? 'trigger' : 'remaining');
    if (id !== 'ten-topics-app-update') subsets.push('common32');
  }
  const historic = group === 'existing' ? prior.get(id) : group === 'quasi' ? read(`cases/holdout/${id}/baseline.json`) : null;
  const expectedOther = historic?.expected;
  const gateEligible = !!(expectedOther?.fidelity && expectedOther?.clarity);
  if (group === 'existing' && !historic) throw Error(`전체 판정 이전 출력 누락: ${id}`);
  for (const subset of subsets) {
    for (const version of ['v6','recount','v7']) {
      if (!statuses[version].length) continue;
      const summary = groups[subset][version];
      summary.cases++;
      if (new Set(statuses[version]).size === 1 && statuses[version][0] !== null) summary.stable++;
      if (expected === '충족') {
        summary.expectedPassCases++;
        if (statuses[version].every(status => status === '충족')) summary.allThreePassCases++;
      }
      for (const status of statuses[version]) update(summary,expected,status);
      if (gateEligible) {
        summary.gateCases++;
        for (let i=0;i<3;i++) {
          const response = historic.runs[i].response ?? historic.runs[i].result;
          const fidelity = response.checks.find(check => check.criterion === '원문 충실도')?.status;
          const clarity = response.checks.find(check => check.criterion === '대본의 명료성')?.status;
          const actual = [fidelity,clarity,statuses[version][i]].every(status => status === '충족') ? '통과' : '불통과';
          const wanted = [expectedOther.fidelity,expectedOther.clarity,expected].every(status => status === '충족') ? '통과' : '불통과';
          summary.gateRounds++;
          summary.gateMatches += Number(actual === wanted);
          summary.gateFalsePass += Number(actual === '통과' && wanted === '불통과');
          summary.gateFalseBlock += Number(actual === '불통과' && wanted === '통과');
        }
      }
    }
  }
  rows.push({id,group:next.group,expected,statuses});
}
if (groups.existing.v7.cases !== 33 || groups.quasi.v7.cases !== 3 || groups.directed.v7.cases !== 1 ||
    groups.common32.v7.cases !== 32 || groups.trigger.v7.cases !== 11 ||
    groups.remaining.v7.cases !== 22 || groups.existing.v7.gateCases !== 14 ||
    groups.quasi.v7.gateCases !== 3) throw Error('분모 불일치');
const output = {method:'저장 출력의 같은 ID·회차·기대값 비교. recount는 측정 전 문서의 사후 재분류표에 적힌 기존 자동 칸 답 ID만 다시 센 추정값이며 모델 재실행이 아니다. D057은 별도의 최종 통과·불통과 집계 규칙이다.',measurement:{startedAt:measurement.startedAt,finishedAt:measurement.finishedAt,version:measurement.version,codeSha256:measurement.codeSha256,fixtureSha256:measurement.fixtureSha256,cli:measurement.cli,actualModelVersion:measurement.actualModelVersion},sources:{fixtures:'cases/coverage-slots/fixtures.json',old:'cases/coverage-slots-ab/runs/<id>.json',new:'cases/coverage-core-one/runs/<id>.json',recount:'docs/validation/coverage-core-one.md#자동-칸'},groups,rows};
writeFileSync(new URL('./summary.json',import.meta.url),JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify(groups,null,2));
