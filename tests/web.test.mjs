import {extractArticleText} from '../article.mjs';
import {calculateVerdict} from '../verdict.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';

const source = '도서관은 이번 주부터 운영 시간을 늘립니다.';
const script = '이번 주부터 도서관 운영을 연장합니다.';
const comparedCheck = {
  status: '충족',
  reason: '원문의 {{source}}와 대본의 {{script}}가 같은 공지를 전달합니다.',
  evidence: {source: '운영 시간을 늘립니다', script: '도서관 운영을 연장합니다'},
};
const clarityCheck = {
  status: '충족',
  reason: '대본의 {{script}}에서 주체를 확인할 수 있습니다.',
  evidence: {script: '도서관 운영을 연장합니다'},
  suggestion: {before: '도서관 운영', after: '도서관 운영 시간', why: '연장하는 대상이 시간임을 알 수 있어요.'},
};
const generatedItem = {
  text: '도서관 운영 시간 연장',
  sourceQuote: '운영 시간을 늘립니다',
  rationale: '공지의 요점인 운영 변경을 알려야 합니다.',
};

function comparisonItem({id, text, sourceQuote}) {
  return {id, text, sourceQuote};
}

function matchedItem(id) {
  return {id, status: '있음', scriptQuote: '도서관 운영을 연장합니다', reason: '대본의 {{script}}에서 도서관 운영 연장을 전달합니다.'};
}

function answeredSlot(id, sourceQuote, text = sourceQuote) {
  return {id, state: '답 있음', answers: [{text, sourceQuote, rationale: '원문의 이 항목에 해당하는 내용입니다.'}]};
}

function unansweredSlot(id, state, reason) {
  return {id, state, reason, answers: []};
}

function comparedSlot(id, status, scriptQuote) {
  const reasons = {'있음': '{{script}}에서 이 정보를 확인할 수 있습니다.', '없음': '이 정보가 빠졌습니다.', '의미 바뀜': '{{script}}에서 이 정보의 의미가 바뀌었습니다.'};
  return {id, status, scriptQuote, reason: reasons[status]};
}

function defaultModelResponse(material, coverageVersion = '7') {
  if (coverageVersion === '7') {
    if (material.items) return {
      items: material.items.map(({id}) => id === 'condition-1'
        ? comparedSlot(id, '있음', '이번 주부터')
        : matchedItem(id)),
      unsupportedClaims: [],
    };
    if (material.source && !material.script) return {
      genre: 'notice',
      genreReason: '도서관 운영 시간 변경을 알리는 글입니다.',
      core: [generatedItem],
      conditions: [
        {text: '이번 주부터', sourceQuote: '이번 주부터', rationale: '변경 적용 시점을 알려줍니다.'},
      ],
      optional: [],
    };
  }
  if (coverageVersion === '6') {
    if (material.items) return {
      items: material.items.map(({id, slotId}) => slotId === 'terms'
        ? {id, status: '있음', scriptQuote: '이번 주부터', reason: '{{script}}라는 말로 변경 시점을 전합니다.'}
        : matchedItem(id)),
      unsupportedClaims: [],
    };
    if (material.source && !material.script) return {
      genre: 'notice',
      genreReason: '도서관 이용자에게 운영 시간 변경을 알리는 글입니다.',
      slots: [
        {id: 'change', state: '답 있음', answers: [generatedItem]},
        {id: 'audience', state: '해당 없음', reason: '특정 이용자 집단에만 적용하는 안내가 없습니다.', answers: []},
        {id: 'terms', state: '답 있음', answers: [
          {text: '이번 주부터', sourceQuote: '이번 주부터', rationale: '변경된 운영의 시작 시점을 알려야 합니다.'},
        ]},
        {id: 'unchanged', state: '해당 없음', reason: '정상 운영을 따로 유지하는 범위가 언급되지 않았습니다.', answers: []},
      ],
    };
  }
  if (material.items) return {items: material.items.map(({id}) => matchedItem(id)), unsupportedClaims: []};
  if (material.source && !material.script) return {items: [generatedItem]};
  return material.source ? {fidelity: comparedCheck} : {clarity: clarityCheck};
}

const legacyServer = `
import http from 'node:http';
import {evaluate} from './evaluate.mjs';
const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const input = JSON.parse(Buffer.concat(chunks));
  const data = await evaluate(input, {
    url: process.env.LLM_CHAT_URL, model: process.env.LLM_MODEL, coverageVersion: process.env.TEST_COVERAGE_VERSION,
  });
  res.end(JSON.stringify(data));
});
server.listen(0, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port));
`;

async function startJudge(t, mockResponse, coverageVersion = '8') {
  const checklistDir = await mkdtemp(join(tmpdir(), 'shortus-checklists-test-'));
  const mock = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const [instructions, input] = JSON.parse(raw).messages;
    const material = JSON.parse(input.content);
    const fixture = mockResponse(material, instructions.content);
    if (!fixture) {
      res.statusCode = 503;
      return res.end();
    }
    res.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(fixture)}}]}));
  });
  mock.listen(0, '127.0.0.1');
  await once(mock, 'listening');
  t.after(() => mock.close());
  const args = coverageVersion === '8' ? ['server.mjs'] : ['--input-type=module', '--eval', legacyServer];
  const server = spawn(process.execPath, args, {env:{
    ...process.env, PORT:'0', LLM_CLI:'', LLM_MODEL:'test', LLM_API_KEY:'',
    LLM_CHAT_URL:'http://127.0.0.1:' + mock.address().port,
    CHECKLIST_DIR: checklistDir, TEST_COVERAGE_VERSION: coverageVersion,
  }});
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      const closed = once(server, 'exit');
      server.kill();
      await closed;
    }
    await rm(checklistDir, {recursive: true, force: true});
  });
  const [output] = await once(server.stdout,'data');
  const base = output.toString().trim();
  const post = value => fetch(base + '/evaluate', {method:'POST',body:JSON.stringify(value)});
  return {base, post, checklistDir};
}

test('유튜브 원문 링크는 기사 추출 대신 클립형 범위 안내를 반환한다', async t => {
  const {post} = await startJudge(t, () => assert.fail('모델 호출'));
  for (const link of ['https://www.youtube.com/watch?v=example', 'https://youtu.be/example', 'youtube.com/shorts/example']) {
    const response = await post({source: link, script});
    assert.equal(response.status, 422);
    assert.deepEqual(await response.json(), {error: '유튜브 링크는 가져오지 않아요. 이 판정기는 글을 원문으로 새로 만든 대본을 검사해요. 유튜브 입력은 원본 영상의 구간을 잘라 쓰는 방식이라 판정 기준이 달라요.'});
  }
});

test('직접 입력한 글을 HTTP로 평가하고 명료성에는 대본만 전달한다', async t => {
  const requests = [];
  const {base, post} = await startJudge(t, material => {
    requests.push(material);
    return defaultModelResponse(material);
  });
  const page = await fetch(base);
  assert.match(await page.text(), /쇼츠 대본 품질 판정기/);
  for (const asset of ['/style.css','/app.js']) assert.equal((await fetch(base + asset)).status, 200);
  let data = await (await post({script,source,seconds:21.1})).json();
  assert.deepEqual(data.checks.map(row => row.status), ['충족','충족','충족']);
  assert.equal(data.verdict.result, '통과');
  assert.equal(data.checks[0].reason, '원문의 ‘운영 시간을 늘립니다’와 대본의 ‘도서관 운영을 연장합니다’가 같은 공지를 전달합니다.');
  assert.equal(data.checks[2].reason, '대본의 ‘도서관 운영을 연장합니다’에서 주체를 확인할 수 있습니다.');
  assert.equal(data.checks[2].suggestion.why, '연장하는 대상이 시간임을 알 수 있어요.');
  assert.deepEqual(Object.keys(data).sort(), ['checks', 'hook', 'length', 'repetition', 'verdict']);
  assert.equal(data.hook.status, null);
  assert.equal(data.repetition.status, null);
  assert.deepEqual(requests.find(x => x.script && !x.source && !x.items), {script});
  assert.deepEqual(requests.find(x => x.source && x.script), {source,script});
  requests.length = 0;
  data = await (await post({script})).json();
  assert.deepEqual(data.checks.map(row => row.status), [null,null,'충족']);
  assert.equal(data.verdict.result, '불통과');
  assert.deepEqual(data.verdict.blockedBy, ['원문 충실도', '핵심 전달']);
  assert.match(data.checks[0].reason, /원문을 입력/);
  assert.equal(data.hook.status, null);
  assert.deepEqual(requests,[{script}]);
  assert.equal((await post({script:' '})).status,400);
});

