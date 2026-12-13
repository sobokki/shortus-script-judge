import {parse} from 'parse5';
import {lookup} from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';

const blocked = /^(?:0|10|127)\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\.|^192\.(?:168|0|88)\.|^198\.(?:1[89]|51)\.|^203\.0\.113\.|^(?:22[4-9]|2[3-5]\d)\./;
async function download(url, signal, redirects = 0) {
  if (!['https:', 'http:'].includes(url.protocol) || url.port || url.username || url.password || redirects > 4) {
    throw new Error('공개 기사 주소를 확인해 주세요.');
  }
  const {address} = await lookup(url.hostname, {family:4});
  if (blocked.test(address)) throw new Error('공개 기사 주소를 입력해 주세요.');
  const client = url.protocol === 'https:' ? https : http;
  const response = await new Promise((resolve, reject) => {
    const req = client.get(url, {signal, family:4, autoSelectFamily:false, agent:false,
      lookup: (_host, _opts, done) => done(null, address, 4),
      headers: {Accept:'text/html', 'Accept-Encoding':'identity'},
    }, resolve);
    req.on('error', reject);
  });
  if ([301,302,303,307,308].includes(response.statusCode) && response.headers.location) {
    response.destroy();
    return download(new URL(response.headers.location, url), signal, redirects + 1);
  }
  if (response.statusCode !== 200 || !response.headers['content-type']?.includes('text/html')) {
    response.destroy();
    throw new Error('기사 페이지를 열 수 없어요.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response) {
    size += chunk.length;
    if (size > 3_000_000) throw new Error('페이지가 너무 커요.');
    chunks.push(chunk);
  }
  const encoding = response.headers['content-type'].match(/charset=["']?([\w-]+)/i)?.[1] || 'utf-8';
  return new TextDecoder(encoding).decode(Buffer.concat(chunks));
}

const skip = new Set(['nav','aside','figure','footer','header','button','script','style','noscript','form']);
function* nodes(root) {
  if (skip.has(root.tagName)) return;
  yield root;
  for (const child of root.childNodes || []) yield* nodes(child);
}
function attr(node, name) { return node.attrs?.find(a => a.name === name)?.value || ''; }

function naverBodyText(node) {
  if (skip.has(node.tagName) || attr(node, 'class').split(/\s+/).includes('end_photo_org')) return '';
  if (node.nodeName === '#text') return node.value.replace(/\s+/g, ' ');
  if (node.tagName === 'br') return '\n';
  const text = (node.childNodes || []).map(naverBodyText).join('');
  return node.tagName === 'p' || node.tagName === 'div' ? '\n' + text + '\n' : text;
}

export function extractArticleText(html, hostname) {
  const elements = [...nodes(parse(html))];
  if (['m.entertain.naver.com', 'entertain.naver.com'].includes(hostname)) {
    for (const article of elements.filter(node => node.tagName === 'article')) {
      const body = [...nodes(article)].find(node => attr(node, 'class').split(/\s+/).includes('_article_content'));
      if (!body) continue;
      const source = naverBodyText(body).split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n');
      if (source.length >= 60 && source.length <= 100000) return source;
    }
  }
  const bodies = elements.filter(n => attr(n,'class').split(/\s+/).includes('story-news') || attr(n,'itemprop') === 'articleBody');
  const candidates = bodies.length ? bodies : elements.filter(n => n.tagName === 'article');
  const texts = candidates.map(body => [...nodes(body)].filter(n => n.tagName === 'p')
    .map(p => [...nodes(p)].map(n => n.value ?? (n.tagName === 'br' ? ' ' : '')).join('').replace(/\s+/g,' ').trim())
    .filter(p => p && !/^\S+@\S+$/.test(p) && !p.includes('<저작권자')).join('\n\n'));
  const source = texts.sort((a,b) => b.length-a.length)[0];
  if (!source || source.length < 60 || source.length > 100000) throw new Error('본문을 식별할 수 없어요.');
  return source;
}

export async function articleText(raw) {
  const url = new URL(raw);
  const html = await download(url, AbortSignal.timeout(15000));
  return extractArticleText(html, url.hostname);
}
