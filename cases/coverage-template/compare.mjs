import {readFile} from 'node:fs/promises';

const read = async path => JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const {cases: matched} = await read('../coverage-v3/fixtures.json');
const methods = [
  ['일괄 판단','../coverage-checklist/before.json'],
  ['누락 영향(D043)','../coverage-checklist/D043-reused.json'],
  ['필수 등급(D047)','../coverage-v3/results.json'],
  ['공통 기준','./results.json'],
];
const groups = [
  ['전체', matched], ['계기',matched.filter(c => c.trigger)], ['계기 제외',matched.filter(c => !c.trigger)],
];
const valid = ['충족','미충족','검토 필요'];
const ratio = (count,total) => total ? `${count}/${total} (${(100*count/total).toFixed(1)}%)` : '—';
console.log('| 표본 | 방식 | 확정 정확도 | 검토율 | 잘못된 충족 | 잘못된 미충족 | 평가 불가¹ | 3회 동일 |');
console.log('|---|---|---:|---:|---:|---:|---:|---:|');
for (const [name,fixtures] of groups) {
  for (const [method,path] of methods) {
    const {results} = await read(path);
    let same=0, labeled=0, correct=0, definite=0, review=0, falsePass=0, falseFail=0, invalid=0;
    for (const c of fixtures) {
      const row = results.find(x=>x.id===c.id);
      if (!row || row.runs.length!==3) throw Error('3회 자료 확인 필요 '+c.id);
      const statuses = row.runs.map(r=>r.row.status);
      if (valid.includes(statuses[0]) && statuses.every(s=>s===statuses[0])) same++;
      const expected = c.expected.coverage;
      if (!expected) continue;
      for (const s of statuses) {
        labeled++;
        if (!valid.includes(s)) {invalid++; continue;}
        if (s==='검토 필요') {review++; continue;}
        definite++;
        if (s===expected) correct++;
        else if (s==='충족') falsePass++;
        else falseFail++;
      }
    }
    console.log('| '+[name,method,ratio(correct,definite),ratio(review,labeled),falsePass,falseFail,invalid,ratio(same,fixtures.length)].join(' | ')+' |');
  }
}
