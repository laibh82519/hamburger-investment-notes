import {execFileSync} from 'node:child_process';
import {parseSlot,selectSlot,outsideGuide} from './slots.mjs';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {gate,inspect,validateNote,match,taipei,fetchFeed} from '../dist/check.mjs';

export const reasons={waiting_cycle:'來源交易週期尚未完整或尚未穩定，等待備援檢查',unverified_cycle:'來源尚無可驗證交易週期，不使用舊版發布',disabled:'自動發布尚未啟用',no_draft:'沒有已確認草稿，保留正式內容',invalid:'草稿格式、確認狀態或必要欄位不完整',early:'尚未到台灣 07:00',expired:'草稿已過期，不會配對下一日',old:'來源尚未出現新版本',empty:'無持股淨變動',baseline:'僅首次庫存',uncertain:'異動待確認或缺股票代號',mismatch:'市場、名稱、日期、區間、代號、類型或股數不一致',duplicate:'已發布相同版本或淨變動',source_failed:'來源讀取失敗，保留上一份正式內容',approved:'核對通過',error:'未完成，保留正式內容'};
const fingerprint=r=>JSON.stringify([r.market,r.from,r.to,r.symbol,r.kind,r.quantityChange]);
export function cycleFingerprint(snapshot) {
  const rows=snapshot.rows.map(r=>[r.market,r.from,r.to,r.symbol,r.name,r.kind,r.quantityChange]);
  rows.sort((a,b)=>Buffer.compare(Buffer.from(JSON.stringify(a)),Buffer.from(JSON.stringify(b))));
  return createHash('sha256').update(JSON.stringify([snapshot.cycleDate,rows])).digest('hex');
}
export function decide(draft,feed,current,now=new Date()) {
  if(!draft) return {state:'no_draft'};
  try {
    if(draft.schemaVersion!==1 || (draft.mode!=='ai' && draft.confirmed!==true)) return {state:'invalid'};
    const note=validateNote(draft);
    if(!feed?.trading || !draft.cycleDate) return {state:'unverified_cycle'};
    if(!Array.isArray(feed.holdings)||feed.holdings.length!==2 || !feed.trading.latest.changes.every(g=>feed.holdings.some(h=>h.market===g.market && h.asOf===g.to))) return {state:'mismatch'};
    if(note.rows.some(r=>!r.from || r.to>draft.publishOn)) return {state:'invalid'};
    const result=gate(draft,feed,now,current);
    if(result.state!=='approved') return {state:result.state};
    const snapshot=inspect(feed,draft.cycleDate,current);
    if(cycleFingerprint(snapshot)!==snapshot.changeId) return {state:'mismatch'};
    if((draft.mode==='ai' || 'sourceRelease' in draft || 'sourceChangeId' in draft) && (draft.sourceChangeId!==snapshot.changeId || draft.sourceRelease!==snapshot.releaseId)) return {state:'mismatch'};
    if(note.rows.some(r=>!snapshot.rows.some(s=>fingerprint(s)===fingerprint(r)&&s.name===r.name))) return {state:'mismatch'};
    if(current) {
      // Only the current public release is retained. No private ledger or article archive.
      if(current.sourceRelease===snapshot.releaseId) return {state:'duplicate'};
      if(current.cycleDate) {
        if(draft.mode==='ai' && current.cycleDate===snapshot.cycleDate) return {state:'duplicate'};
        if(current.cycleDate>snapshot.cycleDate) return {state:'mismatch'};
        if(current.cycleDate===snapshot.cycleDate && current.sourceChangeId===snapshot.changeId) return {state:'duplicate'};
      } else if(current.rows.some(r=>r.to>=snapshot.cycleDate)) return {state:'mismatch'};
    }
    const receipts=Array.isArray(current?.acknowledgedCycles)?current.acknowledgedCycles.filter(r=>/^\d{4}-\d\d-\d\d$/.test(r.cycleDate)&&/^[a-f0-9]{64}$/.test(r.changeId)):[];
    if(current?.cycleDate && current?.sourceChangeId) receipts.push({cycleDate:current.cycleDate,changeId:current.sourceChangeId});
    receipts.push({cycleDate:snapshot.cycleDate,changeId:snapshot.changeId});
    const acknowledgedCycles=[...new Map(receipts.map(r=>[r.cycleDate+':'+r.changeId,r])).values()].filter(r=>feed.trading.pendingCycles.some(c=>c.cycleDate===r.cycleDate && c.changeId===r.changeId));
    return {state:'approved',note:{...result.note,acknowledgedCycles,sourceRelease:result.sourceRelease,publishedOn:taipei(now).slice(0,10),sourceSnapshot:snapshot}};
  } catch {return {state:'invalid'};}
}

// Keep the checkout pinned. A newer remote HEAD requires a fresh run, never a rebase.
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',timeout:12000,stdio:['ignore','pipe','ignore']});
async function mainMatches(current){
  const head=git('rev-parse','HEAD').trim();
  if(git('ls-remote','origin','refs/heads/main').split('\t')[0]!==head) return false;
  return ['dist','docs'].every(dir=>JSON.stringify(JSON.parse(git('show',head+':'+dir+'/confirmed.json')))===JSON.stringify(current));
}

