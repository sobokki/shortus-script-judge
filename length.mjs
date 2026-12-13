const digitChunk = '\\d+(?:,\\d{3})*';
const numberPattern = new RegExp(`(${digitChunk}(?:\\.\\d+|(?:[십백천만억조경](?:${digitChunk})?)*))|[가-힣]|\\p{Script=Latin}`, 'gu');
const smallUnits = {십: 10n, 백: 100n, 천: 1000n};
const largeUnits = {만: 10000n, 억: 100000000n, 조: 1000000000000n, 경: 10000000000000000n};

function integerSyllables(digits) {
  const value = digits.replace(/^0+/, '');
  if (!value) return 1;
  let count = 0;
  let group = 0;
  for (let end = value.length; end > 0; end -= 4) {
    const part = value.slice(Math.max(0, end - 4), end);
    if (/[1-9]/.test(part) && group) count += 1;
    if (group === 1 && part === '1') {
      group++;
      continue;
    }
    for (const [index, digit] of [...part].entries()) {
      if (digit === '0') continue;
      const unit = index < part.length - 1;
      count += unit && digit !== '1' ? 2 : 1;
    }
    group++;
  }
  return count;
}

function numberSyllables(token) {
  const number = token.replaceAll(',', '');
  if (number.includes('.')) {
    const [whole, fractional] = number.split('.');
    return integerSyllables(whole) + 1 + fractional.length;
  }
  if (/^\d+$/.test(number)) return integerSyllables(number);

  let total = 0n;
  let group = 0n;
  let digits = null;
  for (const field of number.match(/\d+|[십백천만억조경]/g)) {
    if (/^\d+$/.test(field)) {
      digits = BigInt(field);
    } else if (field in smallUnits) {
      group += (digits ?? 1n) * smallUnits[field];
      digits = null;
    } else {
      const value = group + (digits ?? 0n);
      total += (digits === null && group === 0n ? 1n : value) * largeUnits[field];
      group = 0n;
      digits = null;
    }
  }
  return integerSyllables(String(total + group + (digits ?? 0n)));
}

export function countSyllables(script) {
  let total = 0;
  for (const [token, number] of script.normalize('NFKC').matchAll(numberPattern)) {
    total += number ? numberSyllables(number) : 1;
  }
  return total;
}

export const referenceSeconds = 21.1;
export const referenceSyllables = 110; // shortus-001 전체 대본
export const syllablesPerSecond = referenceSyllables / referenceSeconds;
// Boundary bands measured by applying the observed scene pace range in shortus-001.
const estimationBoundaryRanges = [[28.8, 30.5], [43.2, 45.7]];

const validTag = /^([ \t]*)\[(\d+(?:\.\d{1,9})?)초\][ \t]*(?:\r?\n[ \t]*)?/;
const timingLike = /^[ \t]*\[[ \t]*(?:(?:약[ \t]+)?[+-]?[\d.,]+[ \t]*(?:초|seconds?|s)|NaN초|Infinity초|초(?=[ \t]*\]))(?=[ \t\]\r\n]|$)/im;
const blankLines = /(\r?\n[ \t]*(?:\r?\n[ \t]*)+)/;
const timingError = '장면 시간은 [4.4초]처럼 0보다 큰 초 단위로 적어 주세요.';
const normalize = text => text.trim().replace(/\s+/g, ' ');

function readScene(scene) {
  const match = scene.match(validTag);
  const body = match ? match[1] + scene.slice(match[0].length) : scene;
  if (timingLike.test(body) || (match && (!body.trim() || !Number.isFinite(Number(match[2])) || Number(match[2]) <= 0))) {
    throw new Error(timingError);
  }
  return {body, time: match?.[2]};
}

function scaledTime(value, places) {
  const [whole, fractional = ''] = value.split('.');
  return BigInt(whole + fractional.padEnd(places, '0'));
}