test('장면 시간은 웹 요청에서 별도로 집계하고 모델에는 대사만 전달한다', async t => {
  const first = '이번 주부터';
  const second = '도서관 운영을 연장합니다.';
  const plain = first + '\n\n' + second;
  const requests = [];
  const {post} = await startJudge(t, material => {
    requests.push(material);
    if (material.rest) {
      return {
        hook: {status: '충족', reason: '첫 장면의 {{script}}가 변경 시점을 제시합니다.', evidence: {script: first}},
        repetition: {suggestions: []},
      };
    }
    return defaultModelResponse(material);
  });
  const evaluate = async input => {
    const response = await post(input);
    assert.equal(response.status, 200);
    return response.json();
  };
  const expectedMeasured = {mode: '측정', seconds: 9.5, relation: '짧음', differenceSeconds: 20.5, timingAvailability: 'all', nearBoundary: false};
  const measured = await evaluate({source, script: '[4.4초] ' + first + '\n\n[5.1초]\n' + second});
  assert.deepEqual(measured.length, expectedMeasured);
  assert.deepEqual(measured.checks.map(row => row.status), ['충족','충족','충족']);
  assert.deepEqual(requests.find(x => x.source && !x.script), {source});
  assert.deepEqual(requests.find(x => x.source && x.script), {source, script: plain});
  const stageTwo = requests.find(x => x.items);
  assert.equal(stageTwo.script, plain);
  assert.deepEqual(stageTwo.items.map(({id, text, sourceQuote}) => [id, text, sourceQuote]), [
    ['core-1', generatedItem.text, generatedItem.sourceQuote],
    ['condition-1', '이번 주부터', '이번 주부터'],
  ]);
  assert.deepEqual(stageTwo.missingSlots, []);
  assert.deepEqual(requests.find(x => x.script && !x.source && !x.items && !x.rest), {script: plain});

  const cardScenes = ['[4.4초]\n' + first, '[5.1초] ' + second];
  requests.length = 0;
  const cards = await evaluate({source, script: plain, scenes: cardScenes});
  assert.deepEqual(cards.length, expectedMeasured);
  assert.equal(cards.hook.status, '충족');
  assert.equal(cards.repetition.status, '반복 없음');
  assert.deepEqual(requests.find(x => x.rest), {script: first, rest: [second]});
  const roundTrip = await evaluate({source, script: cardScenes.join('\n\n'), scenes: cardScenes});
  assert.deepEqual(roundTrip.length, expectedMeasured);

  // 대사 16음절을 기준 대본의 110음절 / 21.1초 속도로 읽으면 약 3.1초다.
  const partial = await evaluate({source, script: '[4.4초] ' + first + '\n\n' + second});
  assert.deepEqual(partial.length, {mode: '추정', seconds: 3.1, relation: '짧음', differenceSeconds: 26.9, timingAvailability: 'partial', nearBoundary: false});
  const unmeasured = await evaluate({source, script: plain});
  assert.deepEqual(unmeasured.length, {...partial.length, timingAvailability: 'none'});
  assert.equal(unmeasured.hook.status, null);
  assert.equal(unmeasured.repetition.status, null);
});

test('재생시간 30초와 45초를 범위에 포함하고 경계 밖 차이를 표시한다', async t => {
  const {post} = await startJudge(t, defaultModelResponse);
  for (const [seconds, relation, differenceSeconds] of [
    [29.9, '짧음', 0.1],
    [30, '범위 안', 0],
    [45, '범위 안', 0],
    [45.1, '김', 0.1],
  ]) {
    const response = await post({script: '[' + seconds + '초] ' + script});
    assert.equal(response.status, 200);
    const {length} = await response.json();
    assert.deepEqual(length, {mode: '측정', seconds, relation, differenceSeconds, timingAvailability: 'all', nearBoundary: false});
  }
});

test('추정 길이의 경계 안내는 표시 전에 반올림하지 않은 값으로 판정한다', async t => {
  const {post} = await startJudge(t, defaultModelResponse);
  // 110음절 / 21.1초를 사용하면 150음절은 28.77초, 225음절은 43.16초다.
  for (const [syllables, seconds, nearBoundary] of [
    [150, 28.8, false], [151, 29, true],
    [159, 30.5, true], [160, 30.7, false],
    [225, 43.2, false], [226, 43.4, true],
    [238, 45.7, true], [239, 45.8, false],
  ]) {
    const response = await post({script: '가'.repeat(syllables)});
    assert.equal(response.status, 200);
    const {length} = await response.json();
    assert.deepEqual({seconds: length.seconds, nearBoundary: length.nearBoundary}, {seconds, nearBoundary}, syllables + '음절');
  }
});

test('숫자를 한국어 발음 음절로 세고 공백과 문장부호를 제외한다', async t => {
  const {post} = await startJudge(t, defaultModelResponse);
  for (const [narration, syllables, seconds] of [
    ['50명', 3, 0.6],                        // 오십명
    ['1천100만 원', 4, 0.8],                  // 천백만원
    ['50명이 1천100만 원을 받았어요!', 13, 2.5], // 오십명이천백만원을받았어요
  ]) {
    const response = await post({script: narration});
    assert.equal(response.status, 200);
    const {length} = await response.json();
    assert.equal(length.seconds, seconds, narration + ' · ' + syllables + '음절');
    assert.equal(length.mode, '추정');
    assert.equal(length.timingAvailability, 'none');
  }
});

test('잘못된 시간 표기와 장면 간 시간 불일치는 요청 단계에서 거절한다', async t => {
  const requests = [];
  const {post} = await startJudge(t, material => {
    requests.push(material);
    return defaultModelResponse(material);
  });
  for (const prefix of ['[0초]', '[-4.4초]', '[4.4초', '[4.4 s]']) {
    const response = await post({script: prefix + ' ' + script});
    assert.equal(response.status, 400, prefix);
  }
  const response = await post({script: '[4.4초] ' + script, scenes: ['[5.1초] ' + script]});
  assert.equal(response.status, 400);
  assert.equal(requests.length, 0);

  const labeledScript = '[시청자] ' + script;
  const labeled = await post({script: labeledScript});
  assert.equal(labeled.status, 200);
  assert.equal((await labeled.json()).length.timingAvailability, 'none');
  assert.deepEqual(requests, [{script: labeledScript}]);
});

test('v4 원문 체크리스트를 한 번 생성하고 수동 수정본을 재사용한다', async t => {
  const requests = [];
  const {post, checklistDir} = await startJudge(t, material => {
    requests.push(material);
    return defaultModelResponse(material, '4');
  }, '4');
  const input = {source, script};
  const sourceSha256 = createHash('sha256').update(source).digest('hex');
  const cacheFile = join(checklistDir, sourceSha256 + '.json');
  const generated = (await (await post(input)).json()).checks[1];
  assert.equal(generated.status, '충족');
  const firstItem = {id: '1', ...generatedItem, grade: '필수'};
  assert.deepEqual(generated.items, [{
    ...firstItem, status: '있음', scriptQuote: '도서관 운영을 연장합니다',
    reason: '대본의 ‘도서관 운영을 연장합니다’에서 도서관 운영 연장을 전달합니다.',
  }]);
  const initial = JSON.parse(await readFile(cacheFile, 'utf8'));
  assert.deepEqual(initial.generatedItems, [firstItem]);
  assert.deepEqual(initial.items, [firstItem]);
  assert.equal(initial.sourceSha256, sourceSha256);
  assert.equal(initial.promptVersion, '4');
  assert.ok(Number.isFinite(Date.parse(initial.generatedAt)));
  assert.deepEqual(requests.find(material => material.source && !material.script), {source});
  assert.deepEqual(requests.find(material => material.items), {sourceText: source, script, items: [comparisonItem(firstItem)]});

  const manual = {
    ...generatedItem,
    id: 'manual-1',
    text: '운영 연장 공지 전달',
    grade: '필수',
    rationale: '편집자가 운영 연장 안내의 추가 검토를 요청했습니다.',
  };
  const edited = JSON.stringify({...initial, items: [manual]});
  await writeFile(cacheFile, edited);
  requests.length = 0;
  const newScript = '도서관 안내입니다. ' + script;
  const reused = (await (await post({source, script: newScript})).json()).checks[1];
  assert.equal(reused.status, '충족');
  assert.equal(reused.items[0].id, manual.id);
  assert.equal(reused.items[0].text, manual.text);
  assert.equal(reused.items[0].grade, manual.grade);
  assert.equal(reused.items[0].rationale, manual.rationale);
  assert.equal(requests.some(material => material.source && !material.script), false);
  assert.deepEqual(requests.find(material => material.items), {sourceText: source, script: newScript, items: [comparisonItem(manual)]});
  assert.equal(await readFile(cacheFile, 'utf8'), edited);

  const stale = JSON.stringify({...initial, promptVersion: '3', generatedItems: [firstItem], items: [{...manual, grade: '경계'}]});
  await writeFile(cacheFile, stale);
  requests.length = 0;
  const regenerated = (await (await post(input)).json()).checks[1];
  assert.equal(regenerated.status, '충족');
  assert.deepEqual(regenerated.items, generated.items);
  assert.equal(requests.filter(material => material.source && !material.script).length, 1);
  assert.equal(await readFile(cacheFile, 'utf8'), stale);
  const versionedCache = join(checklistDir, 'versions', initial.promptVersion, initial.sourceSha256 + '.json');
  assert.deepEqual(JSON.parse(await readFile(versionedCache, 'utf8')).items, [firstItem]);

  requests.length = 0;
  const current = (await (await post(input)).json()).checks[1];
  assert.deepEqual(current.items, generated.items);
  assert.equal(requests.some(material => material.source && !material.script), false);

  const broken = JSON.stringify({...initial, items: [{...manual, sourceQuote: '원문에 없는 인용'}]});
  await writeFile(versionedCache, broken);
  requests.length = 0;
  const invalid = (await (await post(input)).json()).checks;
  assert.deepEqual(invalid.map(row => row.status), ['충족', null, '충족']);
  assert.match(invalid[1].reason, /저장된 핵심 체크리스트/);
  assert.equal(requests.some(material => material.items || (material.source && !material.script)), false);
  assert.equal(await readFile(versionedCache, 'utf8'), broken);
});

