import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {calculateVerdict} from '../../verdict.mjs';
import assert from 'node:assert/strict';

const subset = process.argv[2] ?? 'main';
const locations = {main:'./', '--mixed':'./mixed/', '--partial':'./partial/'};
const output = new URL(locations[subset], import.meta.url);
const here = name => new URL(name, output);
const sha = data => createHash('sha256').update(data).digest('hex');
const fixtureBytes = await readFile(here('fixtures.json'));
const {cases, rounds} = JSON.parse(fixtureBytes);
const names = ['원문 충실도','핵심 전달','대본의 명료성'];
const states = ['충족','미충족','검토 필요',null,undefined];
let combinations = 0;
for (const fidelity of states) for (const coverage of states) for (const clarity of states) {
  const input = [fidelity,coverage,clarity];
  const checks = input.flatMap((status,i) => status === undefined ? [] : [{criterion:names[i],status}]);
  const blockedBy = names.filter((_,i) => input[i] !== '충족');
  for (const relation of ['범위 안','짧음','김']) for (const nearBoundary of [false,true])
    for (const weakHook of [false,true]) for (const repeated of [false,true]) {
      const out = calculateVerdict({checks,length:{relation,nearBoundary,differenceSeconds:1},
        hook:{status:weakHook?'미충족':'충족'},repetition:{status:repeated?'제안 있음':'반복 없음'}});
      assert.equal(out.result, blockedBy.length ? '불통과':'통과');
      assert.deepEqual(out.blockedBy,blockedBy);
      assert.equal(out.warnings.length,Number(relation!=='범위 안')+Number(nearBoundary)+Number(weakHook)+Number(repeated));
      combinations++;
    }
}
const directory=await mkdtemp(join(tmpdir(),'shortus-gate-check-'));
const root=new URL('../../',import.meta.url);
const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',CHECKLIST_DIR:directory,LLM_CHAT_URL:'',LLM_MODEL:'',LLM_API_KEY:''},stdio:['ignore','pipe','inherit']});
const write=(name,value)=>writeFile(here(name),JSON.stringify(value,null,2)+'\n');
try {
 const url=String((await once(server.stdout,'data'))[0]).trim()+'/evaluate';
 const hashes={};for(const file of ['evaluate.mjs','coverage-core-one.mjs','config/coverage-core-one.json','verdict.mjs','server.mjs'])hashes[file]=sha(await readFile(new URL(file,root)));
 const manifest={startedAt:new Date().toISOString(),route:'POST /evaluate',modelPath:'Codex CLI',fixtureSha256:sha(fixtureBytes),hashes,combinations};
 await mkdir(here('runs'));await write('manifest.json',manifest);
 const tasks=Array.from({length:rounds},(_,i)=>cases.map(c=>({c,round:i+1}))).flat();
 await Promise.all(Array.from({length:Math.min(cases.length, subset === '--partial' ? 3 : 5)},async()=>{
   while(tasks.length){
     const {c,round}=tasks.shift(), startedAt=new Date().toISOString();
     let row;
     try{
       const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source:c.source,script:c.script}),signal:AbortSignal.timeout(260000)});
       row={http:response.status,data:await response.json()};
     }catch(e){row={error:e.message}}
     await write('runs/'+c.id+'-'+round+'.json',{id:c.id,round,startedAt,finishedAt:new Date().toISOString(),...row});
   }
 }));
 await write('manifest.json',{...manifest,finishedAt:new Date().toISOString()});
}finally{server.kill();await rm(directory,{recursive:true,force:true})}
