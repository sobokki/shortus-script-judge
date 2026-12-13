import {readFile} from 'node:fs/promises';
const get=async name=>JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'));
const ref=await get('./slot-reference.json');
const reviews=await get('./source-review.json');
const main=(await get('./results.json')).results;
const extra=(await get('./extra-results.json')).results;
const count=()=>({matches:0,total:0});
const add=(counter,match)=>{counter.total++; if(match)counter.matches++;};
const genre=count(), answer=count(),comparison=count(),afterCorrectAnswer=count(),excluded=count();
const perSlot={};
const differences=[];
const inputStatuses=['있음','없음','의미 바뀜'];
function observed(row,slot){
  if(slot.state==='원문 근거 부족') return row.unsupportedClaims?.some(v=>v.slotId===slot.id)?'원문 근거 부족·대본 단정':slot.state;
  if(slot.state==='해당 없음') return slot.state;
  const answers=row.items.filter(a=>a.slotId===slot.id);
  if(!answers.length) return null;
  for(const state of ['의미 바뀜','없음'])if(answers.some(a=>a.status===state))return state;
  return answers.every(a=>a.status==='있음')?'있음':null;
}
function oneGroup(rows){
  const sources=new Set(), groupGenre=count(),groupAnswer=count(),groupCompare=count(),groupIsolated=count();
  for(const c of rows){
    if(c.runs.length!==3) throw Error("측정 미완료 "+c.id);
    const {sourceKey:key,slots}=ref.scripts[c.id];
    const gold=ref.sources[key];
    const review=reviews[key];
    if(!review)throw Error('원문 검토 누락 '+key);
    if(!sources.has(key)){
      sources.add(key);
      add(genre,review.genreMatches);add(groupGenre,review.genreMatches);
      if(review.genreMatches)for(const slotId of Object.keys(gold.slots)){
        const item=review.slots[slotId];
        if(typeof item?.match!=='boolean')throw Error('칸 검토 누락 '+key+'/'+slotId);
        add(answer,item.match);add(groupAnswer,item.match);
      }
    }
    for(const run of c.runs){
      for(const [id,expected] of Object.entries(slots)){
        const row=run.row, slot=row.slots?.find(s=>s.id===id);
        if(!row.status || !review.genreMatches || !slot){excluded.total++;continue;}
        const actual=observed(row,slot);
        const match=actual===expected;
        const k=gold.genre+'/'+id;
        const part=perSlot[k]??=(count());
        add(part,match);add(comparison,match);add(groupCompare,match);
        if(review.slots[id].match && inputStatuses.includes(expected)){
          add(afterCorrectAnswer,match);add(groupIsolated,match);
        }
        if(!match)differences.push({id:c.id,round:run.round,slot:id,expected,actual,sourceMatches:review.slots[id].match});
      }
    }
  }
  return {genre:groupGenre,sourceAnswers:groupAnswer,scriptStatuses:groupCompare,scriptStatusesAfterCorrectAnswer:groupIsolated};
}
const mainGroup=oneGroup(main),extraGroup=oneGroup(extra);
console.log(JSON.stringify({main:mainGroup,extra:extraGroup,total:{genre,answer,comparison,afterCorrectAnswer,excludedSlotRuns:excluded.total},perSlot,differences},null,2));