test('v4 공통 기준은 혼합 원문의 선택 세부 사항과 핵심 범위를 구분한다', async t => {
  const mixedSource = source + ' 이번 달 모든 토요일에는 저녁 8시까지 운영합니다. 1층 안내판은 새로 붙였습니다. 주민 박 씨는 편리해졌다고 말했습니다.';
  const scope = {
    text: '이번 달 모든 토요일 저녁 8시까지 운영',
    sourceQuote: '이번 달 모든 토요일에는 저녁 8시까지 운영합니다.',
    rationale: '기간과 적용 범위를 알아야 어느 토요일에 방문할지 판단할 수 있습니다.',
  };
  const scenarios = [
    {
      script: '이번 주부터 도서관 운영을 연장합니다. 이번 달 모든 토요일엔 저녁 8시까지 문을 열어요.',
      scopeMatch: {id: '2', status: '있음', scriptQuote: '이번 달 모든 토요일엔 저녁 8시까지 문을 열어요.', reason: '대본의 {{script}}가 운영 범위를 보존합니다.'},
      status: '충족',
    },
    {
      script: '이번 주부터 도서관 운영을 연장합니다. 이번 달 일부 토요일에는 저녁 8시까지 문을 열어요.',
      scopeMatch: {id: '2', status: '없음', scriptQuote: null, reason: '토요일 일부라는 표현은 모든 토요일에 적용된다는 공지의 범위를 줄입니다.'},
      status: '미충족',
    },
  ];
  const requests = [];
  const {post} = await startJudge(t, material => {
    requests.push(material);
    if (material.items) {
      const {scopeMatch} = scenarios.find(item => material.script === item.script);
      return {items: [scopeMatch, matchedItem('1')], unsupportedClaims: []};
    }
    if (material.source && !material.script) return {items: [generatedItem, scope]};
    return defaultModelResponse(material);
  }, '4');
  for (const scenario of scenarios) {
    const response = await post({source: mixedSource, script: scenario.script});
    assert.equal(response.status, 200);
    const {checks} = await response.json();
    assert.deepEqual(checks.map(row => row.status), ['충족', scenario.status, '충족']);
    assert.deepEqual(checks[1].items.map(({id, grade, status}) => [id, grade, status]), [
      ['1', '필수', '있음'], ['2', '필수', scenario.scopeMatch.status],
    ]);
    assert.deepEqual(checks[1].unsupportedClaims, []);
  }
  assert.deepEqual(requests.filter(material => material.source && !material.script), [{source: mixedSource}]);
  assert.deepEqual(requests.filter(material => material.items), scenarios.map(scenario => ({
    sourceText: mixedSource, script: scenario.script,
    items: [{id: '1', ...generatedItem}, {id: '2', ...scope}].map(comparisonItem),
  })));
});

test('v4 원문이 뒷받침하지 않는 중심 주장과 기술 실패를 구분한다', async t => {
  const unsupported = '평일에도 자정까지 문을 엽니다.';
  const extended = script + ' ' + unsupported;
  let comparison = {
    items: [matchedItem('1')],
    unsupportedClaims: [{scriptQuote: unsupported, reason: '대본은 {{script}}라고 하지만 원문에서 평일 운영 시간을 뒷받침하는 내용은 확인되지 않습니다.'}],
  };
  const {post} = await startJudge(t, material => material.items ? comparison : defaultModelResponse(material, '4'), '4');
  const result = async () => {
    const response = await post({source, script: extended});
    assert.equal(response.status, 200);
    return (await response.json()).checks;
  };

  const checks = await result();
  assert.deepEqual(checks.map(row => row.status), ['충족', '미충족', '충족']);
  assert.equal(checks[1].items[0].status, '있음');
  assert.deepEqual(checks[1].unsupportedClaims, [{
    scriptQuote: unsupported,
    reason: '대본은 ‘평일에도 자정까지 문을 엽니다.’라고 하지만 원문에서 평일 운영 시간을 뒷받침하는 내용은 확인되지 않습니다.',
  }]);

  comparison = null;
  const technicalFailure = await result();
  assert.deepEqual(technicalFailure.map(row => row.status), ['충족', null, '충족']);
  assert.match(technicalFailure[1].reason, /모델|응답/);
});

test('v4 제공된 원문에 핵심 근거가 없으면 미충족으로 표시한다', async t => {
  const sourceText = '변경된 운영 시간은 첨부 표를 확인하세요.';
  let generation = {items: [], emptyReason: '{{source}}로 표시된 자료가 없습니다.'};
  let comparisonCalls = 0;
  const {post} = await startJudge(t, material => {
    if (material.items) comparisonCalls++;
    if (material.source && !material.script) return generation;
    if (material.source) return {fidelity: {
      ...comparedCheck,
      evidence: {...comparedCheck.evidence, source: '변경된 운영 시간'},
    }};
    return defaultModelResponse(material);
  }, '4');
  const invalid = await (await post({source: sourceText, script})).json();
  assert.equal(invalid.checks[1].status, null);

  generation = {items: [], emptyReason: '운영 시간이 담긴 표가 입력 원문에 없습니다.'};
  const missingEvidence = await (await post({source: sourceText, script})).json();
  assert.deepEqual(missingEvidence.checks.map(row => row.status), ['충족', '미충족', '충족']);
  assert.deepEqual(missingEvidence.checks[1].items, []);
  assert.deepEqual(missingEvidence.checks[1].unsupportedClaims, []);
  assert.match(missingEvidence.checks[1].reason, /입력 원문에서 핵심 정보의 근거/);
  assert.equal(comparisonCalls, 0);

  const noSource = await (await post({script})).json();
  assert.equal(noSource.checks[1].status, null);
  assert.match(noSource.checks[1].reason, /원문을 입력/);
});

