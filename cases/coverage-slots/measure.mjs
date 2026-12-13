import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { articleText } from '../../article.mjs';
import { evaluateCoverage, generateCoverageChecklist } from '../../evaluate.mjs';

const dir = fileURLToPath(new URL('./', import.meta.url));
const hash = (value) => createHash('sha256').update(value).digest('hex');
const fileHash = async (name) => hash(await readFile(new URL(`../../${name}`, import.meta.url)));
const fixturesText = await readFile(join(dir, 'fixtures.json'));
const referenceText = await readFile(join(dir, 'slot-reference.json'));
const fixtures = JSON.parse(fixturesText);
const matched = fixtures.matched;
const extras = fixtures.extras;
if (matched.length !== 50 || matched.filter((item) => item.expected.coverage !== null).length !== 33
  || extras.length !== 11 || matched.filter((item) => item.historicalTrigger).length !== 16
  || matched.filter((item) => item.causalSports).length !== 1
  || extras.filter((item) => item.causalSports).length !== 2) {
  throw new Error('동결 사례의 수와 그룹을 확인할 수 없습니다.');
}
const holdoutFiles = (await readdir(new URL('../holdout/', import.meta.url)))
  .filter((name) => name.endsWith('.json') && name !== 'template.json');
if (holdoutFiles.length !== fixtures.holdout.populatedCaseFiles.length) {
  throw new Error('보류 사례가 동결 뒤 변경됐습니다.');
}
if (holdoutFiles.length) throw new Error('새 보류 사례의 사람 기준과 입력을 동결한 뒤 별도 실행해야 합니다.');

const actual = extras.find((item) => item.id === 'descriptive-shortus-004-acquittal');
if (!actual?.sourceUrl || actual.source || actual.sourceMode !== 'live-article-text') {
  throw new Error('실제 화투 기사 입력 설정을 확인할 수 없습니다.');
}
const articleFetchedAt = new Date().toISOString();
const actualSource = await articleText(actual.sourceUrl);
const actualSourceSha256 = hash(actualSource);

const hashes = {
  evaluateSha256: await fileHash('evaluate.mjs'),
  coverageSha256: await fileHash('coverage.mjs'),
  slotsEngineSha256: await fileHash('coverage-slots.mjs'),
  configSha256: await fileHash('config/coverage-templates.json'),
  articleModuleSha256: await fileHash('article.mjs'),
};
const meta = {
  startedAt: new Date().toISOString(),
  fixtureSha256: hash(fixturesText),
  slotReferenceSha256: hash(referenceText),
  ...hashes,
  backend: 'production evaluateCoverage / 기본 Codex CLI',
  cliVersion: execFileSync('codex', ['--version'], { encoding: 'utf8' }).trim(),
  actualModelVersion: null,
  cachePlan: '고유 원문에서 새 유형·슬롯 목록을 1회 만들고 같은 목록으로 대본별 3회 평가',
  holdoutCaseCount: holdoutFiles.length,
};

const mainResults = {
  ...meta,
  results: matched.map((item) => ({
    id: item.id, blindId: item.blindId, sourceId: item.sourceId,
    group: item.group, sourceGroup: item.sourceGroup,
    historicalTrigger: item.historicalTrigger, causalSports: item.causalSports,
    input: item.input, expected: item.expected,
    initialExpectedCoverage: item.initialExpectedCoverage, runs: [],
  })),
};
const extraResults = {
  ...meta,
  actualArticle: {
    url: actual.sourceUrl, sourceSha256: actualSourceSha256, fetchedAt: articleFetchedAt,
    length: actualSource.length,
    note: 'production articleText로 읽은 기사 본문을 모델에 사용. 전문은 이 결과에 저장하지 않음',
  },
  results: extras.map((item) => ({
    id: item.id, class: item.class, kind: item.kind,
    historicalTrigger: item.historicalTrigger, causalSports: item.causalSports,
    input: item.sourceMode === 'live-article-text'
      ? { sourceUrl: item.sourceUrl, sourceSha256: actualSourceSha256, script: item.script }
      : { source: item.source, script: item.script },
    expected: item.expectedCoverage, expectedOrigin: item.expectedOrigin,
    expectedBasis: item.expectedBasis, sourceProvenance: item.sourceProvenance,
    runs: [],
  })),
};

function uniqueSources(rows, sourceFor) {
  return [...new Map(rows.map((row) => {
    const source = sourceFor(row).trim();
    return [source, { source, sourceSha256: hash(source), lists: [] }];
  })).values()];
}
const mainSources = uniqueSources(mainResults.results, (row) => row.input.source);
const extraRuntimeSource = new Map(extras.map((item) => [item.id,
  item.sourceMode === 'live-article-text' ? actualSource : item.source]));
