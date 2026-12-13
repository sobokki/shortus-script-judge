// 전송 오류는 기존 기록에 남기고 1회씩 별도 확인한다. 공연장 누락은 별도 2회 재현한다.
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
const root=new URL('./',import.meta.url);
const read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
await mkdir(new URL('recheck/',root));
const sets=['','partial/','mixed/'];
const fixtures=new Map();
for(const prefix of sets) for(const c of (await read(prefix+'fixtures.json')).cases) fixtures.set(c.id,c);
const checked=new Set();
async function check(key,id){
 const c=fixtures.get(id);const startedAt=new Date().toISOString();
 let out;
 try{const res=await fetch('http://127.0.0.1:3000/evaluate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source:c.source,script:c.script}),signal:AbortSignal.timeout(260000)});
 out={http:res.status,data:await res.json()};
 }catch(e){out={error:e.message}}
 await writeFile(new URL('recheck/'+key+'.json',root),JSON.stringify({id,startedAt,finishedAt:new Date().toISOString(),method:'현재 로컬 웹 서비스에서 별도 확인. 최초 측정 분모에 합산하지 않는다.',...out},null,2)+'\n');
 checked.add(key);
}
for(let i=1;i<=2;i++) await check('weekday-'+i,'ten-topics-accessibility');
while(true){
 const finished=(await Promise.all(sets.map(p=>read(p+'manifest.json')))).every(m=>m.finishedAt);
 for(const prefix of sets) for(const filename of await readdir(new URL(prefix+'runs/',root))){
  const key='retry-'+filename.replace('.json','');
  if(!checked.has(key)){const row=await read(prefix+'runs/'+filename);if(row.error)await check(key,row.id)}
 }
 if(finished) break;
 await new Promise(r=>setTimeout(r,3000));
}