test('v4 형식이 잘못되거나 인용을 확인할 수 없으면 핵심 전달만 미평가한다', async t => {
  const nextItem = {
    text: '이번 주부터 시행',
    sourceQuote: '이번 주부터',
    rationale: '시행 시점은 방문 계획에 필요한 정보입니다.',
  };
  const present = matchedItem('1');
  const absent = {id: '2', status: '없음', scriptQuote: null, reason: '시행 시점을 전달하지 않습니다.'};
  let generation;
  let comparison = {items: [absent, present], unsupportedClaims: []};
  let comparisonCalls = 0;
  const {post} = await startJudge(t, material => {
    if (material.items) {
      comparisonCalls++;
      return comparison;
    }
    if (material.source && !material.script) return {items: generation};
    return defaultModelResponse(material);
  }, '4');
  const result = async () => {
    const response = await post({source, script: '도서관 운영을 연장합니다.'});
    assert.equal(response.status, 200);
    return (await response.json()).checks;
  };

  const invalidGeneration = [
    ['빈 핵심 목록', []],
    ['원문에 없는 인용', [{...generatedItem, sourceQuote: '오후 11시까지'}]],
    ['분류 근거 누락', [{...generatedItem, rationale: undefined}]],
    ['분류 근거 공백', [{...generatedItem, rationale: ' '}]],
    ['분류 근거에 직접 인용', [{...generatedItem, rationale: '“오후 11시까지”가 핵심입니다.'}]],
  ];
  for (const [label, items] of invalidGeneration) {
    await t.test(label, async () => {
      generation = items;
      const checks = await result();
      assert.deepEqual(checks.map(row => row.status), ['충족', null, '충족']);
      assert.equal(comparisonCalls, 0);
    });
  }
  generation = [generatedItem, nextItem];
  assert.deepEqual((await result()).map(row => row.status), ['충족', '미충족', '충족']);

  const invalidItems = [
    ['기대 ID 누락', [present]],
    ['ID 중복', [present, present]],
    ['알 수 없는 ID', [present, {...absent, id: '3'}]],
    ['대본에 없는 인용', [{...present, scriptQuote: '오후 11시까지'}, absent]],
    ['없음 항목에 인용 추가', [present, {...absent, scriptQuote: present.scriptQuote}]],
    ['개별 항목 자유 텍스트에 인용 추가', [{...present, reason: '{{script}}와 “오후 11시까지”'}, absent]],
  ].map(([label, items]) => [label, {items, unsupportedClaims: []}]);
  const invalidClaims = [
    ['중심 주장 검증 필드 누락', undefined],
    ['중심 주장 검증 형식 오류', {}],
    ['중심 주장에 대본에 없는 인용', [{scriptQuote: '오후 11시까지', reason: '{{script}}가 확인되지 않습니다.'}]],
    ['중심 주장 검증에 인용 슬롯 누락', [{scriptQuote: present.scriptQuote, reason: '확인되지 않습니다.'}]],
  ].map(([label, unsupportedClaims]) => [label, {items: [present, absent], unsupportedClaims}]);
  for (const [label, modelResponse] of [...invalidItems, ...invalidClaims]) {
    await t.test(label, async () => {
      comparison = modelResponse;
      const checks = await result();
      assert.deepEqual(checks.map(row => row.status), ['충족', null, '충족']);
      assert.doesNotMatch(checks[1].reason, /오후 11시|\{\{/);
    });
  }
});

const templateSlots = {
  incident: {event: true, authority: true, action: true, certainty: false},
  notice: {change: true, audience: false, terms: false, unchanged: false},
  tip: {method: true, context: false, effect: true},
  product: {identity: true, feature: true, audience: false},
  opinion: {claim: true, basis: true, attribution: true},
  result: {outcome: true, scope: false, attribution: false},
};

test('v6 설정에는 승인된 여섯 유형과 각 질문의 생략 예가 있다', async () => {
  const {validateTemplates} = await import('../coverage-slots.mjs');
  const config = JSON.parse(await readFile(new URL('../config/coverage-templates.json', import.meta.url), 'utf8'));
  assert.equal(config.version, '6');
  assert.deepEqual(Object.fromEntries(config.genres.map(({id, slots}) => [
    id, Object.fromEntries(slots.map(slot => [slot.id, slot.required])),
  ])), templateSlots);
  for (const {slots} of config.genres) {
    for (const slot of slots) {
      assert.ok(slot.omitExamples.length > 0);
      assert.ok(slot.omitExamples.every(example => typeof example === 'string' && example.trim()));
    }
  }
  assert.doesNotThrow(() => validateTemplates(config));
  const invalidConfigs = [
    {...config, genres: config.genres.slice(1)},
    {...config, genres: [...config.genres.slice(0, -1), config.genres[0]]},
  ];
  for (const field of [{question: ''}, {condition: '필수 슬롯에 조건 추가'}, {includeExample: ''}, {omitExamples: []}, {omitExamples: [' ']}]) {
    const invalid = structuredClone(config);
    Object.assign(invalid.genres[0].slots[0], field);
    invalidConfigs.push(invalid);
  }
  for (const invalid of invalidConfigs) assert.throws(() => validateTemplates(invalid));
});

test('웹 판정은 여섯 템플릿의 유형과 슬롯별 인용을 돌려준다', async t => {
  const caseSlots = {
    incident: ['화물차 기사에게 폭행 혐의가 제기됐다.', '검찰이 밝혔다.', '사건을 기소했다.', '재판에서 혐의를 다툴 예정이다.'],
    notice: ['도서관은 운영 시간을 연장한다.', '토요일 방문자에게 적용된다.', '이번 주부터 저녁 8시에 닫는다.', '일요일 운영은 그대로다.'],
    tip: ['면과 소스를 따로 보관한다.', '차가운 면을 미리 준비할 때 쓴다.', '면이 덜 붇는다.'],
    product: ['바람길 접이식 우산이다.', '접으면 18cm다.', '작은 가방에 휴대하려는 사람이 쓰기 좋다.'],
    opinion: ['시장 이전에 반대한다.', '고령 주민의 교통 접근성이 낮아질 것이다.', '주민모임의 주장이다.'],
    result: ['한빛고가 결승에서 2대 1로 이겼다.', '상대는 누리고였다.', '대회 운영위가 발표했다.'],
  };
  const examples = Object.entries(caseSlots).map(([genre, statements]) => ({
    genre,
    source: statements.join(' '),
    slots: Object.keys(templateSlots[genre]).map((id, index) => answeredSlot(id, statements[index])),
  }));
  const {post} = await startJudge(t, material => {
    if (material.items) return {
      items: material.items.map(({id, sourceQuote}) => comparedSlot(id, '있음', sourceQuote)),
      unsupportedClaims: [],
    };
    if (material.source && !material.script) {
      const example = examples.find(value => value.source === material.source);
      return {genre: example.genre, genreReason: '원문이 주로 전달하는 내용을 반영했습니다.', slots: example.slots};
    }
    return defaultModelResponse(material, '6');
  }, '6');
  for (const {genre, source, slots} of examples) {
    await t.test(genre, async () => {
      const response = await post({source, script: source});
      assert.equal(response.status, 200);
      const {checks} = await response.json();
      const coverage = checks[1];
      assert.equal(coverage.status, '충족');
      assert.equal(coverage.genreId, genre);
      assert.ok(coverage.genre);
      assert.deepEqual(coverage.slots.map(({id, state}) => [id, state]), slots.map(({id, state}) => [id, state]));
      assert.deepEqual(coverage.items.map(({id, slotId, sourceQuote, scriptQuote}) => [id, slotId, sourceQuote, scriptQuote]),
        slots.map(({id, answers}) => [id + '-1', id, answers[0].sourceQuote, answers[0].sourceQuote]));
    });
  }
});

test('v6은 최소 답을 대조하고 v5 원문 캐시를 그대로 보존한다', async t => {
  const quote = '박서현 씨는 해울대에서 수학을 전공했고 8일 새봄연구소에 입사했다.';
  const original = '업계 관계자들에 따르면 ' + quote;
  const narration = '박서현 씨가 새봄연구소에 합류했습니다.';
  const outcome = '박서현 씨가 새봄연구소에 입사';
  const generated = {
    genre: 'result',
    genreReason: '특정 인물의 입사 결과를 전합니다.',
    slots: [
      answeredSlot('outcome', quote, outcome),
      unansweredSlot('scope', '해당 없음', '입사 결과를 해석하는 데 별도 조건이 필요하지 않습니다.'),
      unansweredSlot('attribution', '해당 없음', '막연한 관계자 발언을 빼도 입사 사실의 확실성이나 의미가 달라지지 않습니다.'),
    ],
  };
  const sourceCalls = [];
  const comparisonCalls = [];
  const {post, checklistDir} = await startJudge(t, (material, prompt) => {
    if (material.items) {
      comparisonCalls.push({material, prompt});
      return {items: [comparedSlot('outcome-1', '있음', narration)], unsupportedClaims: []};
    }
    if (material.source && !material.script) {
      sourceCalls.push({material, prompt});
      return generated;
    }
    return defaultModelResponse(material, '6');
  }, '6');
  const sourceSha256 = createHash('sha256').update(original).digest('hex');
  const legacyDir = join(checklistDir, 'versions', '5');
  const filename = sourceSha256 + '.json';
  const legacyRecord = {
    promptVersion: '5',
    sourceSha256,
    generatedAt: '2026-12-12T00:00:00.000Z',
    filled: {...generated, slots: [
      answeredSlot('outcome', quote),
      ...generated.slots.slice(1),
    ]},
  };
  const legacyText = JSON.stringify(legacyRecord);
  await mkdir(legacyDir, {recursive: true});
  await writeFile(join(legacyDir, filename), legacyText);

  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await post({source: original, script: narration});
    assert.equal(response.status, 200);
    const coverage = (await response.json()).checks[1];
    assert.equal(coverage.status, '충족');
    assert.deepEqual(coverage.items.map(({id, text, sourceQuote, scriptQuote}) => [id, text, sourceQuote, scriptQuote]),
      [['outcome-1', outcome, quote, narration]]);
    assert.equal(coverage.slots.find(({id}) => id === 'attribution').state, '해당 없음');
  }
  assert.equal(sourceCalls.length, 1);
  assert.deepEqual(sourceCalls[0].material, {source: original});
  assert.match(sourceCalls[0].prompt, /omitExamples/);
  assert.match(sourceCalls[0].prompt, /직접 답하는[^\n]*짧은 한 구절/);
  assert.match(sourceCalls[0].prompt, /조건부[^\n]*condition[^\n]*rationale[^\n]*sourceQuote[^\n]*reason/);
  assert.equal(comparisonCalls.length, 2);
  for (const {material, prompt} of comparisonCalls) {
    assert.equal(material.script, narration);
    assert.deepEqual(material.missingSlots, []);
    assert.deepEqual(material.items.map(({text, sourceQuote}) => [text, sourceQuote]), [[outcome, quote]]);
    assert.match(prompt, /고정 질문[^.\n]*같은 의미로 답/);
    assert.match(prompt, /sourceQuote[^.\n]*참고/);
    assert.match(prompt, /질문[^.\n]*세부[^.\n]*비교에서 제외/);
  }
  const active = JSON.parse(await readFile(join(checklistDir, 'versions', '6', filename), 'utf8'));
  assert.equal(active.promptVersion, '6');
  assert.equal(active.filled.slots[0].answers[0].text, outcome);
  assert.equal(await readFile(join(legacyDir, filename), 'utf8'), legacyText);
});

test('템플릿은 원문 근거 부족과 해당 없음, 문서 유형 모호성을 구분한다', async t => {
  const price = '이 우산은 접이식 우산입니다. 가격은 첨부 표에서 확인해 주세요.';
  const notClassified = '이 단편에는 구체적인 주제나 정보가 없습니다.';
  const conditional = '도서관 운영 시간을 조정합니다. 적용 조건은 첨부 표를 확인하세요.';
  const statedPrice = '가격은 2만원입니다.';
  const noPrice = '이 우산은 접이식입니다.';
  const comparisonRequests = [];
  const {post} = await startJudge(t, material => {
    if (material.items) {
      comparisonRequests.push(material);
      if (material.items[0].slotId === 'change') {
        return {items: [comparedSlot('change-1', '있음', material.script)], unsupportedClaims: []};
      }
      return {
        items: [comparedSlot('identity-1', '있음', noPrice)],
        unsupportedClaims: material.script.includes(statedPrice)
          ? [{slotId: 'feature', scriptQuote: statedPrice, reason: '{{script}}는 제공되지 않은 표의 내용을 단정합니다.'}]
          : [],
      };
    }
    if (material.source && !material.script) {
      if (material.source === notClassified) {
        return {genre: null, genreReason: '원문의 주된 목적을 판별하기 어렵습니다.', slots: []};
      }
      if (material.source === conditional) return {
        genre: 'notice', genreReason: '변경된 이용 방법을 알립니다.', slots: [
          answeredSlot('change', '도서관 운영 시간을 조정합니다.'),
          unansweredSlot('audience', '해당 없음', '별도로 적용되는 이용자 집단이 없습니다.'),
          unansweredSlot('terms', '원문 근거 부족', '운영 조건이 들어 있는 표가 입력되지 않았습니다.'),
          unansweredSlot('unchanged', '해당 없음', '유지되는 범위를 따로 언급하지 않았습니다.'),
        ],
      };
      return {genre: 'product', genreReason: '제품의 특징과 가격을 안내합니다.', slots: [
        answeredSlot('identity', '이 우산은 접이식 우산입니다.'),
        unansweredSlot('feature', '원문 근거 부족', '가격이 적힌 표가 입력되지 않았습니다.'),
        unansweredSlot('audience', '해당 없음', '특정 구매 대상이나 사용 조건이 언급되지 않았습니다.'),
      ]};
    }
    return defaultModelResponse(material, '6');
  }, '6');
  const coverageFor = async (source, script) => {
    const response = await post({source, script});
    assert.equal(response.status, 200);
    return (await response.json()).checks[1];
  };
  const unknown = await coverageFor(notClassified, noPrice);
  assert.equal(unknown.status, '검토 필요');
  assert.equal(comparisonRequests.length, 0);
  const missing = await coverageFor(price, noPrice);
  assert.equal(missing.status, '검토 필요');
  assert.deepEqual(missing.slots.map(({id, state}) => [id, state]), [
    ['identity', '답 있음'], ['feature', '원문 근거 부족'], ['audience', '해당 없음'],
  ]);
  assert.deepEqual(comparisonRequests[0].missingSlots.map(({id}) => id), ['feature']);
  assert.equal(comparisonRequests[0].sourceText, undefined);
  const fabricated = await coverageFor(price, noPrice + ' ' + statedPrice);
  assert.equal(fabricated.status, '미충족');
  assert.equal(fabricated.items[0].status, '있음');
  assert.equal(fabricated.unsupportedClaims[0].scriptQuote, statedPrice);
  assert.match(fabricated.unsupportedClaims[0].reason, /‘가격은 2만원입니다\.’/);

  const missingConditional = await coverageFor(conditional, '도서관 운영 시간을 조정합니다.');
  assert.equal(missingConditional.status, '충족');
  assert.equal(missingConditional.slots.find(({id}) => id === 'terms').state, '원문 근거 부족');
  assert.deepEqual(comparisonRequests.at(-1).missingSlots.map(({id}) => id), ['terms']);
});

test('사실·결과 템플릿은 부차적인 골 시각과 핵심 점수 변경을 다르게 집계한다', async t => {
  const outcome = '한빛고가 누리고를 2대 1로 이겼다.';
  const sportsSource = outcome + ' 선제골은 전반 12분에 나왔다.';
  const detail = outcome + ' 선제골은 전반 15분에 나왔어요.';
  const altered = '한빛고가 누리고를 3대 1로 이겼다.';
  const incomplete = '선제골이 전반에 나왔어요.';
  const {post} = await startJudge(t, material => {
    if (material.items) {
      const judgement = material.script === detail ? comparedSlot('outcome-1', '있음', outcome)
        : material.script === altered ? comparedSlot('outcome-1', '의미 바뀜', altered)
        : comparedSlot('outcome-1', '없음', null);
      return {items: [judgement], unsupportedClaims: []};
    }
    if (material.source && !material.script) return {
      genre: 'result',
      genreReason: '경기 승패와 점수를 보도합니다.',
      slots: [
        answeredSlot('outcome', outcome),
        unansweredSlot('scope', '해당 없음', '결과를 해석할 별도 기간이나 조건이 없습니다.'),
        unansweredSlot('attribution', '해당 없음', '별도의 발표 주체가 언급되지 않습니다.'),
      ],
    };
    return defaultModelResponse(material, '6');
  }, '6');
  for (const [script, aggregate, slotStatus] of [
    [detail, '충족', '있음'], [altered, '미충족', '의미 바뀜'], [incomplete, '미충족', '없음'],
  ]) {
    const response = await post({source: sportsSource, script});
    assert.equal(response.status, 200);
    const {checks} = await response.json();
    assert.equal(checks[1].status, aggregate);
    assert.equal(checks[1].items[0].status, slotStatus);
  }
});

test('템플릿 슬롯과 인용을 검증하고 잘못된 응답은 핵심 전달만 평가 불가로 둔다', async t => {
  const proper = defaultModelResponse({source}, '6');
  let generation = proper;
  const pass = {items: [matchedItem('change-1'), comparedSlot('terms-1', '있음', '이번 주부터')], unsupportedClaims: []};
  let comparison = pass;
  let comparisonCalls = 0;
  const {post} = await startJudge(t, material => {
    if (material.items) {
      comparisonCalls++;
      return comparison;
    }
    if (material.source && !material.script) return generation;
    return defaultModelResponse(material, '6');
  }, '6');
  const result = async () => {
    const response = await post({source, script});
    assert.equal(response.status, 200);
    return (await response.json()).checks.map(row => row.status);
  };
  const {slots} = proper;
  for (const malformed of [
    {...proper, genre: 'fiction'},
    {...proper, slots: slots.slice(1)},
    {...proper, slots: [slots[1], ...slots.slice(1)]},
    {...proper, slots: [{...slots[0], id: 'unknown'}, ...slots.slice(1)]},
    {...proper, slots: [unansweredSlot('change', '해당 없음', '적용할 수 없습니다.'), ...slots.slice(1)]},
    {...proper, slots: [answeredSlot('change', '원문에 없는 인용'), ...slots.slice(1)]},
  ]) {
    generation = malformed;
    assert.deepEqual(await result(), ['충족', null, '충족']);
    assert.equal(comparisonCalls, 0);
  }
  generation = proper;
  assert.deepEqual(await result(), ['충족', '충족', '충족']);
  const [change, terms] = pass.items;
  for (const malformed of [
    null,
    {...pass, items: [change]},
    {...pass, items: [change, change]},
    {...pass, items: [{...change, id: 'unknown-1'}, terms]},
    {...pass, items: [comparedSlot('change-1', '의미 바뀜', '대본에 없는 인용'), terms]},
    {...pass, unsupportedClaims: [{slotId: 'unknown', scriptQuote: script, reason: '{{script}}의 근거가 없습니다.'}]},
  ]) {
    comparison = malformed;
    assert.deepEqual(await result(), ['충족', null, '충족']);
  }
});

test('v7은 선택 내용 생략을 허용하고 중심 사실과 적용 조건의 누락을 막는다', async t => {
  const original = '앱에서 오프라인 편집을 지원한다. 월 요금은 다음 달부터 2만원이다. 앱 아이콘도 바뀐다.';
  const option = {text: '앱 아이콘 변경', sourceQuote: '앱 아이콘도 바뀐다', rationale: '기능과 요금을 이해하는 데 필요하지 않습니다.'};
  const timing = {text: '다음 달부터', sourceQuote: '다음 달부터', rationale: '새 요금을 적용하는 시점입니다.'};
  const feature = {text: '오프라인 편집 지원', sourceQuote: '오프라인 편집을 지원한다', rationale: '앱에서 새로 가능한 일입니다.'};
  const pricing = {text: '월 요금 2만원', sourceQuote: '월 요금은 다음 달부터 2만원이다', rationale: '기능 추가와 함께 고지하는 비용입니다.'};
  const requestLog = [];
  const {post, checklistDir} = await startJudge(t, material => {
    if (material.items) {
      requestLog.push(material);
      const quotes = {'core-1': '오프라인 편집', 'core-2': '2만원', 'condition-1': '다음 달부터'};
      const items = material.items.map(({id}) => {
        if (id === 'core-2' && material.script.includes('3만원')) return comparedSlot(id, '의미 바뀜', '3만원');
        return material.script.includes(quotes[id])
          ? comparedSlot(id, '있음', quotes[id])
          : comparedSlot(id, '없음', null);
      });
      return {items, unsupportedClaims: []};
    }
    if (material.source && !material.script) {
      requestLog.push(material);
      return {genre: 'notice', genreReason: '앱의 변경 사항을 안내합니다.', core: [feature, pricing], conditions: [timing], optional: [option]};
    }
    return material.source
      ? {fidelity: {...comparedCheck, evidence: {source: '오프라인 편집', script: '오프라인 편집'}}}
      : {clarity: {status: '충족', reason: '{{script}}가 변경점을 설명합니다.', evidence: {script: '오프라인 편집'}}};
  }, '7');
  const filename = createHash('sha256').update(original).digest('hex') + '.json';
  const legacyDir = join(checklistDir, 'versions', '6');
  await mkdir(legacyDir, {recursive: true});
  await writeFile(join(legacyDir, filename), 'reserved-v6-fixture');
  const evaluate = async narration => {
    const response = await post({source: original, script: narration});
    assert.equal(response.status, 200);
    return response.json();
  };

  const good = await evaluate('오프라인 편집이 가능하고 다음 달부터 월 요금은 2만원입니다.');
  assert.equal(good.verdict.result, '통과');
  assert.deepEqual(good.checks[1].items.map(item => [item.category, item.status]),
    [['핵심', '있음'], ['핵심', '있음'], ['조건', '있음'], ['선택', '없음']]);
  assert.equal((await evaluate('오프라인 편집이 가능해졌습니다.')).checks[1].status, '미충족');
  assert.equal((await evaluate('오프라인 편집이 가능하고 월 요금은 2만원입니다.')).checks[1].status, '미충족');
  const changed = (await evaluate('오프라인 편집이 가능하고 다음 달부터 월 요금은 3만원입니다.')).checks[1];
  assert.equal(changed.status, '미충족');
  assert.equal(changed.items.find(item => item.id === 'core-2').status, '의미 바뀜');
  assert.deepEqual(requestLog.filter(material => material.source), [{source: original}]);
  assert.deepEqual(Object.keys(requestLog.find(material => material.items)).sort(), ['items', 'missingSlots', 'script']);
  assert.equal(await readFile(join(legacyDir, filename), 'utf8'), 'reserved-v6-fixture');
  const cache = JSON.parse(await readFile(join(checklistDir, 'versions', '7', filename), 'utf8'));
  assert.equal(cache.promptVersion, '7');
  assert.deepEqual(cache.filled.core, [feature, pricing]);
});

test('v7은 원문의 핵심 근거 부족과 기술 오류를 구분한다', async t => {
  for (const mode of ['review', 'unsupported', 'unknown-genre', 'bad-source-quote', 'bad-script-quote', 'bad-slot-id']) {
    await t.test(mode, async t => {
      const normal = defaultModelResponse({source});
      let compared = false;
      const {post} = await startJudge(t, material => {
        if (material.items) {
          compared = true;
          if (mode === 'unsupported') return {items: [], unsupportedClaims: [
            {slotId: 'core', scriptQuote: '도서관 운영을 연장합니다', reason: '{{script}}에는 근거가 없습니다.'},
          ]};
          if (mode === 'review') {
            assert.equal(material.missingSlots[0].id, 'core');
            return {items: [], unsupportedClaims: []};
          }
          const fixture = defaultModelResponse(material);
          if (mode === 'bad-script-quote') fixture.items[0].scriptQuote = '대본의 등장하지 않는 대사';
          if (mode === 'bad-slot-id') fixture.items[0].id = 'core-2';
          return fixture;
        }
        if (material.source && !material.script) {
          if (['review', 'unsupported', 'unknown-genre'].includes(mode)) {
            return {...normal, genre: mode === 'unknown-genre' ? null : normal.genre, core: [], conditions: [],
              coreReason: '원문의 요지를 확인할 정보가 부족합니다.'};
          }
          if (mode === 'bad-source-quote') normal.core[0] = {...normal.core[0], sourceQuote: '원문의 등장하지 않는 대사'};
          return normal;
        }
        return defaultModelResponse(material);
      }, '7');
      const result = await (await post({source, script})).json();
      const expected = {review: '검토 필요', unsupported: '미충족', 'unknown-genre': '검토 필요'};
      assert.deepEqual(result.checks.map(row => row.status), ['충족', expected[mode] ?? null, '충족']);
      assert.equal(compared, !['unknown-genre', 'bad-source-quote'].includes(mode));
      if (mode === 'unsupported') assert.match(result.checks[1].unsupportedClaims[0].reason, /‘도서관 운영을 연장합니다’/);
    });
  }
});

test('v7은 핵심 주체가 모호해져 의미 바뀜으로 답한 항목을 미충족 처리한다', async t => {
  const original = '50대 남성이 흉기를 들었다. 60대 남성이 그를 제압했다.';
  const narration = '50대 남성과 60대 남성이 마주쳤다. 그가 상대를 제압했다.';
  const {post} = await startJudge(t, (material, prompt) => {
    if (material.items) {
      assert.match(prompt, /핵심 주체나 대상.*식별하기 모호해진 경우.*의미 바뀜/);
      assert.equal(material.items[0].text, '60대 남성이 50대 남성을 제압');
      return {items: [{id: 'core-1', status: '의미 바뀜', scriptQuote: '그가 상대를 제압했다',
        reason: '{{script}}에서는 두 남성 중 누가 제압했는지 가리키는 대상이 불명확합니다.'}], unsupportedClaims: []};
    }
    if (material.source && !material.script) return {
      genre: 'incident', genreReason: '두 사람이 연루된 사건을 전합니다.',
      core: [{text: '60대 남성이 50대 남성을 제압', sourceQuote: original, rationale: '사건의 주체와 결과를 보여 줍니다.'}],
      conditions: [], optional: [],
    };
    return defaultModelResponse(material);
  }, '7');
  const response = await post({source: original, script: narration});
  assert.equal(response.status, 200);
  const {checks} = await response.json();
  assert.equal(checks[1].status, '미충족');
  assert.equal(checks[1].items[0].status, '의미 바뀜');
  assert.match(checks[1].items[0].reason, /‘그가 상대를 제압했다’/);
});

test('v7은 한 항목에 배열이나 객체로 복수 답을 넣으면 대조 전에 거부한다', async t => {
  for (const text of [['운영 시간 연장', '이번 주부터'], {first: '운영 시간 연장', second: '이번 주부터'}]) {
    await t.test(Array.isArray(text) ? '배열' : '객체', async t => {
      const {post} = await startJudge(t, (material, prompt) => {
        if (material.items) assert.fail('형식이 잘못된 원문 구조의 대조를 호출했습니다.');
        if (material.source && !material.script) {
          assert.match(prompt, /답 하나는 원문으로 확인한 독립 사실 하나/);
          const fixture = defaultModelResponse(material);
          fixture.core[0] = {...fixture.core[0], text};
          return fixture;
        }
        return defaultModelResponse(material);
      }, '7');
      const response = await post({source, script});
      assert.equal(response.status, 200);
      const {checks} = await response.json();
      assert.deepEqual(checks.map(row => row.status), ['충족', null, '충족']);
    });
  }
});

test('v8 HTTP는 첫 핵심만 집계하고 나머지 원문 후보를 편집자 목록으로 제공한다', async t => {
  const original = '도서관은 이번 주부터 운영 시간을 늘립니다. 앱 등록 조건이 있습니다. 로고도 바뀝니다.';
  let comparison;
  const {post} = await startJudge(t, material => {
    if (material.items) {
      comparison = material;
      const quote = '도서관 운영을 연장합니다';
      const shorter = '도서관 운영을 단축합니다';
      const items = material.items.map(({id}) => {
        if (id === 'core-1' && material.script.includes(quote)) return comparedSlot(id, '있음', quote);
        if (id === 'core-1' && material.script.includes(shorter)) return comparedSlot(id, '의미 바뀜', shorter);
        return comparedSlot(id, '없음', null);
      });
      return {items, unsupportedClaims: []};
    }
    if (material.source && !material.script) {
      const [timing] = defaultModelResponse({source}).conditions;
      return {genre: 'notice', genreReason: '도서관 이용 안내입니다.', core: [generatedItem, timing],
        conditions: [{text: '앱 등록', sourceQuote: '앱 등록 조건이 있습니다', rationale: '변경 이용 조건입니다.'}],
        optional: [{text: '로고 변경', sourceQuote: '로고도 바뀝니다', rationale: '이용에는 영향이 없습니다.'}]};
    }
    const quote = material.script.replace(/\.$/, '');
    return material.source ? {
      fidelity: {...comparedCheck, evidence: {source: generatedItem.sourceQuote, script: quote}},
    } : {clarity: {...clarityCheck, suggestion: undefined, evidence: {script: quote}}};
  });

  for (const [narration, itemStatus, status, verdict] of [
    ['도서관 운영을 연장합니다.', '있음', '충족', '통과'],
    ['도서관 앱 등록이 시작됐습니다.', '없음', '미충족', '불통과'],
    ['도서관 운영을 단축합니다.', '의미 바뀜', '미충족', '불통과'],
  ]) {
    const response = await post({source: original, script: narration});
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.checks[1].status, status);
    assert.equal(data.verdict.result, verdict);
    if (status === '미충족') assert.deepEqual(data.verdict.blockedBy, ['핵심 전달']);
    const {primary, editorChecklist} = data.checks[1];
    assert.equal(primary.id, 'core-1');
    assert.equal(primary.status, itemStatus);
    assert.deepEqual(editorChecklist.map(({id}) => id), ['core-2', 'condition-1']);
    assert.ok(editorChecklist.every(item => typeof item.sourceQuote === 'string' && !('status' in item)));
    assert.deepEqual(comparison.items.map(({id}) => id), ['core-1', 'core-2', 'condition-1', 'optional-1']);

    if (status === '충족') {
      const js = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
      class Element {
        constructor(tag) { this.tag = tag; this.children = []; this.attributes = {}; }
        append(...nodes) { this.children.push(...nodes); }
        setAttribute(name, value) { this.attributes[name] = value; }
        get renderedText() { return [this.textContent, ...this.children.map(child => child.renderedText)].filter(Boolean).join(' '); }
      }
      const rendered = runInNewContext(js.slice(js.indexOf('function coverageItem('), js.indexOf('function formatSeconds('))
        + '\ncoverageDetails(row)', {row: data.checks[1], document: {createElement: tag => new Element(tag)}});
      const descendants = node => [node, ...node.children.flatMap(descendants)];
      const primarySection = descendants(rendered).find(node => node.className === 'coverage-primary');
      const editorSection = descendants(rendered).find(node => node.className === 'coverage-editor-checklist');
      assert.match(primarySection.renderedText, /대표 핵심.*있음.*도서관 운영 시간 연장/);
      assert.match(editorSection.renderedText, /편집자 확인 목록 \(자동 판정 안 함\).*이번 주부터.*앱 등록/s);
      assert.doesNotMatch(rendered.renderedText, /없음|로고 변경/);
    }
  }
});