const extraSources = uniqueSources(extraResults.results, (row) => extraRuntimeSource.get(row.id));
const mainLists = { ...meta, sources: mainSources };
const extraLists = {
  ...meta,
  sources: extraSources.map((item) => ({
    ...item,
    ...(item.sourceSha256 === actualSourceSha256
      ? { source: undefined, sourceUrl: actual.sourceUrl } : {}),
  })),
};

async function checkFrozen() {
  if (hash(await readFile(join(dir, 'fixtures.json'))) !== meta.fixtureSha256
    || hash(await readFile(join(dir, 'slot-reference.json'))) !== meta.slotReferenceSha256
    || await fileHash('evaluate.mjs') !== hashes.evaluateSha256
    || await fileHash('coverage.mjs') !== hashes.coverageSha256
    || await fileHash('coverage-slots.mjs') !== hashes.slotsEngineSha256
    || await fileHash('config/coverage-templates.json') !== hashes.configSha256
    || await fileHash('article.mjs') !== hashes.articleModuleSha256) {
    throw new Error('측정 중 사람 기준·입력·모델 판정 설정이 변경됐습니다.');
  }
}
const saves = new Map();
async function save(name, value) {
  const path = join(dir, name);
  const snapshot = `${JSON.stringify(value, null, 2)}\n`;
  const job = (saves.get(name) ?? Promise.resolve()).then(async () => {
    await writeFile(`${path}.tmp`, snapshot);
    await rename(`${path}.tmp`, path);
  });
  saves.set(name, job);
  await job;
}
async function pool(rows, task) {
  let index = 0;
  await Promise.all(Array.from({ length: 10 }, async () => {
    while (index < rows.length) {
      const row = rows[index++];
      await checkFrozen();
      await task(row);
    }
  }));
}
async function createLists(sources, publicLists, filename, cache) {
  await pool(sources, async (source) => {
    const start = new Date().toISOString();
    let checklist = null;
    let cacheRecord = null;
    let error = null;
    try {
      checklist = await generateCoverageChecklist(source.source, { checklistDir: cache });
      const raw = await readFile(join(cache, 'versions', '5', `${source.sourceSha256}.json`), 'utf8');
      cacheRecord = JSON.parse(raw);
      if (cacheRecord.sourceSha256 !== source.sourceSha256 || cacheRecord.promptVersion !== '5'
        || !cacheRecord.filled || !Array.isArray(cacheRecord.filled.slots)) {
        throw new Error('생성된 유형·슬롯 원자료 형식을 확인할 수 없습니다.');
      }
    }
    catch (cause) { error = cause.message; }
    const target = publicLists.sources.find((item) => item.sourceSha256 === source.sourceSha256);
    target.lists.push({ round: 1, start, finishedAt: new Date().toISOString(),
      flattenedAnswers: checklist, cacheRecord, error });
    await save(filename, publicLists);
  });
}
async function runCases(rows, sources, publicLists, results, filename, cache, runtimeSource) {
  for (let round = 1; round <= 3; round++) {
    await pool(rows, async (item) => {
      const start = new Date().toISOString();
      const source = runtimeSource(item);
      const sourceHash = hash(source.trim());
      const saved = publicLists.sources.find((row) => row.sourceSha256 === sourceHash);
      const row = saved?.lists[0]?.error
        ? { criterion: '핵심 전달', status: null, reason: saved.lists[0].error }
        : await evaluateCoverage({ source, script: item.input.script }, { checklistDir: cache });
      item.runs.push({ round, start, finishedAt: new Date().toISOString(), row });
      await save(filename, results);
    });
    console.log(filename, round, '회차 완료');
  }
}

const base = await mkdtemp(join(tmpdir(), 'shortus-slots-'));
const extraCache = join(base, 'extra');
const mainCache = join(base, 'matched');
try {
  for (const name of ['results.json', 'lists.json', 'extra-results.json', 'extra-lists.json']) {
    await writeFile(join(dir, name), '{}\n', { flag: 'wx' });
  }
  await checkFrozen();
  await createLists(extraSources, extraLists, 'extra-lists.json', extraCache);
  console.log('추가 원문 목록 생성', extraSources.length);
  await runCases(extraResults.results, extraSources, extraLists, extraResults,
    'extra-results.json', extraCache, (item) => extraRuntimeSource.get(item.id));
  await createLists(mainSources, mainLists, 'lists.json', mainCache);
  console.log('기존 원문 목록 생성', mainSources.length);
  await runCases(mainResults.results, mainSources, mainLists, mainResults,
    'results.json', mainCache, (item) => item.input.source);
  mainResults.finishedAt = extraResults.finishedAt = mainLists.finishedAt = extraLists.finishedAt = new Date().toISOString();
  await Promise.all([
    save('results.json', mainResults), save('lists.json', mainLists),
    save('extra-results.json', extraResults), save('extra-lists.json', extraLists),
  ]);
} finally {
  await rm(base, { recursive: true, force: true });
}
