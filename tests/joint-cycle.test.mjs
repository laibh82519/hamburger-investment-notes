import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inspect,gate,validateNote} from '../dist/check.mjs';
import {decide,execute,cycleFingerprint} from '../automation/publish.mjs';
const feed=JSON.parse(await readFile(new URL('./fixtures/journal-cycle.json',import.meta.url),'utf8'));
const snap=inspect(feed);
const draft={schemaVersion:1,confirmed:true,cycleDate:'2026-12-28',publishOn:'2026-12-29',previousRelease:'before',
  mode:'normal',summaryBy:'本人',summary:'合成測試小結',rows:snap.rows.map(r=>({...r,thought:'合成測試想法',review:'合成測試已確認複盤'}))};
const now=new Date('2026-12-29T07:00:00+08:00');
const clone=x=>structuredClone(x);
test('Python journal contract matches Node exact decimal event fingerprint',()=>assert.equal(cycleFingerprint(snap),snap.changeId));
test('Tuesday publishes Monday attribution with Tuesday publication date',()=>{
 const r=decide(draft,feed,null,now);assert.equal(r.state,'approved');assert.equal(r.note.cycleDate,'2026-12-28');assert.equal(r.note.publishedOn,'2026-12-29');assert.equal(r.note.rows.length,2);
});
test('old source version without cycle proof cannot publish',()=>{const f=clone(feed);delete f.trading;assert.equal(decide(draft,f,null,now).state,'unverified_cycle')});
test('a different cycle never substitutes for requested cycle',()=>assert.equal(decide({...draft,cycleDate:'2026-12-29'},feed,null,now).state,'waiting_cycle'));
test('source still being published safely waits',()=>{const f=clone(feed);f.trading.publishedAt='2026-12-29T06:59:00+08:00';assert.equal(decide(draft,f,null,now).state,'waiting_cycle')});
test('partial TW or US cycle is never accepted',()=>{const f=clone(feed);f.trading.latest.changes.pop();assert.equal(decide(draft,f,null,now).state,'invalid')});
test('exact full confirmed rows required, not just one market',()=>assert.equal(decide({...draft,rows:draft.rows.slice(0,1)},feed,null,now).state,'mismatch'));
test('source edits cannot retain an old change fingerprint',()=>{const f=clone(feed);f.trading.latest.changes[0].events[0].quantityChange='3';f.changes[0].events[0].quantityChange='3';f.trading.pendingCycles[0].changes[0].events[0].quantityChange='3';const d=clone(draft);d.rows[0].quantityChange='3';assert.equal(decide(d,f,null,now).state,'mismatch')});
test('late approved draft keeps original cycle across days',()=>{const r=decide(draft,feed,null,new Date('2026-12-30T07:00:00+08:00'));assert.equal(r.state,'approved');assert.equal(r.note.cycleDate,'2026-12-28');assert.equal(r.note.publishedOn,'2026-12-30')});
test('duplicate same cycle and changes is rejected even with different release',()=>{const n=decide(draft,feed,null,now).note;const f=clone(feed);f.releaseId='newer';f.trading.latest.sourceRelease='newer';assert.equal(decide(draft,f,n,now).state,'duplicate')});
test('future or rollback cycle cannot replace a published note',()=>{const n={cycleDate:'2026-12-29',sourceChangeId:'x',sourceRelease:'x',rows:[]};assert.equal(decide(draft,feed,n,now).state,'mismatch')});
test('empty and no confirmed draft never fabricate review',()=>{assert.equal(decide(null,feed,null,now).state,'no_draft');assert.equal(decide({...draft,confirmed:false},feed,null,now).state,'invalid');assert.equal(decide({...draft,rows:draft.rows.map(r=>({...r,review:''}))},feed,null,now).state,'invalid')});
test('normal and simple modes retain confirmed real review requirement',()=>assert.equal(decide({...draft,mode:'simple',rows:draft.rows.map(r=>({...r,thought:''}))},feed,null,now).state,'approved'));
test('final source read changing during publication waits without writing',async()=>{let calls=0;const r=await execute({enabled:true,raw:JSON.stringify(draft),now,fetcher:async()=>++calls===1?feed:{...feed,releaseId:'raced'}});assert.equal(r.state,'waiting_cycle');assert.equal(calls,2)});
test('no draft performs a single read and no publishing',async()=>{let calls=0;const r=await execute({enabled:true,now,fetcher:async()=>{calls++;return feed}});assert.equal(r.state,'no_draft');assert.equal(calls,1)});
test('source cycles never enter public note via unapproved extra private fields',()=>{const d={...draft,secret:'PRIVATE_JOINT_CANARY'};assert.ok(!JSON.stringify(decide(d,feed,null,now)).includes('PRIVATE_JOINT_CANARY'))});
test('requested header market date is removed and footer has Instagram',async()=>{
 const reader=await readFile('dist/reader.mjs','utf8');const html=await readFile('dist/index.html','utf8');assert.ok(!reader.includes("header.append(details)"));assert.match(html,/instagram\.com\/ark_hamburger_lai/);assert.match(html,/rel="noopener noreferrer"/);
});

