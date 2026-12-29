import {scheduledProof} from '../automation/slots.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inspect} from '../dist/check.mjs';
import {checkAI,execute,beforeCommit} from '../automation/publish.mjs';
const feed=JSON.parse(await readFile('tests/fixtures/journal-cycle.json','utf8'));
const s=inspect(feed);
const now=new Date('2026-12-29T07:00:00+08:00');
const proof={verified:true,attempt:1,createdMs:now.getTime()-1000};
const ai={schemaVersion:1,mode:'ai',summaryBy:'AI',summary:'合成摘要',cycleDate:s.cycleDate,
  sourceRelease:s.releaseId,sourceChangeId:s.changeId,publishOn:'2026-12-29',
  rows:s.rows.map(r=>({...r,review:'合成分析',thought:''}))};
const human={...ai,mode:'simple',summaryBy:'本人',confirmed:true,previousRelease:'old'};
const json=JSON.stringify;
const run=(options={})=>execute({now,enabled:true,aiEnabled:true,proof,aiRaw:json(ai),fetcher:async()=>feed,...options});

test('同期人工優先，未選 AI 不輸出；人工模式不依賴 AI 開關',async()=>{
  const raw=json(human);
  const result=await run({raw,aiRaw:json({...ai,summary:'PRIVATE_UNSELECTED'})});
  assert.equal(result.note.mode,'simple');
  assert.ok(!json(result).includes('PRIVATE_UNSELECTED'));
  assert.equal((await run({raw,aiEnabled:false,proof:null})).state,'approved');
  assert.equal((await run({raw:json(ai)})).state,'invalid');
});
test('人工保留、未確認、錯配、未知格式與超限皆不可被替代',async()=>{
  for(const raw of [json({cycleDate:s.cycleDate}),json({...human,confirmed:false}),
    json({...human,sourceRelease:'stale'}),json({...human,previousRelease:s.releaseId}),
    json({...human,secret:'PRIVATE_UNSELECTED'}),'bad','字'.repeat(16000)]){
    const r=await run({raw});
    assert.ok(!r.note && !json(r).includes('PRIVATE_UNSELECTED'));
  }
});
test('空槽與明確無關期別可選 AI；兩槽皆空停等',async()=>{
  for(const raw of ['', 'null',json({cycleDate:'2026-12-27'}),json({cycleDate:'2026-12-30'})])
    assert.equal((await run({raw})).note.mode,'ai');
  assert.equal((await run({aiRaw:''})).state,'no_draft');
});
test('開關預設關閉，排隊在截止前或跨日、重跑、無證明均拒絕',async()=>{
  for(const options of [{aiEnabled:undefined},{aiEnabled:false},{proof:null},
    {proof:{...proof,verified:false}},{proof:{...proof,attempt:2}},
    ...[900000,901000,86400000,-1].map(ms=>({proof:{...proof,createdMs:now.getTime()-ms}}))])
    assert.ok(!(await run(options)).note);
});
test('AI 欄位及 UTF-8 大小，禁止偽裝與私密欄位',async()=>{
  for(const patch of [{confirmed:true},{summaryBy:'本人'},{previousRelease:'old'},
    {summary:'字'.repeat(16000)},{summary:''},{sourceRelease:'other'},{sourceChangeId:'0'.repeat(64)},
    {rows:ai.rows.slice(1)},{rows:[ai.rows[0],ai.rows[0]]},
    ...[{thought:undefined},{thought:' '},{review:''},{name:'錯誤'},{private:'PRIVATE_UNSELECTED'},
      {market:'X'},{symbol:'UNKNOWN'},{quantityChange:'99'},{from:'2025-01-01'}]
      .map(p=>({rows:ai.rows.map(r=>({...r,...p}))}))]){
    assert.ok(!(await run({aiRaw:json({...ai,...patch})})).note);
  }
  assert.equal((await run()).lengthWarning,true);
});
test('來源競速、main 競爭與提交前重驗',async()=>{
  let calls=0;
  assert.equal((await run({checkMain:async()=>++calls===1})).state,'waiting_cycle');
  const {note}=await run();
  assert.equal(await beforeCommit(note,null,async()=>feed,async()=>true),true);
  assert.equal(await beforeCommit(note,null,async()=>feed,async()=>false),false);
  const moved=structuredClone(feed);
  moved.trading.publishedAt='2026-12-29T06:59:00+08:00';
  assert.equal(await beforeCommit(note,null,async()=>moved,async()=>true),false);
  assert.equal((await run({current:note})).state,'duplicate');
});
test('晚到人工稿無法覆寫同一期已核銷版本，延遲補發仍守早七點',async()=>{
  const {note}=await run();
  assert.equal((await run({current:note,raw:json(human)})).state,'duplicate');
  assert.equal((await run({raw:json(human),now:new Date('2026-12-30T06:59:00+08:00')})).state,'early');
});
test('沒有待核銷紀錄不以 latest 自動產文，亦不接受字串開關',async()=>{
  const empty=structuredClone(feed);
  empty.trading.pendingCycles=[];
  assert.equal((await run({fetcher:async()=>empty})).state,'waiting_cycle');
  assert.ok(!(await run({aiEnabled:'false'})).note);
});

