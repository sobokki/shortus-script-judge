import {readFileSync} from 'node:fs';
import {assessCoverageCoreOne, loadCoverageCoreOne} from './coverage-core-one.mjs';

const policy = JSON.parse(readFileSync(new URL('./config/coverage-primary.json', import.meta.url), 'utf8'));
export const checklistPromptVersion = policy.version;

export function loadCoveragePrimary(source, directory, ask, verifyReason) {
  return loadCoverageCoreOne(source, directory, ask, verifyReason, checklistPromptVersion);
}

export async function assessCoveragePrimary(input, directory, ask, verifyReason) {
  const {genre, genreId, genreReason, slots, items} = await assessCoverageCoreOne(
    input, directory, ask, verifyReason, checklistPromptVersion,
  );
  const core = slots.find(slot => slot.id === 'core');
  const primary = items.find(item => item.id === policy.primaryAnswerId) ?? null;
  const editorChecklist = items
    .filter(item => policy.editorChecklist.answerIds.includes(item.id) || policy.editorChecklist.slotIds.includes(item.slotId))
    .map(({id, slotId, category, text, sourceQuote, scriptQuote, rationale}) => ({
      id, slotId, category, text, sourceQuote, scriptQuote, rationale,
    }));
  let status = '검토 필요';
  let reason = genreId ? '원문에서 대표 핵심을 확인하기 어려워요. ' + (core?.reason ?? '')
    : '원문 유형을 확인하기 어려워요. ' + genreReason;
  if (primary) {
    status = primary.status === '있음' ? '충족' : '미충족';
    reason = primary.reason;
  }
  return {
    genre, genreId, genreReason, status, reason, primary, editorChecklist,
    slots: core ? [{...core, answers: core.answers.filter(answer => answer.id === policy.primaryAnswerId)}] : [],
    items: primary ? [primary] : [],
    unsupportedClaims: [],
  };
}