test('v8은 첫 핵심을 확인할 수 없거나 비교가 실패하면 내보내기를 막는다', async t => {
  for (const [mode, expected] of [
    ['원문 핵심 없음', '검토 필요'],
    ['원문 핵심 없음 및 추가 주장', '검토 필요'],
    ['모델 응답 실패', null],
  ]) {
    await t.test(mode, async t => {
      const {post} = await startJudge(t, material => {
        if (material.source && !material.script && expected === '검토 필요') {
          return {...defaultModelResponse(material), core: [], conditions: [],
            coreReason: '원문에서 대표 핵심을 식별할 수 없습니다.'};
        }
        if (material.items && mode === '모델 응답 실패') return null;
        if (material.items && mode === '원문 핵심 없음 및 추가 주장') return {items: [], unsupportedClaims: [
          {slotId: 'core', scriptQuote: '도서관 운영을 연장합니다', reason: '{{script}}의 원문 근거를 확인할 수 없습니다.'},
        ]};
        return defaultModelResponse(material);
      });
      const {checks, verdict} = await (await post({source, script})).json();
      assert.equal(checks[1].status, expected);
      if (expected === '검토 필요') assert.equal(checks[1].primary, null);
      assert.equal(verdict.result, '불통과');
      assert.deepEqual(verdict.blockedBy, ['핵심 전달']);
    });
  }
});