test('唯讀驗收區分未提供、空槽、合格及錯配，不回傳草稿',()=>{
  assert.equal(checkAI('',feed,null,now),'slot_unavailable');
  assert.equal(checkAI('null',feed,null,now),'slot_empty');
  assert.equal(checkAI(json(ai),feed,null,now),'draft_valid');
  assert.equal(checkAI(json(human),feed,null,now),'invalid');
  assert.equal(checkAI(json({...ai,sourceRelease:'old'}),feed,null,now),'mismatch');
});

const env={GITHUB_REPOSITORY:'laibh82519/hamburger-investment-notes',GITHUB_REF:'refs/heads/main',
  GITHUB_EVENT_NAME:'schedule',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'123',GITHUB_SHA:'a'.repeat(40)};
const metadata={repository:{full_name:env.GITHUB_REPOSITORY},head_branch:'main',event:'schedule',
  id:123,run_attempt:1,head_sha:env.GITHUB_SHA,path:'.github/workflows/publish.yml',created_at:'2026-12-28T22:59:00Z'};
const mixed={...ai,rows:ai.rows.map((r,i)=>i?r:{...r,thought:'本人提供的合成想法',thoughtSource:'本人'})};

test('首跑排程核對後逐檔保留本人想法，公開結果無來源標記',async()=>{
  const proof=await scheduledProof(env,async(url,options)=>{
    assert.equal(url,'https://api.github.com/repos/'+env.GITHUB_REPOSITORY+'/actions/runs/123');
    assert.equal(options.credentials,'omit');
    return Response.json(metadata);
  });
  const aiRaw=json(mixed);
  assert.equal(checkAI(aiRaw,feed,null,now),'draft_valid');
  const {note}=await run({proof,aiRaw});
  assert.deepEqual(note.rows.map(r=>r.thought),['本人提供的合成想法','']);
  assert.ok(!json(note).includes('thoughtSource'));
  assert.ok(await beforeCommit(note,null,async()=>feed,async()=>true));
  assert.equal((await run({proof,aiRaw,current:note})).state,'duplicate');
  assert.equal((await run({proof,aiRaw,raw:json(human)})).note.mode,'simple');
});
test('未標記、空白、錯誤來源、超長文字或額外私密欄位均不放行',async()=>{
  for(const patch of [{thoughtSource:undefined},{thoughtSource:'AI'},{thought:' '},{thought:''},
    {thought:'字'.repeat(601)},{private:'PRIVATE_UNSELECTED'}]){
    const d=structuredClone(mixed);
    Object.assign(d.rows[0],patch);
    assert.equal((await run({aiRaw:json(d)})).state,'invalid');
  }
});
test('手動、重跑、錯誤工作流程、過早建立、API 失敗都不能自動放行',async()=>{
  const failed=async()=>{throw Error('PRIVATE_UNSELECTED')};
  const proofs=await Promise.all([
    scheduledProof({...env,GITHUB_EVENT_NAME:'workflow_dispatch'},async()=>Response.json(metadata)),
    scheduledProof({...env,GITHUB_RUN_ATTEMPT:'2'},async()=>Response.json(metadata)),
    scheduledProof(env,failed),scheduledProof(env,async()=>new Response(null,{status:403})),
    ...[{id:456},{event:'push'},{head_sha:'b'.repeat(40)},{path:'other'},{head_branch:'other'},
        {run_attempt:2},{repository:null},{created_at:'2026-12-28T22:45:00Z'},{created_at:null}]
      .map(p=>scheduledProof(env,async()=>Response.json({...metadata,...p})))]);
  for(const proof of proofs){
    assert.equal((await run({proof})).state,'unverified_snapshot');
    assert.equal((await run({proof,raw:json(human)})).note.mode,'simple');
  }
});
