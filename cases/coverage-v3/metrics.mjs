import {readFile} from 'node:fs/promises';
const load = async rel => JSON.parse(await readFile(new URL(rel,import.meta.url),'utf8'));
const {cases} = await load('./fixtures.json');
const legacy = await load('../coverage-checklist/D043-reused.json');
const current = await load('./results.json');
const groups = [
  ['전체', cases], ['계기 사례', cases.filter(c => c.trigger)], ['계기 제외', cases.filter(c => !c.trigger)],
];
const statuses = ['충족','미충족','검토 필요'];
for (const [name, rows] of groups) {
  for (const [method, data] of [['D043',legacy],['v3',current]]) {
    let labeled=0, definite=0, correct=0, review=0, nulls=0, falsePass=0, falseFail=0, stable=0, labeledStable=0;
    for (const c of rows) {
      const runs = data.results.find(r => r.id === c.id)?.runs ?? [];
      const same = runs.length === 3 && statuses.includes(runs[0].row.status) && runs.every(r => r.row.status === runs[0].row.status);
      if (same) stable++;
      if (!c.expected.coverage) continue;
      labeled++;
      if (same) labeledStable++;
      if (runs.length !== 3) throw Error('불완전한 측정 '+c.id);
      for (const r of runs) {
        const s = r.row.status;
        if (s === '검토 필요') review++;
        else if (['충족','미충족'].includes(s)) {
          definite++;
          if (s === c.expected.coverage) correct++;
          else if (s === '충족') falsePass++;
          else falseFail++;
        } else nulls++;
      }
    }
    console.log(JSON.stringify({name,method,total:labeled*3,correct,definite,review,falsePass,falseFail,nulls,stable,n:rows.length,labeledStable,labeled}));
  }
}
