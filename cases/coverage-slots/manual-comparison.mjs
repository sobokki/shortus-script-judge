import {readFile} from 'node:fs/promises';
const get=async p=>readFile(new URL(p,import.meta.url),'utf8');
const fixtures=JSON.parse(await get('./fixtures.json')).matched;
const results=JSON.parse(await get('./results.json')).results;
const proposal=await get('../../docs/proposals/coverage-template.md');
let manualMatches=0, modelMatches=0, firstEqual=0, equalAll=0, total=0;
const disagreements=[];
for(const c of fixtures.filter(c=>c.expected.coverage)){
  const line=proposal.split('\n').find(l=>l.startsWith('| '+c.blindId+' '));
  if(!line) throw Error('사례표 행 없음: '+c.blindId);
  const column=line.split('|')[6];
  const manual=column.match(/검토 필요|미충족|충족/)?.[0];
  if(!manual) throw Error('수작업 판정 읽기 실패: '+c.blindId);
  const statuses=results.find(r=>r.id===c.id).runs.map(r=>r.row.status);
  if(statuses.length!==3) throw Error('실행 미완료');
  total++;
  manualMatches+=Number(manual===c.expected.coverage);
  modelMatches+=Number(statuses[0]===c.expected.coverage);
  firstEqual+=Number(manual===statuses[0]);
  equalAll+=Number(statuses.every(s=>s===manual));
  if(!statuses.every(s=>s===manual)) disagreements.push({id:c.blindId,manual,expected:c.expected.coverage,statuses});
}
console.log(JSON.stringify({total,manualMatches,modelMatches,firstEqual,equalAll,disagreements},null,2));
const lists=JSON.parse(await get('./lists.json')).sources;
const originalTypes={'사건·수사 기사':'incident','의견·후기':'opinion','이용 안내·공지':'notice','제품 소개':'product','제품 소개 후보 · 앨범':'product','팁·방법':'tip'};
const unique=new Map(fixtures.map(c=>[c.sourceId,c]));
let typeMatches=0;const changed=[];
for(const [sourceId,c] of unique){
  const line=proposal.split('\n').find(l=>l.startsWith('| '+c.blindId+' '));
  const manual=originalTypes[line.split('|')[2].trim()]??null;
  const snapshot=lists.find(s=>s.sourceSha256===c.sourceSha256)?.lists[0];
  const fresh=snapshot?.cacheRecord?.filled?.genre;
  if(fresh===manual)typeMatches++;else changed.push({sourceId,manual,fresh:fresh===undefined?'평가 불가':fresh});
}
console.log(JSON.stringify({versusOriginalFiveTypeTable:true,typeMatches,sourceCount:unique.size,changed},null,2));
