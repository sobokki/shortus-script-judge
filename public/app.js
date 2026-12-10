const form = document.querySelector('form');
const result = document.querySelector('#result');
const status = document.querySelector('#status');
const sourceField = form.elements.source;
const submitButton = form.querySelector('button');
const isLink = () => /^https?:\/\/\S+$/i.test(sourceField.value.trim());
const sourceStatus = document.querySelector('#source-status');
let timer;
let pendingSource;
let evaluating = false;
let revision = 0;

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
  result.hidden = true;
  status.textContent = '';
});
form.addEventListener('submit', event => {
  event.preventDefault();
  evaluateForm();
});
async function evaluateForm() {
  if (evaluating || isLink()) return;
  const submitted = revision;
  const fields = new FormData(form);
  evaluating = true;
  updateButton();
  result.hidden = true;
  status.textContent = '판정 중…';
  try {
    const data = await requestEvaluation(fields.get('source'), fields.get('script'));
    if (submitted !== revision) return;
    const evaluated = data.checks.filter(row => row.status);
    if (!evaluated.length) {
      // 명료성은 대본만 있어도 평가할 수 있으므로 전체 실패 사유를 알려 준다.
      const clarity = data.checks.find(row => row.criterion === '대본의 명료성');
      status.textContent = '판정을 실행하지 못했어요. ' + (clarity?.reason || '서버 연결을 확인해 주세요.');
      return;
    }
    const list = result.querySelector('dl');
    list.replaceChildren();
    for (const row of data.checks) {
      const group = document.createElement('div');
      const title = document.createElement('dt');
      const reason = document.createElement('dd');
      title.textContent = row.criterion;
      if (row.status) {
        const badge = document.createElement('span');
        badge.textContent = row.status;
        badge.className = row.status === '충족' ? 'pass' : 'fail';
        title.append(badge);
      }
      reason.textContent = row.reason;
      group.append(title, reason);
      if (row.suggestion) {
        const suggestion = document.createElement('dd');
        suggestion.className = 'suggestion';
        suggestion.tabIndex = 0;
        const tooltip = document.createElement('span');
        tooltip.className = 'suggestion-tip';
        tooltip.id = 'clarity-suggestion-tip';
        tooltip.setAttribute('role', 'tooltip');
        tooltip.textContent = row.suggestion.why;
        suggestion.setAttribute('aria-describedby', tooltip.id);
        suggestion.addEventListener('keydown', event => {
          if (event.key === 'Escape') suggestion.classList.add('dismissed');
        });
        for (const type of ['mouseenter', 'focus']) {
          suggestion.addEventListener(type, () => suggestion.classList.remove('dismissed'));
        }
        const label = document.createElement('strong');
        label.textContent = '표현 제안';
        suggestion.append(label, '　‘' + row.suggestion.before + '’ → ‘' + row.suggestion.after + '’', tooltip);
        group.append(suggestion);
      }
      list.append(group);
    }
    result.hidden = false;
    status.textContent = evaluated.length + '개 항목을 평가했어요.';
  } catch (error) {
    if (submitted === revision) status.textContent = error.message || '판정 요청에 실패했어요.';
  } finally {
    evaluating = false;
    updateButton();
  }
}

async function requestEvaluation(source, script, signal) {
  const response = await fetch('/evaluate', {
    signal, method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({source, script}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
