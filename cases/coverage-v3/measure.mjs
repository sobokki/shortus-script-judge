import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {evaluateCoverage, generateCoverageChecklist} from '../../evaluate.mjs';

const dir = fileURLToPath(new URL('./', import.meta.url));
const hash = data => createHash('sha256').update(data).digest('hex');
const codeHash = async name => hash(await readFile(new URL('../../' + name, import.meta.url)));
const fixtureData = await readFile(join(dir, 'fixtures.json'));
const {cases} = JSON.parse(fixtureData);
const startedAt = new Date().toISOString();
const meta = {
  startedAt, fixtureSha256: hash(fixtureData), evaluateSha256: await codeHash('evaluate.mjs'),
  coverageSha256: await codeHash('coverage.mjs'), cliVersion: execFileSync('codex',['--version'],{encoding:'utf8'}).trim(),
  actualModelVersion: null, backend: '웹이 사용하는 evaluateCoverage / Codex CLI',
};
const output = { ...meta, results: cases.map(({id,input,expected}) => ({id,input,expected,runs:[]})) };
const sources = [...new Set(cases.map(c => c.input.source.trim()))].map(source =>
  ({source,sourceSha256:hash(source),lists:[]}));
const lists = {...meta, sources};
const base = await mkdtemp(join(tmpdir(),'shortus-v3-'));
const cache = round => join(base,String(round));
const saves = new Map();
async function save(name, value) {
  const path = join(dir,name);
  const snapshot = JSON.stringify(value,null,2)+'\n';
  const task = (saves.get(name) ?? Promise.resolve()).then(async () => {
    await writeFile(path+'.tmp',snapshot);
    await rename(path+'.tmp',path);
  });
  saves.set(name, task);
  await task;
}
async function checkHash() {
  if (meta.evaluateSha256 !== await codeHash('evaluate.mjs') || meta.coverageSha256 !== await codeHash('coverage.mjs'))
    throw Error('측정 중 판정기 변경');
}
async function pool(rows, task) {
  let index = 0;
  await Promise.all(Array.from({length:10},async () => {
    while (index < rows.length) { const row = rows[index++]; await checkHash(); await task(row); }
  }));
}
try {
  // Never overwrite a completed or partially collected experiment.
  for (const filename of ['results.json','lists.json']) await writeFile(join(dir,filename),'{}\n',{flag:'wx'});
  for (let round=1;round<=3;round++) {
    await pool(sources, async row => {
      const start = new Date().toISOString();
      let items = [], error = null;
      try { items = await generateCoverageChecklist(row.source,{checklistDir:cache(round)}); }
      catch (e) { error = e.message; }
      row.lists.push({round,start,finishedAt:new Date().toISOString(),items,error});
      await save('lists.json',lists);
    });
    console.log('목록 생성',round);
    await pool(output.results, async row => {
      const start = new Date().toISOString();
      const source = sources.find(s => s.source === row.input.source.trim());
      // Freeze the first list, including generation failure. Silent regeneration changes the experiment.
      const result = source.lists[0].error ? {status:null,reason:source.lists[0].error} :
        await evaluateCoverage(row.input,{checklistDir:cache(1)});
      row.runs.push({round,start,finishedAt:new Date().toISOString(),row:result});
      await save('results.json',output);
    });
    console.log('대조',round);
  }
  await checkHash();
  output.finishedAt = lists.finishedAt = new Date().toISOString();
  await Promise.all([save('lists.json',lists),save('results.json',output)]);
} finally { await rm(base,{recursive:true,force:true}); }