test('장면 경계가 있을 때만 훅을 요청하고 첫 장면에서 근거를 확인한다', async t => {
  const first = '이번 주부터';
  const rest = '도서관 운영을 연장합니다.';
  const fullScript = first + '\n\n' + rest;
  const requests = [];
  let hookEvidence = first;
  const {post} = await startJudge(t, material => {
    requests.push(material);
    if (material.rest) {
      return {
        hook: {
          status: '충족',
          reason: '첫 장면의 {{script}}가 변경 시점을 제시합니다.',
          evidence: {script: hookEvidence},
        },
        repetition: {suggestions: []},
      };
    }
    return defaultModelResponse(material);
  });
  const twoScenes = {source, script: fullScript, scenes: [' ' + first + ' ', ' ', rest]};
  const valid = await (await post(twoScenes)).json();
  assert.deepEqual(valid.checks.map(row => row.status), ['충족', '충족', '충족']);
  assert.deepEqual(valid.hook, {
    criterion: '첫 장면 훅',
    status: '충족',
    reason: '첫 장면의 ‘이번 주부터’가 변경 시점을 제시합니다.',
  });
  assert.equal(valid.repetition.status, '반복 없음');
  assert.deepEqual(valid.repetition.suggestions, []);
  assert.equal(requests.length, 5);
  assert.deepEqual(requests.find(x => x.rest), {script: first, rest: [rest]});
  assert.deepEqual(requests.find(x => x.source && x.script), {source, script: fullScript});
  assert.deepEqual(requests.find(x => !x.source && !x.rest && !x.items), {script: fullScript});

  hookEvidence = rest;
  const wrongScene = await (await post(twoScenes)).json();
  assert.deepEqual(wrongScene.checks.map(row => row.status), ['충족', '충족', '충족']);
  assert.equal(wrongScene.hook.status, null);
  assert.match(wrongScene.hook.reason, /근거/);
  assert.equal(wrongScene.repetition.status, '반복 없음');

  for (const scenes of [[first, ' '], [rest, first]]) {
    requests.length = 0;
    const result = await (await post({source, script: fullScript, scenes})).json();
    assert.deepEqual(result.checks.map(row => row.status), ['충족', '충족', '충족']);
    assert.equal(result.hook.status, null);
    assert.equal(result.repetition.status, null);
    assert.equal(requests.length, 3);
    assert.equal(requests.some(x => x.rest), false);
  }
  requests.length = 0;
  assert.equal((await post({source, script: fullScript, scenes: [first, 123]})).status, 400);
  assert.equal(requests.length, 0);
});

