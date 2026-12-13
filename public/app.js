import {isYoutubeLink, youtubeNotice} from './youtube.mjs';

const form = document.querySelector('form');
const result = document.querySelector('#result');
const status = document.querySelector('#status');
const sourceField = form.elements.source;
const submitButton = form.querySelector('button[type=submit]');
const isLink = () => /^https?:\/\/\S+$/i.test(sourceField.value.trim()) || isYoutubeLink(sourceField.value.trim());
const sourceStatus = document.querySelector('#source-status');
let timer;
let pendingSource;
let evaluating = false;
let revision = 0;

// cases/holdout/{galaxy-buds-plus,google-mountain-view,wedding-guests}/baseline.json
// 전체 POST /evaluate 9회의 startedAt~finishedAt 중앙값 17.266초를 정수로 표시한다.
const typicalSeconds = 17;
const progress = document.querySelector('#evaluation-progress');
const track = progress.querySelector('[role=progressbar]');
const fill = progress.querySelector('.progress-fill');
const caption = document.querySelector('#progress-caption');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let progressTimer;

function setProgress(value, description) {
  track.setAttribute('aria-valuenow', String(value));
  track.setAttribute('aria-valuetext', description);
  fill.style.transform = 'scaleX(' + value / 100 + ')';
}

function startProgress() {
  const started = performance.now();
  function update() {
    const seconds = Math.floor((performance.now() - started) / 1000);
    const fraction = Math.min(seconds / typicalSeconds, 1);
    let value = Math.round(90 * (1 - (1 - fraction) ** 2));
    if (reducedMotion.matches) value = Math.floor(value / 10) * 10;
    setProgress(value, '예상 진행률 ' + value + '%');
    caption.textContent = seconds > typicalSeconds
      ? '평소보다 오래 걸리고 있어요. 모델 응답을 기다리는 중이에요'
      : '판정 중이에요 · 보통 약 ' + typicalSeconds + '초 걸려요 · ' + seconds + '초 경과';
  }
  delete progress.dataset.state;
  update();
  progress.hidden = false;
  progress.dataset.state = 'running';
  progressTimer = setInterval(update, 1000);
}

function failProgress() {
  clearInterval(progressTimer);
  progress.dataset.state = 'error';
  track.setAttribute('aria-valuetext', '판정 오류');
  caption.textContent = '';
}

const bulkField = form.elements.script;
const sceneList = document.querySelector('#scenes');
const splitScenes = text => text.split(/\n[^\S\n]*\n/u).map(part => part.trim()).filter(Boolean);
const cardScenes = () => [...sceneList.querySelectorAll('textarea')].map(field => field.value.trim()).filter(Boolean);
let lastBulkValue;

function addScene(value = '') {
  const label = document.createElement('label');
  const first = sceneList.childElementCount === 0;
  label.textContent = first ? '첫 장면 (훅)' : '장면 ' + (sceneList.childElementCount + 1);
  const field = document.createElement('textarea');
  field.rows = 2;
  field.setAttribute('aria-describedby', 'timing-help');
  field.required = first;
  if (first) {
    field.addEventListener('input', () => {
      field.setCustomValidity(field.value && !field.value.trim() ? '첫 장면 대사를 입력해 주세요.' : '');
    });
  }
  field.value = value;
  label.append(field);
  sceneList.append(label);
  return field;
}

document.querySelector('#add-scene').addEventListener('click', () => addScene().focus());
for (const radio of form.querySelectorAll('[name=mode]')) {
  radio.addEventListener('change', () => {
    const cards = radio.value === 'cards';
    if (cards && bulkField.value !== lastBulkValue) {
      sceneList.replaceChildren();
      for (const part of splitScenes(bulkField.value)) addScene(part);
      while (sceneList.childElementCount < 2) addScene();
    } else if (!cards) {
      bulkField.value = cardScenes().join('\n\n');
      lastBulkValue = bulkField.value;
    }
    bulkField.disabled = cards;
    for (const field of sceneList.querySelectorAll('textarea')) field.disabled = !cards;
    document.querySelector('#card-input').hidden = !cards;
    document.querySelector('#bulk-input').hidden = cards;
  });
}

function updateButton() {
  submitButton.disabled = evaluating || isLink();
}

