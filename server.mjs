import {isYoutubeLink, youtubeNotice} from './public/youtube.mjs';
import {articleText} from './article.mjs';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {evaluate, readInput} from './evaluate.mjs';

const cli = process.argv[2] || process.env.LLM_CLI || undefined;
if (cli && !['codex', 'claude'].includes(cli)) {
  throw new Error('모델 선택에는 codex 또는 claude를 지정해 주세요.');
}

const files = new Map([
  ['/shortus.png', ['shortus.png','image/png']],
  ['/', ['index.html','text/html']],
  ['/youtube.mjs', ['youtube.mjs','text/javascript']],
  ['/app.js', ['app.js','text/javascript']],
  ['/style.css', ['style.css','text/css']],
]);
const server = http.createServer(async (req, res) => {
  function json(status, body) {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(body));
  }
  try {
    const path = req.url.split('?')[0];
    if (req.method === 'GET' && files.has(path)) {
      const [file, type] = files.get(path);
      const body = await readFile(new URL('./public/' + file, import.meta.url));
      res.writeHead(200, {'Content-Type':type.startsWith('text/') ? type + '; charset=utf-8' : type});
      return res.end(body);
    }
    if (req.method !== 'POST' || path !== '/evaluate') return json(404, {error:'경로를 확인해 주세요.'});
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) {
      return json(403, {error:'로컬 판정기 화면에서 요청해 주세요.'});
    }
    let length = 0;
    const chunks = [];
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 512000) return json(413, {error:'입력한 글이 너무 길어요.'});
      chunks.push(chunk);
    }
    let input;
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const source = typeof body?.source === 'string' ? body.source.trim() : '';
      if (isYoutubeLink(source)) return json(422, {error: youtubeNotice});
      if (/^https?:\/\/\S+$/i.test(source)) {
        try { return json(200, {sourcePreview:await articleText(source)}); }
        catch { return json(422, {error:'링크에서 기사 본문을 가져올 수 없어요. 원문을 복사해 붙여넣어 주세요.'}); }
      }
      input = readInput(body);
    }
    catch (error) { return json(400, {error: error instanceof SyntaxError ? 'JSON 형식을 확인해 주세요.' : error.message}); }
    const result = await evaluate(input, {
      cli, url: process.env.LLM_CHAT_URL, model: process.env.LLM_MODEL, key: process.env.LLM_API_KEY,
    });
    json(200, result);
  } catch {
    json(500, {error:'서버에서 요청을 처리하지 못했어요.'});
  }
});
server.listen(Number(process.env.PORT || 3000), '127.0.0.1', () => {
  console.log('http://127.0.0.1:' + server.address().port);
});
