import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluateCoverage, generateCoverageChecklist } from '../../evaluate.mjs';

const file = name => new URL(name, import.meta.url);
const read = async name => JSON.parse(await readFile(file(name), 'utf8'));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const save = (name, value) => writeFile(file(name), JSON.stringify(value,null,2)+'\n',{flag:'wx'});
const fixtures = (await read('../coverage-slots/fixtures.json')).matched;
const proposal = (await readFile(file('../../docs/proposals/coverage-template.md'),'utf8')).split('\n');
const templates = await read('../../config/coverage-templates.json');
const sources = {...await read('inputs-first.json'),...await read('inputs-second.json')};
const hashes = {};
for (const name of ['../../evaluate.mjs','../../coverage-slots.mjs','../../config/coverage-templates.json','../../coverage.mjs','../../docs/proposals/coverage-template.md','inputs-first.json','inputs-second.json']) {
  hashes[name] = digest(await readFile(file(name)));
}
const cli=execFileSync('codex',['--version'],{encoding:'utf8'}).trim();
const frozenAt = new Date().toISOString();
const excluded = [];
const queue = [];
const cache = await mkdtemp(join(tmpdir(),'shortus-reviewed-'));
try {
  const dir = join(cache,'versions',templates.version);
  await mkdir(dir,{recursive:true});
  const prepared = new Set();
  for (const c of fixtures) {
    const expected=c.expected.coverage;
    const input=sources[c.sourceId];
    if(expected) assert.ok(input,'원문 매핑 누락 '+c.sourceId);
    const reason=!expected?'동결된 핵심 전달 기대값 없음':input.excluded;
    if(reason){excluded.push({id:c.id,blindId:c.blindId,sourceId:c.sourceId,reason});continue;}
    const auto = await read('../coverage-slots-ab/runs/'+c.id+'.json');
    assert.equal(auto.expected,expected);
    assert.equal(auto.source,c.input.source);
    assert.equal(auto.script,c.input.script);
    assert.equal(auto.version,templates.version);
    for (const [path,hash] of Object.entries(auto.hashes)) assert.equal(hash,hashes['../../'+path]);
    const sourceHash = digest(c.input.source.trim());
    const genre = templates.genres.find(g=>g.id===input.genre);
    assert.ok(genre);
    assert.deepEqual(Object.keys(input.slots).sort(),genre.slots.map(s=>s.id).sort());
    if (!prepared.has(sourceHash)) {
      const slots = genre.slots.map(rule=>{
        const answers=input.slots[rule.id];
        if(answers===null) assert.ok(!rule.required,'필수 칸이 비어 있음 '+c.sourceId+rule.id);
        else assert.ok(answers.length && answers.every(a=>a.text && a.sourceQuote && c.input.source.includes(a.sourceQuote)));
        return {id:rule.id,state:answers===null?'해당 없음':'답 있음',reason:answers===null?'수작업 표에 적용할 답이 없다.':null,
          answers:(answers??[]).map(({text,sourceQuote})=>({text,sourceQuote,rationale:'수작업 사례표에서 옮긴 질문의 답이다.'}))};
      });
      const record={sourceSha256:sourceHash,promptVersion:templates.version,generatedAt:frozenAt,
        filled:{genre:input.genre,genreReason:'수작업 사례표를 현행 유형에 대응했다.',slots}};
      await writeFile(join(dir,sourceHash+'.json'),JSON.stringify(record),{flag:'wx'});
      // Production schema and verbatim quote checks on the preseeded file; no model generation.
      await generateCoverageChecklist(c.input.source,{checklistDir:cache});
      prepared.add(sourceHash);
    }
    const line=proposal.find(l=>l.startsWith('| '+c.blindId+' '));
    const manual=line?.split('|')[6]?.match(/검토 필요|미충족|충족/)?.[0];
    assert.ok(manual);
    queue.push({id:c.id,blindId:c.blindId,sourceId:c.sourceId,sourceSha256:sourceHash,group:auto.group,
      input:c.input,expected,manual,auto:auto.runs.map(r=>r.row.status)});
  }
  for (const id of ['galaxy-buds-plus','google-mountain-view']) excluded.push({id,reason:'준보류. PM 전체 기대는 있으나 수작업 표의 원문별 칸 답 없음'});
  await save('exclusions.json',excluded);
  await mkdir(file('runs/'),{recursive:true});
  async function worker(){
    while(queue.length){
      const c=queue.shift();
      const runs=[];
      for(let round=1;round<=3;round++){
        const startedAt=new Date().toISOString();
        const row=await evaluateCoverage(c.input,{checklistDir:cache});
        runs.push({round,startedAt,finishedAt:new Date().toISOString(),row});
      }
      await save('runs/'+c.id+'.json',{...c,hashes,version:templates.version,cli,frozenAt,runs});
      console.log(c.id,runs.map(r=>r.row.status));
    }
  }
  await Promise.all(Array.from({length:8},worker));
} finally { await rm(cache,{recursive:true,force:true}); }
