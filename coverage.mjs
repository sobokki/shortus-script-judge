import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {link, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';

const policy = JSON.parse(readFileSync(new URL('./config/coverage-v4.json', import.meta.url), 'utf8'));
export const checklistPromptVersion = policy.version;
export const checklistFileError = '저장된 핵심 체크리스트를 확인할 수 없어요. 파일 형식과 원문 인용을 확인해 주세요.';
export const checklistEvidenceError = '판정 근거의 인용을 입력과 대조하지 못했어요. 다시 시도해 주세요.';
const formatError = '이 항목의 판정 형식을 확인할 수 없어요. 다시 시도해 주세요.';
const pendingChecklists = new Map();
const generationPrompt = policy.generationPrompt.join('\n');
const comparisonPrompt = policy.comparisonPrompt.join('\n');

function checkItems(items, source, verifyReason, allowEmpty = false) {
  const ids = new Set();
  return Array.isArray(items) && (items.length > 0 || allowEmpty) && items.every(item => {
    if (typeof item?.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(item.id) || ids.has(item.id) ||
        typeof item.text !== 'string' || !item.text.trim() || typeof item.sourceQuote !== 'string' ||
        !item.sourceQuote.trim() || !source.includes(item.sourceQuote)) return false;
    if (verifyReason && (item.grade !== '필수' ||
        verifyReason({reason: item.rationale}, [], {}) === null)) return false;
    ids.add(item.id);
    return true;
  });
}

async function readChecklist(path, source, sourceSha256, verifyReason) {
  let raw;
  try {
    raw = await readFile(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error(checklistFileError);
  }
  let checklist;
  try {
    checklist = JSON.parse(raw);
  } catch {
    throw new Error(checklistFileError);
  }
  const current = checklist?.promptVersion === checklistPromptVersion;
  const validateReason = current ? verifyReason : null;
  const allowEmpty = current && verifyReason({reason: checklist?.emptyReason}, [], {}) !== null;
  if (checklist?.sourceSha256 !== sourceSha256 || typeof checklist.promptVersion !== 'string' ||
      !checklist.promptVersion.trim() || typeof checklist.generatedAt !== 'string' ||
      !Number.isFinite(Date.parse(checklist.generatedAt)) ||
      !checkItems(checklist.generatedItems, source, validateReason, allowEmpty) ||
      !checkItems(checklist.items, source, validateReason, allowEmpty)) {
    throw new Error(checklistFileError);
  }
  return checklist;
}

async function saveFirstChecklist(directory, path, checklist) {
  let temporaryDirectory;
  try {
    await mkdir(directory, {recursive: true, mode: 0o700});
    temporaryDirectory = await mkdtemp(join(directory, '.new-'));
    const temporaryFile = join(temporaryDirectory, 'checklist.json');
    await writeFile(temporaryFile, JSON.stringify(checklist, null, 2) + '\n', {mode: 0o600});
    // An atomic hard link fails if another process has already published this checklist.
    await link(temporaryFile, path);
  } catch (error) {
    if (error.code !== 'EEXIST') throw new Error(checklistFileError);
  } finally {
    if (temporaryDirectory) await rm(temporaryDirectory, {recursive: true, force: true});
  }
}

async function generateChecklist(source, sourceSha256, directory, path, ask, verifyReason) {
  // A different process may have published a valid file while this caller was waiting.
  const existing = await readChecklist(path, source, sourceSha256, verifyReason);
  if (existing) {
    if (existing.promptVersion !== checklistPromptVersion) throw new Error(checklistFileError);
    return;
  }
  const generated = JSON.parse(await ask(generationPrompt, {source}));
  if (!Array.isArray(generated?.items)) throw new Error(formatError);
  const emptyReason = generated.items.length ? null : verifyReason({reason: generated.emptyReason}, [], {});
  if (!generated.items.length && emptyReason === null) throw new Error(formatError);
  const generatedItems = generated.items.map((item, index) => ({
    id: String(index + 1), text: item?.text, sourceQuote: item?.sourceQuote, grade: '필수', rationale: item?.rationale,
  }));
  if (!checkItems(generatedItems, source, verifyReason, Boolean(emptyReason))) throw new Error(checklistEvidenceError);
  await saveFirstChecklist(directory, path, {
    sourceSha256, promptVersion: checklistPromptVersion, generatedAt: new Date().toISOString(),
    generatedItems, items: generatedItems,
    ...(emptyReason && {emptyReason}),
  });
}

export async function checklistItems(source, directory, ask, verifyReason) {
  directory = resolve(directory);
  const sourceSha256 = createHash('sha256').update(source).digest('hex');
  const filename = sourceSha256 + '.json';
  let path = join(directory, filename);
  let stored = await readChecklist(path, source, sourceSha256, verifyReason);
  if (stored && stored.promptVersion !== checklistPromptVersion) {
    // Preserve the first version and its manual edits. Current versions have their own files.
    directory = join(directory, 'versions', checklistPromptVersion);
    path = join(directory, filename);
    stored = await readChecklist(path, source, sourceSha256, verifyReason);
    if (stored && stored.promptVersion !== checklistPromptVersion) throw new Error(checklistFileError);
  }
  if (stored) return stored.items;

  if (!pendingChecklists.has(path)) {
    const generation = generateChecklist(source, sourceSha256, directory, path, ask, verifyReason)
      .finally(() => pendingChecklists.delete(path));
    pendingChecklists.set(path, generation);
  }
  await pendingChecklists.get(path);
  const created = await readChecklist(path, source, sourceSha256, verifyReason);
  if (!created || created.promptVersion !== checklistPromptVersion) throw new Error(checklistFileError);
  return created.items;
}

export async function assessCoverage({source, script}, directory, ask, verifyReason) {
  const checklist = await checklistItems(source, directory, ask, verifyReason);
  if (!checklist.length) return {
    status: '미충족',
    reason: '입력 원문에서 핵심 정보의 근거를 확인할 수 없어요. 표나 관련 자료가 있다면 함께 입력해 주세요.',
    items: [],
    unsupportedClaims: [],
  };
  const requested = checklist.map(({id, text, sourceQuote}) => ({id, text, sourceQuote}));
  const result = JSON.parse(await ask(comparisonPrompt, {sourceText: source, script, items: requested}));
  if (!Array.isArray(result?.items) || result.items.length !== checklist.length || !Array.isArray(result.unsupportedClaims)) {
    throw new Error(formatError);
  }
  const byId = new Map(result.items.map(item => [item?.id, item]));

  const items = checklist.map(item => {
    const row = byId.get(item.id);
    if (!['있음', '없음'].includes(row?.status)) throw new Error(formatError);
    const present = row.status === '있음';
    if (!present && row.scriptQuote != null) throw new Error(checklistEvidenceError);
    const reason = verifyReason({reason: row.reason, evidence: {script: row.scriptQuote}}, present ? ['script'] : [], {script});
    if (reason === null) throw new Error(checklistEvidenceError);
    const {id, text, sourceQuote, grade, rationale} = item;
    return {id, text, sourceQuote, grade, rationale, status: row.status, scriptQuote: present ? row.scriptQuote : null, reason};
  });
  const unsupportedClaims = result.unsupportedClaims.map(claim => {
    const scriptQuote = claim?.scriptQuote;
    const reason = verifyReason({reason: claim?.reason, evidence: {script: scriptQuote}}, ['script'], {script});
    if (reason === null) throw new Error(checklistEvidenceError);
    return {scriptQuote, reason};
  });

  const missing = items.filter(item => item.status === '없음');
  const reasons = [];
  if (missing.length) reasons.push('빠지거나 달라진 핵심 정보 · ' + missing.map(item => item.text).join(', '));
  if (unsupportedClaims.length) reasons.push('입력 원문에서 근거를 확인하기 어려운 중심 주장이 있어요.');
  return {
    status: reasons.length ? '미충족' : '충족',
    reason: reasons.length ? reasons.join(' / ') : '원문의 핵심 정보가 대본에 모두 담겨 있어요.',
    items,
    unsupportedClaims,
  };
}

export function coverageFormatMessage(error) {
  return [checklistFileError, checklistEvidenceError, formatError].find(message => message === error.message);
}
