import {readFile} from 'node:fs/promises';
const read = async path => JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const fixtures = await read('./fixtures.json');
const modes = [
  ['D043','../coverage-checklist/D043-reused.json'], ['D047','../coverage-v3/results.json'],
  ['D049','../coverage-template/results.json'], ['고정 칸','./results.json'],
];
const groups = [
  ['전체',fixtures.matched], ['계기',fixtures.matched.filter(x=>x.historicalTrigger || x.causalSports)],
  ['계기 제외',fixtures.matched.filter(x=>!x.historicalTrigger && !x.causalSports)],
];
const yes='충족', no='미충족', review='검토 필요';
function summary(rows, outputs) {
  let correct=0, fp=0, fn=0, reviewed=0, invalid=0, allReview=0, consistent=0, labeled=0;
  for (const record of rows) {
    const runs = outputs.find(r=>r.id===record.id)?.runs;
    if (runs?.length!==3) throw Error('미완료 '+record.id);
    const s=runs.map(r=>r.row.status);
    if(s.every(v=>v===s[0]) && [yes,no,review].includes(s[0])) consistent++;
    const expect=record.expected?.coverage ?? record.expectedCoverage;
    for (const value of s) {
      if (value===review) allReview++;
      if (!expect) continue;
      labeled++;
      if (value===expect) correct++;
      else if(value===yes) fp++;
      else if(value===no) fn++;
      else if(value===review) reviewed++;
      else invalid++;
    }
  }
  return [labeled ? correct+'/'+labeled : '—', (correct+fp+fn) ? correct+'/'+(correct+fp+fn) : '—',fp,fn,reviewed,invalid,allReview+'/'+(rows.length*3),consistent+'/'+rows.length];
}
console.log('| 세트 | 방식 | 기대 일치 / 기대 회차 | 확정 정확도 | 잘못된 충족 | 잘못된 미충족 | 검토¹ | 평가 불가¹ | 검토 / 전체 회차 | 3회 동일 / 입력 |');
console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|');
for(const [name,rows] of groups) for(const [label,path] of modes) {
  const {results}=await read(path);
  console.log('| '+[name,label,...summary(rows,results)].join(' | ')+' |');
}
const extras=(await read('./extra-results.json')).results;
for(const [name,rows] of [
  ['경계 예시 전체',fixtures.extras.filter(x=>x.class==='directed')],
  ['경계 예시 중 계기 스포츠',fixtures.extras.filter(x=>x.causalSports)],
  ['경계 예시 중 나머지',fixtures.extras.filter(x=>x.class==='directed'&&!x.causalSports)],
  ['기대 미지정 추가 대본',fixtures.extras.filter(x=>x.class==='descriptive')],
]) console.log('| '+[name,'고정 칸',...summary(rows,extras)].join(' | ')+' |');
