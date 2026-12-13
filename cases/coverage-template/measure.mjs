import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { evaluateCoverage, generateCoverageChecklist } from '../../evaluate.mjs';

const dir = fileURLToPath(new URL('./', import.meta.url));
const hash = (value) => createHash('sha256').update(value).digest('hex');
const fileHash = async (name) => hash(await readFile(new URL(`../../${name}`, import.meta.url)));
const fixturesText = await readFile(join(dir, 'fixtures.json'));
const directedText = await readFile(join(dir, 'directed-fixtures.json'));
const fixtures = JSON.parse(fixturesText);
const directed = JSON.parse(directedText);
if (fixtures.cases.length !== 50 || fixtures.cases.filter((item) => item.expected.coverage !== null).length !== 33
  || directed.directed.length !== 7 || directed.descriptive.length !== 4) {
  throw new Error('동결 입력의 사례 수와 기대값 수가 다릅니다.');
}

const article = directed.descriptive.find((item) => item.id === 'descriptive-shortus-004-acquittal');
if (!article?.sourceUrl || article.source || article.sourceMode !== 'live-article-text') {
  throw new Error('화투 기사의 URL·원문 비저장 설정을 확인하세요.');
}
const articleFetchedAt = new Date().toISOString();
const response = await fetch(article.sourceUrl, { signal: AbortSignal.timeout(20000) });
if (!response.ok) throw new Error(`화투 기사 가져오기 실패: HTTP ${response.status}`);
const html = await response.text();
const tree = parse(html);
function findArticle(node) {
  if (node?.attrs?.some((attr) => attr.name === 'id' && attr.value === 'articleWrap')) return node;
  for (const child of node?.childNodes ?? []) {
    const found = findArticle(child);
    if (found) return found;
  }
  return null;
}
function content(node) {
  if (node.nodeName === '#text') return node.value;
  return (node.childNodes ?? []).map(content).join('');
}
const articleNode = findArticle(tree);
const storyNode = (articleNode?.childNodes ?? []).find((node) => node.attrs?.some((attr) =>
  attr.name === 'class' && attr.value.split(/\s+/).includes('story-news')));
const paragraphs = (storyNode?.childNodes ?? [])
  .filter((node) => node.nodeName === 'p' && !node.attrs?.some((attr) => attr.name === 'class' && attr.value.includes('copyright')))
  .map((node) => content(node).trim()).filter((text) => text && !text.includes('@yna.co.kr'));
if (paragraphs.length < 5 || !paragraphs.join(' ').includes('6만6천900원')
  || !paragraphs.join(' ').includes('무죄')) throw new Error('화투 기사 본문 추출을 확인할 수 없습니다.');
const articleText = paragraphs.join('\n\n');
const articleSha256 = hash(articleText);

const codeHashes = {
  evaluateSha256: await fileHash('evaluate.mjs'),
  coverageSha256: await fileHash('coverage.mjs'),
  configSha256: await fileHash('config/coverage-v4.json'),
};
const meta = {
  startedAt: new Date().toISOString(),
  fixtureSha256: hash(fixturesText),
  directedFixtureSha256: hash(directedText),
  ...codeHashes,
  promptVersion: '4',
  backend: 'production evaluateCoverage / 기본 Codex CLI',
  cliVersion: execFileSync('codex', ['--version'], { encoding: 'utf8' }).trim(),
  actualModelVersion: null,
  cachePlan: '각 원문에서 새 목록을 1회 생성하고 같은 목록으로 대본을 3회 평가',
};
const mainCases = fixtures.cases.map(({ id, group, sourceGroup, trigger, input, expected, initialExpectedCoverage }) => ({
  id, group, sourceGroup, trigger, input, expected, initialExpectedCoverage, runs: [],
}));
const additional = [...directed.directed.map((item) => ({ ...item, class: 'directed' })),
  ...directed.descriptive.map((item) => ({ ...item, class: 'descriptive' }))];
const additionalCases = additional.map((item) => ({
  id: item.id,
  class: item.class,
  kind: item.kind,
  input: item.sourceMode === 'live-article-text'
    ? { sourceUrl: item.sourceUrl, sourceSha256: articleSha256, sourceParagraphs: paragraphs.length, script: item.script }
    : { source: item.source, script: item.script },
  expected: item.expectedCoverage,
  expectedBasis: item.expectedBasis,
  expectedOrigin: item.expectedOrigin,
  runs: [],
}));
const mainResults = { ...meta, results: mainCases };
const additionalResults = {
  ...meta,
  articleSource: { url: article.sourceUrl, sha256: articleSha256, fetchedAt: articleFetchedAt, paragraphCount: paragraphs.length,
    note: '실제 기사 본문을 모델에 전달했으나 전문은 결과에 저장하지 않음' },
  results: additionalCases,
};
const mainSources = [...new Set(mainCases.map((item) => item.input.source.trim()))]
  .map((source) => ({ source, sourceSha256: hash(source), lists: [] }));