test('반복 제안의 인용은 인접 여부와 무관하게 지정한 두 장면에 일치해야 한다', async t => {
  const repeatedScenes = ['이번 주부터 도서관 운영을 연장합니다.', '연장 안내를 확인해 주세요.', '도서관의 개관 시간이 늘어납니다.'];
  const input = {source, script: repeatedScenes.join('\n\n'), scenes: repeatedScenes};
  const proposal = {
    earlierScene: 1,
    laterScene: 3,
    earlierQuote: '도서관 운영을 연장합니다.',
    laterQuote: '도서관의 개관 시간이 늘어납니다.',
    reason: '세 번째 장면이 첫 장면의 운영 연장 사실을 새 정보 없이 되풀이합니다.',
  };
  let suggestions = [proposal];
  const {post} = await startJudge(t, material => {
    if (!material.rest) return defaultModelResponse(material);
    return {
      hook: {
        status: '충족',
        reason: '첫 장면의 {{script}}가 운영 변경을 알려 줍니다.',
        evidence: {script: repeatedScenes[0]},
      },
      repetition: {suggestions},
    };
  });
  const request = async () => {
    const response = await post(input);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.deepEqual(data.checks.map(row => row.status), ['충족', '충족', '충족']);
    assert.equal(data.hook.status, '충족');
    return data.repetition;
  };
  const valid = await request();
  assert.equal(valid.status, '제안 있음');
  assert.deepEqual(valid.suggestions, [proposal]);

  for (const malformed of [
    [{...proposal, laterQuote: repeatedScenes[1]}],
    [{...proposal, earlierQuote: '대본에도 없는 인용'}],
    [{...proposal, laterScene: 4}],
    [{...proposal, earlierScene: 3, laterScene: 1}],
    [{...proposal, reason: '후속 장면에 “없는 사실”이 나옵니다.'}],
    [proposal, proposal],
  ]) {
    suggestions = malformed;
    const result = await request();
    assert.equal(result.status, null);
    assert.deepEqual(result.suggestions, []);
  }
});