export async function execute({enabled,fetcher=fetchFeed,current=null,now=new Date(),
  checkMain=async()=>true,...slots}={}){
  if(!enabled) return {state:'disabled'};
  let feed,snapshot;
  try {
    if(!await checkMain(current)) return {state:'waiting_cycle'};
    feed=await fetcher();
    snapshot=inspect(feed,null,current);
  } catch {return {state:'source_failed'};}
  if(!snapshot.verifiedCycle) return {state:'unverified_cycle'};
  if(snapshot.state!=='ready') return {state:snapshot.state};
  let choice;
  try {
    if(slots.ownerOnce===true){
      const owner=parseSlot(slots.raw);
      if(owner?.cycleDate===snapshot.cycleDate) return {state:'hold'};
      if(current!==null || slots.aiEnabled || snapshot.cycleDate!=='2026-12-28' ||
        snapshot.releaseId!=='17725e7cac9141359e8ea5df6e7a014b' ||
        snapshot.changeId!=='522e92f7ed82e24db2539c646082e761b98546ce20462e8ac9fdfd4b37c2268b' ||
        checkAI(slots.aiRaw,feed,current,now)!=='draft_valid') return {state:'mismatch'};
      choice={draft:parseSlot(slots.aiRaw,true)};
    } else choice=selectSlot({...slots,now},snapshot);
  } catch {return {state:'invalid'};}
  if(!choice.draft) return choice;
  const draft=choice.draft;
  if(draft.mode==='ai' && !feed.trading.pendingCycles.some(c=>
    c.cycleDate===snapshot.cycleDate && c.changeId===snapshot.changeId)) return {state:'waiting_cycle'};
  const result=decide(draft,feed,current,now);
  if(result.state!=='approved') return result;
  if(draft.mode!=='ai'){
    if(draft.previousRelease===snapshot.releaseId ||
       (current?.sourceRelease && draft.previousRelease!==current.sourceRelease) ||
       (current?.cycleDate===snapshot.cycleDate && !draft.sourceChangeId)) return {state:'mismatch'};
  }
  try {
    const fresh=await fetcher();
    if(JSON.stringify(fresh)!==JSON.stringify(feed) ||
       decide(draft,fresh,current,now).state!=='approved' ||
       !await checkMain(current)) return {state:'waiting_cycle'};
  } catch {return {state:'source_failed'};}
  if(draft.mode==='ai' && outsideGuide(draft)) result.lengthWarning=true;
  return result;
}

export async function beforeCommit(note,current,fetcher=fetchFeed,checkMain=mainMatches){
  const feed=await fetcher();
  const snapshot=inspect(feed,note.cycleDate,current);
  return snapshot.state==='ready' && snapshot.verifiedCycle &&
    snapshot.releaseId===note.sourceRelease && cycleFingerprint(snapshot)===note.sourceChangeId &&
    JSON.stringify(snapshot)===JSON.stringify(note.sourceSnapshot) &&
    match(validateNote(note),snapshot)==='match' && await checkMain(current);
}

// Validation only. Never return a draft, publication approval or workflow output.
export function checkAI(raw,feed,current,now=new Date()){
  if(!raw) return 'slot_unavailable';
  try {
    const draft=parseSlot(raw,true);
    if(!draft) return 'slot_empty';
    if(!feed?.trading?.pendingCycles?.some(c=>c.cycleDate===draft.cycleDate &&
      c.changeId===draft.sourceChangeId && c.sourceRelease===draft.sourceRelease)) return 'mismatch';
    const {state}=decide(draft,feed,current,now);
    return state==='approved'?'draft_valid':state;
  } catch {return 'invalid';}
}

async function main(){
  if(process.argv[2]==='--recheck'){
    const old=JSON.parse(git('show','HEAD:dist/confirmed.json'));
    const staged=git('show',':dist/confirmed.json');
    if(staged!==git('show',':docs/confirmed.json') || !await beforeCommit(JSON.parse(staged),old))
      throw Error('waiting_cycle');
    return;
  }
  const current=JSON.parse(await readFile(new URL('../dist/confirmed.json',import.meta.url),'utf8'));
  const {PENDING_NOTE:raw,PENDING_NOTE_AI:aiRaw}=process.env;
  delete process.env.PENDING_NOTE;
  delete process.env.PENDING_NOTE_AI;
  // No production proof provider yet. Never infer freshness from runner time.
  const pages=await fetch('https://laibh82519.github.io/hamburger-investment-notes/confirmed.json',
    {cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)}).then(r=>r.ok?r.json():undefined).catch(()=>undefined);
  if(process.argv[2]==='--check-ai'){
    if(process.env.AI_PUBLICATION_ENABLED==='true'){
      console.log('ai_enabled');
      process.exitCode=1;
      return;
    }
    console.log('ai_disabled');
    const state=JSON.stringify(pages)===JSON.stringify(current)
      ? checkAI(aiRaw,await fetchFeed(),current) : 'waiting_pages';
    console.log(state);
    if(!['draft_valid','slot_empty'].includes(state)) process.exitCode=1;
    return;
  }
  if(JSON.stringify(pages)!==JSON.stringify(current)){
    console.log('waiting_pages');
    return; // The existing repair step requests a build without advancing the note.
  }
  const result=await execute({raw,aiRaw,ownerOnce:process.env.OWNER_ONCE==='true',aiEnabled:process.env.AI_PUBLICATION_ENABLED==='true',
    enabled:process.env.PUBLICATION_ENABLED==='true',current,checkMain:mainMatches});
  console.log(result.state);
  if(result.lengthWarning) console.log('length_warning');
  if(result.state==='approved') {
    await writeFile(new URL('../dist/confirmed.json',import.meta.url),JSON.stringify(result.note,null,2)+'\n');
    if(process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT,'changed=true\n',{flag:'a'});
  }
  if(['invalid','mismatch','uncertain','source_failed','error'].includes(result.state)) process.exitCode=1;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(()=>{console.error('error');process.exitCode=1;});