const additionalSources = [...new Map(additional.map((item) => {
  const source = item.sourceMode === 'live-article-text' ? articleText : item.source;
  return [source.trim(), { source, sourceSha256: hash(source.trim()), sourceUrl: item.sourceUrl ?? null, lists: [] }];
})).values()];
const mainLists = { ...meta, sources: mainSources };
const additionalLists = { ...meta, sources: additionalSources.map(({ source, ...rest }) => ({
  ...(rest.sourceUrl ? {} : { source }), ...rest,
})) };
const runtimeSource = new Map(additional.map((item) => [item.id,
  item.sourceMode === 'live-article-text' ? articleText : item.source]));

async function verifyFrozen() {
  if (hash(await readFile(join(dir, 'fixtures.json'))) !== meta.fixtureSha256
    || hash(await readFile(join(dir, 'directed-fixtures.json'))) !== meta.directedFixtureSha256
    || await fileHash('evaluate.mjs') !== codeHashes.evaluateSha256
    || await fileHash('coverage.mjs') !== codeHashes.coverageSha256
    || await fileHash('config/coverage-v4.json') !== codeHashes.configSha256) {
    throw new Error('측정 중 입력 또는 판정 설정이 변경됐습니다.');
  }
}
const saves = new Map();
async function save(name, data) {
  const path = join(dir, name);
  const snapshot = JSON.stringify(data, null, 2) + '\n';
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
      await verifyFrozen();
      await task(row);
    }
  }));
}
const base = await mkdtemp(join(tmpdir(), 'shortus-template-'));
const additionalCache = join(base, 'additional');
const mainCache = join(base, 'main');
try {
  for (const name of ['results.json', 'lists.json', 'directed-results.json', 'directed-lists.json']) {
    await writeFile(join(dir, name), '{}\n', { flag: 'wx' });
  }
  await verifyFrozen();
  await pool(additionalSources, async (item) => {
    const start = new Date().toISOString();
    let items = [], error = null;
    try { items = await generateCoverageChecklist(item.source, { checklistDir: additionalCache }); }
    catch (cause) { error = cause.message; }
    const saved = additionalLists.sources.find((source) => source.sourceSha256 === item.sourceSha256);
    saved.lists.push({ round: 1, start, finishedAt: new Date().toISOString(), items, error });
    await save('directed-lists.json', additionalLists);
  });
  console.log('추가 지시 사례 목록 생성 완료', additionalSources.length);
  for (let round = 1; round <= 3; round++) {
    await pool(additionalCases, async (item) => {
      const start = new Date().toISOString();
      const row = await evaluateCoverage({ source: runtimeSource.get(item.id), script: item.input.script },
        { checklistDir: additionalCache });
      item.runs.push({ round, start, finishedAt: new Date().toISOString(), row });
      await save('directed-results.json', additionalResults);
    });
    console.log('추가 지시 사례', round, '회차 완료');
  }

  await pool(mainSources, async (item) => {
    const start = new Date().toISOString();
    let items = [], error = null;
    try { items = await generateCoverageChecklist(item.source, { checklistDir: mainCache }); }
    catch (cause) { error = cause.message; }
    item.lists.push({ round: 1, start, finishedAt: new Date().toISOString(), items, error });
    await save('lists.json', mainLists);
  });
  console.log('50건의 고유 원문 목록 생성 완료', mainSources.length);
  for (let round = 1; round <= 3; round++) {
    await pool(mainCases, async (item) => {
      const start = new Date().toISOString();
      const row = await evaluateCoverage(item.input, { checklistDir: mainCache });
      item.runs.push({ round, start, finishedAt: new Date().toISOString(), row });
      await save('results.json', mainResults);
    });
    console.log('기존 50건', round, '회차 완료');
  }
  mainResults.finishedAt = additionalResults.finishedAt = mainLists.finishedAt = additionalLists.finishedAt = new Date().toISOString();
  await Promise.all([
    save('results.json', mainResults), save('lists.json', mainLists),
    save('directed-results.json', additionalResults), save('directed-lists.json', additionalLists),
  ]);
} finally {
  await rm(base, { recursive: true, force: true });
}
