import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

let malformed=false;
const model=createServer((req,res)=>{
  res.writeHead(malformed?200:503,{'Content-Type':'application/json'});
  res.end(JSON.stringify(malformed?{choices:[{message:{content:'{"invalid":true}'}}]}:{error:'unavailable'}));
});
model.listen(0,'127.0.0.1');
await once(model,'listening');
const directory=await mkdtemp(join(tmpdir(),'shortus-gate-errors-'));
const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('../../',import.meta.url),
 env:{...process.env,PORT:'0',CHECKLIST_DIR:directory,LLM_CHAT_URL:'http://127.0.0.1:'+model.address().port,LLM_MODEL:'fixture',LLM_API_KEY:''},
 stdio:['ignore','pipe','inherit']});
try{
 const url=String((await once(server.stdout,'data'))[0]).trim()+'/evaluate';
 const out=[];
 for(const mode of ['HTTP 503','모델 응답 형식 오류','빈 대본']){
   malformed=mode==='모델 응답 형식 오류';
   const body={source:'도서관이 오늘 개관했다.',script:mode==='빈 대본'?'':'도서관이 오늘 문을 열었어요.'};
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const data=await response.json();
   if(mode==='빈 대본'){assert.equal(response.status,400);assert.ok(data.error)}
   else{assert.equal(response.status,200);assert.equal(data.verdict.result,'불통과');assert.equal(data.verdict.blockedBy.length,3);assert.ok(data.checks.every(row=>row.status===null))}
   out.push({mode,http:response.status,data});
 }
 await writeFile(new URL('./operational.json',import.meta.url),JSON.stringify({measuredAt:new Date().toISOString(),results:out},null,2)+'\n');
 console.log('3/3');
}finally{server.kill();model.close();await rm(directory,{recursive:true,force:true})}