test('출처가 뒤바뀌거나 원문에 없는 인용은 해당 판정만 무효로 처리한다', async t => {
  let fidelity = comparedCheck;
  let clarity = clarityCheck;
  const {post} = await startJudge(t, material => {
    if (material.source && material.script) return {fidelity};
    if (!material.items && !material.source) return {clarity};
    return defaultModelResponse(material);
  });
  const examples = [
    {
      label: '대본에만 존재하는 표현을 원문 근거로 사용',
      criterion: 'fidelity',
      change: {evidence: {...comparedCheck.evidence, source: '도서관 운영을 연장합니다'}},
      statuses: [null, '충족', '충족'],
    },
    {
      label: '어느 입력에도 없는 구절을 인용',
      criterion: 'fidelity',
      change: {evidence: {...comparedCheck.evidence, script: '도서관이 밤 11시까지 운영됩니다'}},
      statuses: [null, '충족', '충족'],
    },
    {
      label: '명료성에서 원문 표현을 대본 근거로 사용',
      criterion: 'clarity',
      change: {evidence: {script: '운영 시간을 늘립니다'}},
      statuses: ['충족', '충족', null],
    },
    {
      label: '검증된 슬롯 옆에 수동 인용 추가',
      criterion: 'fidelity',
      change: {reason: '원문의 {{source}}와 대본의 {{script}}를 비교하면 “밤 11시까지”라고 합니다.'},
      statuses: [null, '충족', '충족'],
    },
    {
      label: '검증된 인용을 누락하고 자유 텍스트에 인용',
      criterion: 'fidelity',
      change: {reason: '원문의 {{source}}와 대본의 ‘밤 11시까지 운영합니다’가 같은 공지를 전달합니다.'},
      statuses: [null, '충족', '충족'],
    },
    {
      label: '인용 슬롯을 반복 사용',
      criterion: 'fidelity',
      change: {reason: '원문의 {{source}}와 대본의 {{script}}에서 같은 표현 {{script}}를 찾았습니다.'},
      statuses: [null, '충족', '충족'],
    },
    {
      label: '명료성에 허용되지 않는 원문 인용 슬롯 사용',
      criterion: 'clarity',
      change: {reason: '대본의 {{script}}와 원문의 {{source}}가 같은 의미입니다.'},
      statuses: ['충족', '충족', null],
    },
  ];
  for (const {label, criterion, change, statuses} of examples) {
    await t.test(label, async () => {
      fidelity = criterion === 'fidelity' ? {...comparedCheck, ...change} : comparedCheck;
      clarity = criterion === 'clarity' ? {...clarityCheck, ...change} : clarityCheck;
      const response = await post({source, script});
      assert.equal(response.status, 200);
      const {checks} = await response.json();
      assert.deepEqual(checks.map(row => row.status), statuses);
      const unavailable = checks[statuses.indexOf(null)];
      assert.match(unavailable.reason, /근거/);
      assert.doesNotMatch(unavailable.reason, /밤 11시|\{\{/);
      assert.equal(unavailable.suggestion, undefined);
    });
  }
});

test('내용 판정만 내보내기를 막고, 판정 불가도 불통과다', () => {
  const checks = ['원문 충실도', '핵심 전달', '대본의 명료성'].map(criterion => ({criterion, status: '충족'}));
  for (const status of ['미충족', '검토 필요', null]) {
    const rows = checks.map(row => row.criterion === '핵심 전달' ? {...row, status} : row);
    assert.deepEqual(calculateVerdict({checks: rows}), {result:'불통과', blockedBy:['핵심 전달'], warnings:[]});
  }
  assert.deepEqual(calculateVerdict({checks: checks.slice(0, 2)}).blockedBy, ['대본의 명료성']);
  assert.deepEqual(calculateVerdict({checks}), {result:'통과', blockedBy:[], warnings:[]});
  assert.deepEqual(calculateVerdict({checks, length:{relation:'짧음', differenceSeconds:1e-9}}).warnings, ['분량 0.1초 미만 짧음']);
  for (const relation of ['짧음', '김']) {
    const verdict = calculateVerdict({checks, length:{relation, differenceSeconds:0.2, nearBoundary:true},
      hook:{status:'미충족'}, repetition:{status:'제안 있음'}});
    assert.deepEqual(verdict, {result:'통과', blockedBy:[], warnings:[
      '분량 0.2초 ' + relation, '분량 경계 부근: 실제 시간 확인 필요', '첫 장면 훅 미충족', '장면 반복 있음',
    ]});
  }
});

test('네이버 연예 본문에서 인라인 대사와 문단을 보존하고 사진 설명과 주변 UI를 제외한다', () => {
  const first = '공연이 열리는 토요일에 방문할 관객은 예약한 시간에 맞춰 입장할 수 있습니다.';
  const second = '다음 날에는 공연 없이 전시 공간만 평소처럼 이용할 수 있습니다.';
  const html = `<article><h1>제목</h1><div class="_article_content">
    <span class="end_photo_org">사진 설명</span><br>${first.replace('토요일', '<span>토요일</span>')}<br><br>
    ${second}<aside>광고</aside></div><footer>댓글</footer></article>`;
  assert.equal(extractArticleText(html, 'm.entertain.naver.com'), first + '\n\n' + second);
  assert.throws(() => extractArticleText(html, 'example.org'), /본문을 식별/);
  assert.equal(extractArticleText(`<article><p>${first}</p><p>${second}</p></article>`, 'example.org'), first + '\n\n' + second);
});

test('서버 실행 인수로 선택한 Claude CLI에 대본을 전달하고 JSON 판정을 읽는다', {skip: process.platform === 'win32'}, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'shortus-claude-test-'));
  const command = join(dir, 'claude');
  const response = {clarity: {status: '충족', reason: '{{script}}의 뜻이 분명해요.', evidence: {script}}};
  await writeFile(command, [
    '#!/usr/bin/env node',
    "const fs = require('node:fs');",
    "const input = JSON.parse(fs.readFileSync(0, 'utf8'));",
    "if (!process.argv.includes('--system-prompt') || !process.argv.includes('--tools')) process.exit(1);",
    'if (input.script !== ' + JSON.stringify(script) + ') process.exit(1);',
    'console.log(' + JSON.stringify('```json\n' + JSON.stringify(response) + '\n```') + ');',
  ].join('\n'), {mode: 0o755});
  const server = spawn(process.execPath, ['server.mjs', 'claude'], {env: {
    ...process.env, PATH: dir + ':' + process.env.PATH, PORT: '0',
    LLM_CHAT_URL: 'http://127.0.0.1:1', CHECKLIST_DIR: dir,
  }});
  t.after(async () => {
    const closed = once(server, 'exit');
    server.kill();
    await closed;
    await rm(dir, {recursive: true, force: true});
  });
  const [output] = await once(server.stdout, 'data');
  const post = () => fetch(output.toString().trim() + '/evaluate', {method: 'POST', body: JSON.stringify({script})}).then(r => r.json());
  assert.equal((await post()).checks[2].status, '충족');
  await rm(command);
  await writeFile(command, '#!/bin/sh\nexit 1\n', {mode: 0o755});
  const failed = (await post()).checks[2];
  assert.equal(failed.status, null);
  assert.match(failed.reason, /claude auth status/);
});