function sourceChanged() {
  clearTimeout(timer);
  pendingSource?.abort();
  sourceStatus.textContent = '';
  sourceStatus.classList.remove('error');
  sourceField.removeAttribute('aria-invalid');
  updateButton();
  if (!isLink()) return;

  const url = sourceField.value.trim();
  if (isYoutubeLink(url)) {
    sourceStatus.textContent = youtubeNotice;
    sourceStatus.classList.add('error');
    sourceField.setAttribute('aria-invalid', 'true');
    return;
  }
  const controller = new AbortController();
  pendingSource = controller;
  sourceStatus.textContent = '기사 본문을 가져오는 중…';
  timer = setTimeout(async () => {
    try {
      const data = await requestEvaluation(url, '', controller.signal);
      if (controller.signal.aborted || sourceField.value.trim() !== url) return;
      if (!data.sourcePreview) throw new Error();
      sourceField.value = data.sourcePreview;
      sourceStatus.textContent = '기사 본문을 불러왔어요.';
    } catch {
      if (controller.signal.aborted) return;
      sourceStatus.textContent = '기사 본문을 가져오지 못했어요. 링크를 확인하거나 본문을 직접 붙여넣어 주세요.';
      sourceStatus.classList.add('error');
      sourceField.setAttribute('aria-invalid', 'true');
    } finally {
      if (!controller.signal.aborted) updateButton();
    }
  }, 350);
}

