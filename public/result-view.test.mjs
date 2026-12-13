// tests/web.test.mjs의 API·핵심 전달 화면 검사에 결과 목록의 표시 규칙을 추가한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const script = await readFile(new URL('app.js', import.meta.url), 'utf8');
class Element {
  children = [];
  constructor(tag) { this.tag = tag; }
  append(...children) { this.children.push(...children); }
  get childElementCount() { return this.children.length; }
}

const view = runInNewContext(
  script.slice(script.indexOf('function element('), script.indexOf('function renderResults('))
  + '\n({renderCheck, shortWarning})',
  {
    document: {createElement: tag => new Element(tag)},
    criterionId: name => name,
    coverageDetails: () => null,
  }
);

test('항목 상태가 첫 화면 펼침을 결정하고 긴 근거는 한 번만 담는다', () => {
  for (const [status, open] of [['충족', false], ['반복 없음', false], ['미충족', true], [null, true], ['검토 필요', true]]) {
    const reason = '첫 문장이에요. 두 번째 문장이에요.';
    const row = view.renderCheck({criterion: '핵심 전달', status, reason});
    assert.equal(row.tag, 'details');
    assert.equal(row.open, open);
    const [heading, lead, more] = row.children;
    assert.equal(heading.tag, 'summary');
    assert.equal(heading.children[1].textContent, status ?? '판정 불가');
    if (open) {
      assert.equal(lead.textContent.trim(), '첫 문장이에요.');
      assert.equal(more.tag, 'details');
      assert.ok(!more.open);
      assert.equal(lead.textContent + more.children[1].textContent, reason);
    } else {
      assert.equal(lead.textContent, reason);
      assert.equal(more, undefined);
    }
  }
});

test('분량 경고 문구가 시간 차이를 보존한다', () => {
  assert.equal(view.shortWarning('분량 7.6초 짧음'), '분량이 목표보다 7.6초 짧아요.');
  assert.equal(view.shortWarning('분량 1초 김'), '분량이 목표보다 1초 길어요.');
});
