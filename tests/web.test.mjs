import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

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

async function startJudge(t, mockResponse) {
  const mock = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const material = JSON.parse(JSON.parse(raw).messages[1].content);
    const fixture = mockResponse(material);
    res.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(fixture)}}]}));
  });
  mock.listen(0, '127.0.0.1');
  await once(mock, 'listening');
  t.after(() => mock.close());
  const server = spawn(process.execPath, ['server.mjs'], {env:{
    ...process.env, PORT:'0', LLM_MODEL:'test', LLM_API_KEY:'',
    LLM_CHAT_URL:'http://127.0.0.1:' + mock.address().port,
  }});
  t.after(() => server.kill());
  const [output] = await once(server.stdout,'data');
  const base = output.toString().trim();
  const post = value => fetch(base + '/evaluate', {method:'POST',body:JSON.stringify(value)});
  return {base, post};
}

test('직접 입력한 글을 HTTP로 평가하고 명료성에는 대본만 전달한다', async t => {
  const requests = [];
  const {base, post} = await startJudge(t, material => {
    requests.push(material);
    return material.source ? {fidelity: comparedCheck, coverage: comparedCheck} : {clarity: clarityCheck};
  });
  const page = await fetch(base);
  assert.match(await page.text(), /쇼츠 대본 품질 판정기/);
  for (const asset of ['/style.css','/app.js']) assert.equal((await fetch(base + asset)).status, 200);
  let data = await (await post({script,source,seconds:21.1})).json();
  assert.deepEqual(data.checks.map(row => row.status), ['충족','충족','충족']);
  assert.equal(data.checks[0].reason, '원문의 ‘운영 시간을 늘립니다’와 대본의 ‘도서관 운영을 연장합니다’가 같은 공지를 전달합니다.');
  assert.equal(data.checks[2].reason, '대본의 ‘도서관 운영을 연장합니다’에서 주체를 확인할 수 있습니다.');
  assert.equal(data.checks[2].suggestion.why, '연장하는 대상이 시간임을 알 수 있어요.');
  assert.deepEqual(Object.keys(data), ['checks']);
  assert.deepEqual(requests.find(x => !x.source), {script});
  assert.deepEqual(requests.find(x => x.source), {source,script});
  requests.length = 0;
  data = await (await post({script})).json();
  assert.deepEqual(data.checks.map(row => row.status), [null,null,'충족']);
  assert.deepEqual(requests,[{script}]);
  assert.equal((await post({script:' '})).status,400);
});

test('출처가 뒤바뀌거나 원문에 없는 인용은 해당 판정만 무효로 처리한다', async t => {
  let fidelity = comparedCheck;
  let coverage = comparedCheck;
  let clarity = clarityCheck;
  const {post} = await startJudge(t, material => material.source ? {fidelity, coverage} : {clarity});
  const examples = [
    {
      label: '대본에만 존재하는 표현을 원문 근거로 사용',
      criterion: 'fidelity',
      change: {evidence: {...comparedCheck.evidence, source: '도서관 운영을 연장합니다'}},
      statuses: [null, '충족', '충족'],
    },
    {
      label: '어느 입력에도 없는 구절을 인용',
      criterion: 'coverage',
      change: {evidence: {...comparedCheck.evidence, script: '도서관이 밤 11시까지 운영됩니다'}},
      statuses: ['충족', null, '충족'],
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
      criterion: 'coverage',
      change: {reason: '원문의 {{source}}와 대본의 ‘밤 11시까지 운영합니다’가 같은 공지를 전달합니다.'},
      statuses: ['충족', null, '충족'],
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
      coverage = criterion === 'coverage' ? {...comparedCheck, ...change} : comparedCheck;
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
