import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {link, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {checklistEvidenceError, checklistFileError} from './coverage.mjs';

const policy = JSON.parse(readFileSync(new URL('./config/coverage-core-one.json', import.meta.url), 'utf8'));
export const checklistPromptVersion = policy.version;
const generationPrompt = policy.generationPrompt.join('\n');
const comparisonPrompt = policy.comparisonPrompt.join('\n');
const formatError = '이 항목의 판정 형식을 확인할 수 없어요. 다시 시도해 주세요.';
const categories = [
  {id: 'core', field: 'core', category: '핵심', question: '원문의 중심 내용은 무엇인가?', required: true},
  {id: 'condition', field: 'conditions', category: '조건', question: '핵심의 의미를 바꾸는 조건은 무엇인가?', required: true},
  {id: 'optional', field: 'optional', category: '선택', question: '요지를 보충하는 정보는 무엇인가?', required: false},
];
const pending = new Map();
const hasText = value => typeof value === 'string' && Boolean(value.trim());

function verifiedSource(value, source, verifyReason) {
  const genreReason = verifyReason({reason: value?.genreReason}, [], {});
  if (genreReason === null || (value.genre !== null && (typeof value.genre !== 'string' || !Object.hasOwn(policy.genres, value.genre))) ||
      categories.some(({field}) => !Array.isArray(value[field])) || value.core.length > 2) {
    throw new Error(formatError);
  }
  const coreReason = value.core.length ? null : verifyReason({reason: value.coreReason}, [], {});
  if (!value.core.length && coreReason === null) throw new Error(formatError);

  const slots = categories.map(({id, field, category, question, required}) => {
    const answers = value[field].map((answer, index) => {
      const rationale = verifyReason({reason: answer?.rationale}, [], {});
      if (!hasText(answer?.text) || !hasText(answer.sourceQuote) || !source.includes(answer.sourceQuote) || rationale === null) {
        throw new Error(checklistEvidenceError);
      }
      return {id: id + '-' + (index + 1), category, text: answer.text.trim(), sourceQuote: answer.sourceQuote, rationale};
    });
    const reason = id === 'core' ? coreReason : null;
    const state = answers.length ? '답 있음' : id === 'core' ? '원문 근거 부족' : '해당 없음';
    return {id, category, question, required, state, reason, answers};
  });
  return {genre: policy.genres[value.genre] ?? null, genreId: value.genre, genreReason, slots};
}

async function readTemplate(path, source, sourceSha256, verifyReason, cacheVersion) {
  try {
    const saved = JSON.parse(await readFile(path, 'utf8'));
    if (saved?.promptVersion !== cacheVersion || saved.sourceSha256 !== sourceSha256) throw new Error(checklistFileError);
    return verifiedSource(saved.filled, source, verifyReason);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error(checklistFileError);
  }
}

async function saveFirst(path, directory, data) {
  let temporaryDirectory;
  try {
    await mkdir(directory, {recursive: true, mode: 0o700});
    temporaryDirectory = await mkdtemp(join(directory, '.new-'));
    const temporaryFile = join(temporaryDirectory, 'checklist.json');
    await writeFile(temporaryFile, JSON.stringify(data, null, 2) + '\n', {mode: 0o600});
    await link(temporaryFile, path);
  } catch (error) {
    if (error.code !== 'EEXIST') throw new Error(checklistFileError);
  } finally {
    if (temporaryDirectory) await rm(temporaryDirectory, {recursive: true, force: true});
  }
}

export async function loadCoverageCoreOne(source, directory, ask, verifyReason, cacheVersion = checklistPromptVersion) {
  const sourceSha256 = createHash('sha256').update(source).digest('hex');
  const cacheDir = resolve(directory, 'versions', cacheVersion);
  const path = join(cacheDir, sourceSha256 + '.json');
  const existing = await readTemplate(path, source, sourceSha256, verifyReason, cacheVersion);
  if (existing) return existing;
  if (!pending.has(path)) {
    const creation = (async () => {
      if (await readTemplate(path, source, sourceSha256, verifyReason, cacheVersion)) return;
      const filled = JSON.parse(await ask(generationPrompt, {source}));
      verifiedSource(filled, source, verifyReason);
      await saveFirst(path, cacheDir, {promptVersion: cacheVersion, sourceSha256, generatedAt: new Date().toISOString(), filled});
    })().finally(() => pending.delete(path));
    pending.set(path, creation);
  }
  await pending.get(path);
  const saved = await readTemplate(path, source, sourceSha256, verifyReason, cacheVersion);
  if (!saved) throw new Error(checklistFileError);
  return saved;
}

export function coreOneAnswers(template) {
  return template.slots.flatMap(slot => slot.answers.map(answer => ({
    ...answer, grade: slot.required ? '필수' : '선택', slotId: slot.id, question: slot.question,
  })));
}

function checkComparison(value, answers, script, verifyReason) {
  if (!Array.isArray(value?.items) || value.items.length !== answers.length || !Array.isArray(value.unsupportedClaims)) {
    throw new Error(formatError);
  }
  const byId = new Map(value.items.map(item => [item?.id, item]));
  const items = answers.map(item => {
    const row = byId.get(item.id);
    if (!['있음', '없음', '의미 바뀜'].includes(row?.status)) throw new Error(formatError);
    const hasQuote = row.status !== '없음';
    if (!hasQuote && row.scriptQuote != null) throw new Error(checklistEvidenceError);
    const reason = verifyReason({reason: row.reason, evidence: {script: row.scriptQuote}}, hasQuote ? ['script'] : [], {script});
    if (reason === null) throw new Error(checklistEvidenceError);
    return {...item, status: row.status, scriptQuote: hasQuote ? row.scriptQuote : null, reason};
  });
  const unsupportedClaims = value.unsupportedClaims.map(claim => {
    if (!['core', 'condition'].includes(claim?.slotId)) throw new Error(formatError);
    const reason = verifyReason({reason: claim.reason, evidence: {script: claim.scriptQuote}}, ['script'], {script});
    if (reason === null) throw new Error(checklistEvidenceError);
    return {slotId: claim.slotId, scriptQuote: claim.scriptQuote, reason};
  });
  return {items, unsupportedClaims};
}

export async function assessCoverageCoreOne({source, script}, directory, ask, verifyReason, cacheVersion = checklistPromptVersion) {
  const template = await loadCoverageCoreOne(source, directory, ask, verifyReason, cacheVersion);
  if (!template.genreId) return {
    ...template, status: '검토 필요', reason: '원문 유형을 확인하기 어려워요. ' + template.genreReason, items: [], unsupportedClaims: [],
  };
  const answers = coreOneAnswers(template);
  const requested = answers.map(({id, category, text, sourceQuote}) => ({id, category, text, sourceQuote}));
  const core = template.slots[0];
  const missingSlots = core.answers.length ? [] : [{id: core.id, question: core.question, reason: core.reason}];
  const comparison = JSON.parse(await ask(comparisonPrompt, {script, items: requested, missingSlots}));
  const {items, unsupportedClaims} = checkComparison(comparison, answers, script, verifyReason);
  const failed = items.filter(item => item.grade === '필수' && item.status !== '있음');
  const reasons = [];
  if (failed.length) reasons.push('빠지거나 달라진 핵심·조건 · ' + failed.map(item => item.text).join(', '));
  if (unsupportedClaims.length) reasons.push('입력 원문에서 근거를 확인하기 어려운 중심 주장이 있어요.');
  const status = reasons.length ? '미충족' : missingSlots.length ? '검토 필요' : '충족';
  const reason = reasons.length ? reasons.join(' / ') : missingSlots.length
    ? '원문에서 중심 내용을 확인하기 어려워요. ' + core.reason
    : '원문의 핵심과 의미를 바꾸는 조건이 대본에 담겨 있어요.';
  return {...template, status, reason, items, unsupportedClaims};
}

export function coreOneFormatMessage(error) {
  return [checklistFileError, checklistEvidenceError, formatError].find(message => error.message === message);
}
