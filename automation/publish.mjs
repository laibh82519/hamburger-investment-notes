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
    if(draft.mode==='ai' && (draft.sourceChangeId!==snapshot.changeId || draft.sourceRelease!==snapshot.releaseId)) return {state:'mismatch'};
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

export async function execute({raw,enabled,fetcher=fetchFeed,current=null,now=new Date()}={}) {
  if(!enabled) return {state:'disabled'};
  // Read source on every enabled check, including when no draft exists.
  let feed;
  try {feed=await fetcher(); inspect(feed);} catch {return {state:'source_failed'};}
  if(!raw) return {state:'no_draft'};
  if(Buffer.byteLength(raw,'utf8')>47000) return {state:'invalid'};
  try {
    const result=decide(JSON.parse(raw),feed,current,now);
    if(result.state==='approved') {
      const fresh=await fetcher();
      if(fresh.releaseId!==feed.releaseId) return {state:'waiting_cycle'};
      const checked=inspect(fresh,result.note.cycleDate,current);
      if(checked.releaseId!==result.note.sourceRelease || checked.changeId!==result.note.sourceChangeId || cycleFingerprint(checked)!==checked.changeId) return {state:'waiting_cycle'};
    }
    return result;
  } catch {return {state:'invalid'};}
}
async function main(){
  const current=JSON.parse(await readFile(new URL('../dist/confirmed.json',import.meta.url),'utf8'));
  const result=await execute({raw:process.env.PENDING_NOTE,enabled:process.env.PUBLICATION_ENABLED==='true',current});
  // Never log draft text, exceptions, remote response bodies or environment values.
  console.log('發布狀態：'+(reasons[result.state]||reasons.error));
  if(result.state==='approved') {
    await writeFile(new URL('../dist/confirmed.json',import.meta.url),JSON.stringify(result.note,null,2)+'\n');
    if(process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT,'changed=true\n',{flag:'a'});
  }
  if(['invalid','mismatch','uncertain','source_failed','error'].includes(result.state)) process.exitCode=1;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(()=>{console.error(reasons.error);process.exitCode=1;});