function decimalMeasure(times) {
  const places = times.reduce((max, time) => Math.max(max, (time.split('.')[1] ?? '').length), 0);
  const unit = 10n ** BigInt(places);
  const total = times.reduce((sum, time) => sum + scaledTime(time, places), 0n);
  const lower = 30n * unit;
  const upper = 45n * unit;
  const display = value => Number(places
    ? (value / unit) + '.' + String(value % unit).padStart(places, '0')
    : String(value));
  const relation = total < lower ? '짧음' : total > upper ? '김' : '범위 안';
  return {
    seconds: display(total), relation,
    differenceSeconds: display(total < lower ? lower - total : total > upper ? total - upper : 0n),
    nearBoundary: false,
  };
}

function reconcileTimes(grouped, cards) {
  let cursor = 0;
  return cards.map(({body, time: cardTime}) => {
    const expectedText = normalize(body);
    const time = grouped[cursor]?.time;
    let sceneText = '';
    while (cursor < grouped.length && sceneText.length < expectedText.length) {
      const part = grouped[cursor++];
      if (sceneText && part.time) throw new Error('시간은 장면의 맨 앞에 한 번만 입력해 주세요.');
      sceneText += (sceneText ? ' ' : '') + normalize(part.body);
    }
    if (sceneText !== expectedText) throw new Error('시간을 입력한 장면 구분이 대본과 다릅니다.');
    if (time && cardTime) {
      const places = Math.max((time.split('.')[1] ?? '').length, (cardTime.split('.')[1] ?? '').length);
      if (scaledTime(time, places) !== scaledTime(cardTime, places)) throw new Error('같은 장면에 서로 다른 시간을 입력했어요.');
    }
    return time ?? cardTime;
  });
}

function estimate(script) {
  const seconds = countSyllables(script) / syllablesPerSecond;
  const relation = seconds < 30 ? '짧음' : seconds > 45 ? '김' : '범위 안';
  const round = value => Math.round(value * 10) / 10;
  return {
    seconds: round(seconds), relation,
    differenceSeconds: round(seconds < 30 ? 30 - seconds : seconds > 45 ? seconds - 45 : 0),
    nearBoundary: estimationBoundaryRanges.some(([min, max]) => seconds >= min && seconds <= max),
  };
}

export function prepareScript(script, scenes) {
  const parts = script.split(blankLines);
  const grouped = parts.filter((_, index) => index % 2 === 0).map(readScene);
  const plainScript = parts.map((part, index) => index % 2 === 0 ? grouped[index / 2].body : part).join('');
  const cards = scenes?.filter(scene => scene.trim()).map(readScene);
  const scriptTimed = grouped.some(scene => scene.time);
  const cardsTimed = cards?.some(scene => scene.time) ?? false;
  const active = cards?.length ? cards : grouped.filter(scene => scene.body.trim());
  let times = active.map(scene => scene.time);
  if (cards?.length && (scriptTimed || cardsTimed)) {
    if (normalize(cards.map(scene => scene.body).join('\n')) !== normalize(plainScript)) {
      throw new Error('장면 시간과 대본 내용을 대조할 수 없어요. 장면 구분을 확인해 주세요.');
    }
    if (scriptTimed) times = reconcileTimes(grouped, cards);
  }
  if (!plainScript.trim()) throw new Error('대본을 입력해 주세요.');

  const measuredCount = times.filter(Boolean).length;
  const timingAvailability = measuredCount === 0 ? 'none' : measuredCount === times.length ? 'all' : 'partial';
  const measure = timingAvailability === 'all';
  const duration = measure ? decimalMeasure(times) : estimate(plainScript);
  if (!Number.isFinite(duration.seconds)) throw new Error(timingError);
  return {
    script: plainScript,
    scenes: cards?.map(scene => scene.body),
    length: {mode: measure ? '측정' : '추정', ...duration, timingAvailability},
  };
}