test('a published earlier cycle cannot block the next queued cycle before journal republishes',()=>{
 const first=decide(draft,feed,null,now).note;
 const next=clone(feed);next.releaseId='second-release';
 const item=clone(feed.trading.latest);item.cycleDate='2026-12-29';item.sourceRelease=next.releaseId;item.completedAt='2026-12-29T21:00:00Z';
 for(const g of item.changes){g.from='2026-12-28';g.to='2026-12-29';}
 for(const m of item.markets){m.sessionDate=item.cycleDate;m.intervalFrom='2026-12-28';m.intervalTo=item.cycleDate;}
 const rows=item.changes.flatMap(g=>g.events.map(r=>({...r,market:g.market,from:g.from,to:g.to})));
 item.changeId=cycleFingerprint({cycleDate:item.cycleDate,rows});
 next.changes=item.changes;next.holdings.forEach(h=>h.asOf=item.cycleDate);
 next.trading={...next.trading,publishedAt:'2026-12-30T06:00:00+08:00',latest:item,pendingCycles:[clone(feed.trading.latest),item]};
 const d={...draft,cycleDate:item.cycleDate,publishOn:'2026-12-30',rows:rows.map(r=>({...r,thought:'合成想法',review:'已確認合成複盤'}))};
 const later=new Date('2026-12-30T07:00:00+08:00');
 assert.equal(inspect(next).releaseId,first.sourceRelease);
 assert.equal(decide(d,next,null,later).state,'waiting_cycle');
 const result=decide(d,next,first,later);assert.equal(result.state,'approved');
 assert.deepEqual(result.note.acknowledgedCycles.map(c=>c.cycleDate),['2026-12-28','2026-12-29']);
});

test('純 AI 無需本人確認，核對原始版本、指紋、空白想法及逐檔內容',async()=>{
 const ai={...draft,mode:'ai',summaryBy:'AI',sourceRelease:snap.releaseId,sourceChangeId:snap.changeId,
   rows:draft.rows.map(r=>({...r,thought:''}))};
 delete ai.confirmed;
 delete ai.previousRelease;
 const result=await execute({enabled:true,aiEnabled:true,proof:{verified:true,attempt:1,createdMs:now.getTime()-1000},aiRaw:JSON.stringify(ai),fetcher:async()=>feed,now});
 assert.equal(result.state,'approved');
 assert.ok(result.note.rows.every(r=>r.thought===''));
 assert.equal(decide(ai,feed,result.note,now).state,'duplicate');
 for(const patch of [{sourceRelease:'stale'},{sourceChangeId:'stale'},{summaryBy:'本人'},{rows:draft.rows},
   {rows:ai.rows.map(r=>({...r,review:''}))},{rows:ai.rows.slice(1)}])
   assert.notEqual(decide({...ai,...patch},feed,null,now).state,'approved');
});