sourceField.addEventListener('input', sourceChanged);
sourceChanged();
form.addEventListener('input', () => {
  revision++;
  clearInterval(progressTimer);
  progress.hidden = true;
  result.hidden = true;
  status.textContent = '';
});
form.addEventListener('submit', event => {
  event.preventDefault();
  evaluateForm();
});
function criterionId(name) {
  return 'criterion-' + name.replaceAll(' ', '-');
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function shortWarning(text) {
  const length = /^분량 (.+) (짧음|김)$/.exec(text);
  if (length) return '분량이 목표보다 ' + length[1] + (length[2] === '짧음' ? ' 짧아요.' : ' 길어요.');
  return {
    '분량 경계 부근: 실제 시간 확인 필요': '분량이 경계 부근이에요. 실제 시간을 확인해 주세요.',
    '첫 장면 훅 미충족': '첫 장면의 훅을 확인해 주세요.',
    '장면 반복 있음': '반복되는 장면을 확인해 주세요.',
  }[text] ?? text;
}

function showVerdict({verdict}) {
  const title = document.querySelector('#verdict-title');
  const passed = verdict.result === '통과';
  title.dataset.state = passed ? 'pass' : 'fail';
  const icon = element('span', passed ? '✓' : '!', 'verdict-icon');
  icon.setAttribute('aria-hidden', 'true');
  title.replaceChildren(icon, verdict.result);
  for (const [index, name] of verdict.blockedBy.entries()) {
    const id = criterionId(name);
    const link = element('a', name === '대본의 명료성' ? '명료성' : name);
    link.href = '#' + id;
    link.addEventListener('click', event => {
      event.preventDefault();
      const row = document.getElementById(id);
      row.open = true;
      row.scrollIntoView({block: 'nearest'});
      row.querySelector('summary').focus({preventScroll: true});
    });
    title.append(index === 0 ? ': ' : ', ', link);
  }
  const warnings = document.querySelector('#verdict-details');
  warnings.replaceChildren(...verdict.warnings.map(text => element('li', shortWarning(text))));
  warnings.hidden = !verdict.warnings.length;
  document.querySelector('#verdict-note').hidden = passed;
}

const sentences = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('ko', {granularity: 'sentence'}) : null;

function firstSentence(text) {
  if (sentences) {
    for (const part of sentences.segment(text)) return part.segment;
  }
  return text.match(/^.*?[.!?](?:\s+|$)/s)?.[0] ?? text;
}

function evidenceLines(row, input) {
  const lines = new Set();
  const quotes = [...(row.reason ?? '').matchAll(/‘([^’]+)’/gu)].map(match => match[1]);
  for (const [field, label] of [['source', '원문'], ['script', '대본']]) {
    const explicit = row.evidence?.[field];
    const matches = explicit ? [explicit] : quotes.filter(quote => input[field]?.includes(quote));
    for (const quote of matches) lines.add(label + ' · ' + quote);
  }
  return lines;
}

function renderCheck(row, editorHost, input = {}) {
  const state = row.status ?? '판정 불가';
  const ok = ['충족', '반복 없음'].includes(state);
  const group = element('details', null, 'check-row');
  group.id = criterionId(row.criterion);
  group.open = !ok;
  const heading = element('summary');
  const name = row.criterion === '대본의 명료성' ? '명료성' : row.criterion;
  const badgeClass = ok ? 'pass' : state === '미충족' ? 'fail' : 'review';
  heading.append(element('strong', name), element('span', state, 'badge ' + badgeClass));
  const count = row.suggestion ? 1 : row.suggestions?.length;
  if (count) heading.append(element('span', '제안 ' + count, 'suggestion-count'));
  group.append(heading);

  const more = element('details', null, 'check-more');
  more.append(element('summary', '자세히 보기'));
  if (row.reason) {
    const lead = ok ? row.reason : firstSentence(row.reason);
    group.append(element('p', lead, 'check-reason'));
    const rest = row.reason.slice(lead.length);
    if (rest) more.append(element('p', rest));
  }
  if (row.suggestion) {
    const {before, after, why} = row.suggestion;
    const proposal = element('details', null, 'expression-proposal');
    const change = element('summary', '‘' + before + '’ → ‘' + after + '’');
    change.title = why;
    proposal.append(change, element('p', why));
    group.append(proposal);
  }
  for (const suggestion of row.suggestions ?? []) {
    group.append(element('p', suggestion.reason));
    more.append(element('p', '장면 ' + suggestion.earlierScene + ' · ' + suggestion.earlierQuote),
      element('p', '장면 ' + suggestion.laterScene + ' · ' + suggestion.laterQuote));
  }
  if (!row.slots && !row.items?.length) {
    for (const line of evidenceLines(row, input)) more.append(element('p', line));
  }
  const coverage = coverageDetails(row);
  if (coverage) {
    const editor = coverage.querySelector('.coverage-editor-checklist');
    if (editor) editorHost.append(editor);
    more.append(coverage);
  }
  for (const claim of row.unsupportedClaims ?? []) more.append(element('p', claim.reason));
  if (more.childElementCount > 1) group.append(more);
  return group;
}

function renderResults(data, input) {
  showVerdict(data);
  const editor = document.querySelector('#editor-list');
  editor.replaceChildren();
  document.querySelector('#content-checks').replaceChildren(...data.checks.map(row => renderCheck(row, editor, input)));
  const shorts = document.querySelector('#hook-check');
  shorts.replaceChildren(renderCheck(data.hook, editor, input));
  if (data.repetition) shorts.append(renderCheck({...data.repetition, criterion: '장면 반복'}, editor));
  const length = data.length;
  const section = document.querySelector('#length-check');
  section.hidden = !length;
  if (length) {
    section.querySelector('details').open = false;
    document.querySelector('#length-value').textContent =
      '약 ' + formatSeconds(length.seconds) + ' (' + length.mode + ') · 목표 30~45초';
    const notes = {
      all: '모든 장면의 표시 시간을 합산했어요.',
      partial: '일부 장면에만 시간이 있어 전체 대본의 음절 수로 추정했어요.',
      none: '시간 정보가 없어 전체 대본의 음절 수로 추정했어요.',
    };
    document.querySelector('#length-note').textContent = notes[length.timingAvailability];
    document.querySelector('#length-boundary').hidden = !length.nearBoundary;
  }
}

async function evaluateForm() {
  if (evaluating || isLink()) return;
  const submitted = revision;
  const fields = new FormData(form);
  evaluating = true;
  updateButton();
  result.hidden = true;
  status.textContent = '';
  startProgress();
  try {
    const cards = fields.get('mode') === 'cards';
    const scenes = cards ? cardScenes() : splitScenes(bulkField.value);
    const script = cards ? scenes.join('\n\n') : bulkField.value;
    const data = await requestEvaluation(fields.get('source'), script, undefined, scenes);
    if (submitted !== revision) return;
    renderResults(data, {source: fields.get('source'), script});
    const evaluated = [...data.checks, data.hook].filter(row => row.status);
    const length = data.length;
    clearInterval(progressTimer);
    const applicableChecks = fields.get('source').trim() ? [...data.checks] : [data.checks.find(row => row.criterion === '대본의 명료성')];
    if (scenes.length > 1) applicableChecks.push(data.hook, data.repetition);
    const failedCheck = applicableChecks.find(row => row && row.status == null);
    if (failedCheck) {
      failProgress();
    } else {
      progress.dataset.state = 'complete';
      setProgress(100, '판정 완료');
      caption.textContent = '판정이 끝났어요.';
      await new Promise(resolve => setTimeout(resolve, reducedMotion.matches ? 100 : 230));
      if (submitted !== revision) return;
      progress.hidden = true;
    }
    result.hidden = false;
    const evaluatedCount = evaluated.length + Number(Boolean(data.repetition?.status));
    status.textContent = evaluatedCount
      ? (evaluatedCount + Number(Boolean(length))) + '개 항목을 평가했어요.'
      : (length ? '대본 분량만 계산했어요.' : '판정을 실행하지 못했어요.');
  } catch (error) {
    if (submitted === revision) {
      failProgress();
      status.textContent = error.message || '판정 요청에 실패했어요.';
    }
  } finally {
    evaluating = false;
    updateButton();
  }
}

function coverageItem(item) {
  const entry = document.createElement('li');
  const heading = document.createElement('strong');
  heading.textContent = [item.status, item.text].filter(Boolean).join(' · ');
  entry.append(heading);
  for (const [value, className] of [
    [item.rationale, 'coverage-rationale'],
    [item.sourceQuote && '원문 · ' + item.sourceQuote, 'evidence'],
    [item.scriptQuote && '대본 · ' + item.scriptQuote, 'evidence'],
    [item.reason, ''],
  ]) {
    if (!value) continue;
    const line = document.createElement('p');
    line.className = className;
    line.textContent = value;
    entry.append(line);
  }
  return entry;
}

function coverageDetails(row) {
  if (!row.slots && !row.items?.length) return null;
  const details = document.createElement('div');
  if (row.slots) {
    const type = document.createElement('p');
    type.className = 'coverage-genre';
    type.textContent = '원문 유형 · ' + (row.genre ?? '확인 어려움');
    const genreReason = document.createElement('p');
    genreReason.className = 'coverage-rationale';
    genreReason.textContent = row.genreReason;
    details.append(type, genreReason);
    if (Object.hasOwn(row, 'primary')) {
      const primary = document.createElement('section');
      primary.className = 'coverage-primary';
      const primaryTitle = document.createElement('h3');
      primaryTitle.textContent = '대표 핵심';
      primary.append(primaryTitle);
      if (row.primary) {
        const list = document.createElement('ul');
        list.className = 'coverage-items';
        list.append(coverageItem({...row.primary, reason: null}));
        primary.append(list);
      } else {
        const explanation = document.createElement('p');
        explanation.textContent = '원문에서 대표 핵심을 확인하기 어려워요.';
        primary.append(explanation);
      }
      details.append(primary);
      if (row.editorChecklist?.length) {
        const editor = document.createElement('section');
        editor.className = 'coverage-editor-checklist';
        const editorTitle = document.createElement('h3');
        editorTitle.textContent = '편집자 확인 목록 (자동 판정 안 함)';
        const list = document.createElement('ul');
        list.className = 'coverage-items';
        for (const item of row.editorChecklist) {
          const entry = document.createElement('li');
          const label = document.createElement('label');
          const box = document.createElement('input');
          box.type = 'checkbox';
          const text = document.createElement('span');
          text.textContent = item.text;
          label.append(box, text);
          entry.append(label);
          if (item.sourceQuote || item.rationale || item.scriptQuote) {
            const evidence = document.createElement('details');
            const summary = document.createElement('summary');
            summary.textContent = '자세히 보기';
            evidence.append(summary);
            for (const line of [item.rationale, item.sourceQuote && '원문 · ' + item.sourceQuote,
              item.scriptQuote && '대본 · ' + item.scriptQuote].filter(Boolean)) {
              const paragraph = document.createElement('p');
              paragraph.textContent = line;
              evidence.append(paragraph);
            }
            entry.append(evidence);
          }
          list.append(entry);
        }
        editor.append(editorTitle, list);
        details.append(editor);
      }
      return details;
    }
    const grouped = row.slots.some(slot => slot.id === 'core');
    const questions = document.createElement(grouped ? 'ul' : 'ol');
    questions.className = 'coverage-items';
    questions.setAttribute('aria-label', grouped ? '핵심·조건·선택 정보 대조' : '핵심 전달 질문별 대조');
    const byId = new Map((row.items ?? []).map(item => [item.id, item]));
    for (const slot of row.slots) {
      const question = document.createElement('li');
      question.className = 'coverage-slot';
      const heading = document.createElement('strong');
      const groups = {core: '핵심', condition: '조건', optional: '선택 정보 · 참고(판정에 영향 없음)'};
      heading.textContent = grouped ? groups[slot.id] : slot.question;
      question.append(heading);
      if (slot.answers.length) {
        const answers = document.createElement('ul');
        for (const answer of slot.answers) answers.append(coverageItem(byId.get(answer.id) ?? answer));
        question.append(answers);
      } else {
        const explanation = document.createElement('p');
        explanation.textContent = [slot.state, slot.reason].filter(Boolean).join(' · ');
        question.append(explanation);
      }
      questions.append(question);
    }
    if (row.slots.length) details.append(questions);
    return details;
  }
  const items = document.createElement('ol');
  items.className = 'coverage-items';
  items.setAttribute('aria-label', '원문 정보별 대조');
  for (const item of row.items) items.append(coverageItem(item));
  details.append(items);
  return details;
}

function formatSeconds(value) {
  if (value > 0 && value < 0.05) return '0.1초 미만';
  return Number(value.toFixed(1)) + '초';
}

async function requestEvaluation(source, script, signal, scenes) {
  const response = await fetch('/evaluate', {
    signal, method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({source, script, scenes}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
