import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = async (relative) => JSON.parse(await readFile(resolve(here, relative), 'utf8'));
const prior = (await read('../coverage-checklist/D043-reused.json')).results;
const existing = await read('../validation/existing.json');
const mutations = await read('../validation/mutations.json');
const human = (await read('../coverage-checklist/human-reference.json')).cases;
const priorInput = new Map([...existing, ...mutations].map((item) => [item.id, item]));
const humanById = new Map(human.map((item) => [item.id, item]));
const sourceIds = new Map();
const triggerSeeds = ['ten-topics-accessibility', 'ten-topics-cooking', 'd034-crime-full-script', 'd023-prison-original'];
const triggerSources = new Set(triggerSeeds.map((id) => {
  const source = prior.find((item) => item.id === id)?.input.source;
  if (!source) throw new Error(`계기 원문을 찾을 수 없습니다: ${id}`);
  return source;
}));

const cases = prior.map((item, index) => {
  const source = item.input.source;
  if (!sourceIds.has(source)) sourceIds.set(source, `S${String(sourceIds.size + 1).padStart(2, '0')}`);
  const original = priorInput.get(item.id);
  const initialExpectedCoverage = original?.expected?.coverage ?? null;
  if (initialExpectedCoverage !== item.expected) {
    throw new Error(`${item.id}: D043의 최초 기대와 원본이 다릅니다.`);
  }
  const coverage = original?.postExpected?.coverage ?? initialExpectedCoverage;
  const humanReference = humanById.get(item.id);
  return {
    id: item.id,
    blindId: `C${String(index + 1).padStart(2, '0')}`,
    sourceId: sourceIds.get(source),
    group: item.group,
    sourceGroup: item.sourceGroup,
    trigger: triggerSources.has(source),
    input: item.input,
    expected: {
      coverage,
      basis: coverage === null ? '미지정' : item.group === 'mutations' ? '설계자 사전 기대' : 'PM 결정',
      decisionRefs: humanReference?.decisionRefs ?? (original?.postReference ? [original.postReference] : []),
    },
    initialExpectedCoverage,
    ...(humanReference ? {
      humanItems: {
        required: humanReference.humanRequired,
        optional: humanReference.humanOptional,
        uncertain: [],
      },
    } : {}),
  };
});

if (cases.length !== 50 || cases.filter((item) => item.expected.coverage !== null).length !== 33
  || new Set(cases.filter((item) => item.trigger).map((item) => item.sourceId)).size !== 4
  || new Set(cases.map((item) => item.id)).size !== 50) {
  throw new Error('50개 입력·33개 기대값 조건이 맞지 않습니다.');
}

const fixtures = {
  schemaVersion: 1,
  frozenBeforeV3Run: true,
  purpose: 'D043 50개 동일 입력의 v3 사전 기대 동결. 기대 없는 17개는 안정성 분모에만 포함.',
  sourceFiles: [
    '../coverage-checklist/D043-reused.json',
    '../validation/existing.json',
    '../validation/mutations.json',
    '../coverage-checklist/human-reference.json',
  ],
  cases,
};
await mkdir(here, { recursive: true });
await writeFile(resolve(here, 'fixtures.json'), `${JSON.stringify(fixtures, null, 2)}\n`);

let sheet = '# 블라인드 사람 재채점 시트\n\n'
  + '이 시트에는 기존 PM 기대값과 모델 판정을 넣지 않았다. 원문만 읽고 핵심 정보의 필수·선택·경계를 먼저 적은 뒤, 각 대본의 핵심 전달을 판정한다. 각 판단의 이유와 원문 근거를 남긴다. `S`는 원문, `C`는 대본을 뜻하는 중립 번호다. 다른 자료를 열어 기대값을 본 경우 그 사실을 적는다.\n\n'
  + '## 원문만 보고 핵심 정보 분류\n\n';
const sheetSourceIds = new Set(cases.filter((item) => item.expected.coverage !== null).map((item) => item.sourceId));
for (const [source, id] of sourceIds) {
  if (!sheetSourceIds.has(id)) continue;
  sheet += `### ${id}\n\n${source}\n\n| 원문에서 발췌한 내용 | 필수·선택·경계 | 이유 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n|  |  |  |\n\n`;
}
sheet += '## 원문과 대본을 보고 핵심 전달 판정\n\n'
  + '대본의 사실 정확성이나 명료성 평가는 별개다. 핵심 정보가 빠져도 전체 요지와 맥락이 유지되는지, 이용 안내에서는 시청자가 가능한 행동을 잘못 이해하는지를 판단한다.\n\n';
for (const item of cases.filter((row) => row.expected.coverage !== null)) {
  sheet += `### ${item.blindId} · 원문 ${item.sourceId}\n\n${item.input.script}\n\n- 핵심 전달: [ ] 충족  [ ] 미충족  [ ] 아직 판단 못함\n- 이유 및 원문 근거:\n\n`;
}
const sheetPath = resolve(here, '../human-relabel/sheet.md');
await mkdir(dirname(sheetPath), { recursive: true });
await writeFile(sheetPath, sheet);
console.log(`동결 입력 ${cases.length}개, 기대값 ${cases.filter((item) => item.expected.coverage !== null).length}개, 고유 원문 ${sourceIds.size}개`);
