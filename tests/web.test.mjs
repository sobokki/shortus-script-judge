import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

test('직접 입력한 글을 HTTP로 평가하고 명료성에는 대본만 전달한다', async t => {
  const requests = [];
  const mock = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const material = JSON.parse(JSON.parse(raw).messages[1].content);
    requests.push(material);
    const keys = material.source ? ['fidelity','coverage'] : ['clarity'];
    const fixture = Object.fromEntries(keys.map(k => [k, {status:'충족', reason:'테스트용 응답입니다.'}]));
    if (!material.source) fixture.clarity.suggestion = {before:'도서관 운영',after:'도서관 운영 시간',why:'연장하는 대상이 시간임을 알 수 있어요.'};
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
  const page = await fetch(base);
  assert.match(await page.text(), /쇼츠 대본 품질 판정기/);
  for (const asset of ['/style.css','/app.js']) assert.equal((await fetch(base + asset)).status, 200);
  const post = value => fetch(base + '/evaluate', {method:'POST',body:JSON.stringify(value)});
  const script = '도서관 운영을 연장합니다.';
  const source = '검증용 원문입니다.';
  let data = await (await post({script,source,seconds:21.1})).json();
  assert.deepEqual(data.checks.map(row => row.status), ['충족','충족','충족']);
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
