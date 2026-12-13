import { readdir, readFile, writeFile } from 'node:fs/promises';
const root = new URL('./runs/', import.meta.url);
const files = await readdir(root);
const rows = await Promise.all(files.filter(f=>f.endsWith('.json')).map(async f=>JSON.parse(await readFile(new URL(f,root)))));
if(rows.length !== 35 || rows.some(r=>r.runs.length !== 3 || r.before.length !== 3)) throw Error('35건 × 3회 필요');
function summarize(group, phase) {
  const stats = {negative:0, caught:0, positive:0, passed:0, falsePass:0, falseFail:0, review:0, invalid:0, consistent:0, cases:group.length, allCaught:0, allPassed:0, negativeCases:0, positiveCases:0};
  for (const row of group) {
    const positive=row.expected==='충족';
    const statuses=phase==='v5'?row.before:row.runs.map(r=>r.row.status);
    if (positive) stats.positiveCases++; else stats.negativeCases++;
    if (statuses.every(s=>s===row.expected)) {
      if (positive) stats.allPassed++; else stats.allCaught++;
    }
    if (statuses[0] && new Set(statuses).size===1) stats.consistent++;
    for (const s of statuses) {
      if(positive) stats.positive++; else stats.negative++;
      if(s==='검토 필요') stats.review++;
      else if(!['충족','미충족'].includes(s)) stats.invalid++;
      else if(positive && s==='충족') stats.passed++;
      else if(positive) stats.falseFail++;
      else if(s==='미충족') stats.caught++;
      else stats.falsePass++;
    }
  }
  return stats;
}
const sets={existing:rows.filter(r=>r.group!=='quasi'),trigger:rows.filter(r=>r.group==='trigger'),remaining:rows.filter(r=>r.group==='remaining'),quasi:rows.filter(r=>r.group==='quasi')};
const summary=Object.fromEntries(Object.entries(sets).map(([k,v])=>[k,{v5:summarize(v,'v5'),v6:summarize(v,'v6')}]));
await writeFile(new URL('comparison.json',import.meta.url),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary));
