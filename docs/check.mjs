// Shared by the public reader and the offline publication check. No writing or scheduling.
export const sourceURL = 'https://laibh82519.github.io/hamburger-retirement-journal/data/live.json';
const required = value => { if (!value) throw new Error('資料格式或內容不完整'); };
const text = (value, max=600) => {
  required(typeof value === 'string' && value.trim() && value.length <= max);
  return value.trim();
};
const day = value => {
  required(typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    new Date(value).toISOString().slice(0,10) === value);
  return value;
};
export const taipei = now => new Date(now.getTime() + 28800000).toISOString().slice(0,16);
const directions = {新建倉:1, 加碼:1, 減碼:-1, 清倉:-1};
function normalize(row) {
  const symbol = text(row.symbol,32).toUpperCase();
  const name = text(row.name,150);
  const kind = row.kind;
  const raw = text(row.quantityChange,48);
  required(/^[+-]?\d+(?:\.\d+)?$/.test(raw));
  const [whole,frac=''] = raw.replace(/^[+-]/,'').split('.');
  const quantity = whole.replace(/^0+(?=\d)/,'') + (frac.replace(/0+$/,'') ? '.'+frac.replace(/0+$/,'') : '');
  const sign = raw.startsWith('-') ? -1 : 1;
  required(quantity !== '0' && Object.hasOwn(directions,kind) && sign === directions[kind]);
  return {symbol,name,kind,quantityChange:(sign<0?'-':'')+quantity};
}
function inspectLegacy(feed) {
  required(feed?.version === 1 && Array.isArray(feed.changes) && feed.changes.length>0 && feed.changes.length<=2);
  const releaseId=text(feed.releaseId,100);
  const seen=new Set(), rows=[], groups=[];
  for (const group of feed.changes) {
    const {market,from,to,status,events} = group;
    required(['TW','US'].includes(market) && !seen.has(market) && Array.isArray(events));
    seen.add(market);
    day(to);
    if(status==='baseline') return {state:'baseline'};
    required(status==='compared' && day(from)<=to);
    const symbols = new Set();
    for(const event of events) {
      if(!event.symbol || !event.quantityChange || event.kind==='待確認異動') return {state:'uncertain'};
      const row=normalize(event);
      required(!symbols.has(row.symbol));
      symbols.add(row.symbol);
      rows.push({market,from,to,...row});
    }
    groups.push({market,from,to});
  }
  return {state:rows.length?'ready':'empty',releaseId,groups,rows};
}
export function inspect(feed, cycleDate=null, current=null) {
  if(!feed?.trading) return {...inspectLegacy(feed),verifiedCycle:false};
  const t=feed.trading;
  required(feed.version===1 && t.schemaVersion===1 && Array.isArray(t.pendingCycles));
  required(Number.isFinite(Date.parse(t.publishedAt)));
  const latest=t.latest;
  required(JSON.stringify(latest?.changes)===JSON.stringify(feed.changes));
  required(latest?.sourceRelease===feed.releaseId && latest.complete===true && latest.changes?.length===2 && latest.markets?.length===2);
  required(new Set(latest.changes.map(g=>g.market)).size===2 && latest.changes.every(g=>['TW','US'].includes(g.market)));
  required(Array.isArray(feed.holdings) && feed.holdings.length===2 && new Set(feed.holdings.map(h=>h.market)).size===2);
  required(latest.changes.every(g=>feed.holdings.some(h=>h.market===g.market && h.asOf===g.to)));
  const ids=t.pendingCycles.map(c=>day(c.cycleDate));
  required(ids.every((d,i)=>i===0||ids[i-1]<d));
  const receipts=Array.isArray(current?.acknowledgedCycles)?current.acknowledgedCycles:[];
  const done=c=>current?.cycleDate===c.cycleDate&&current?.sourceChangeId===c.changeId || receipts.some(r=>r.cycleDate===c.cycleDate&&r.changeId===c.changeId);
  const selected=t.pendingCycles.find(c=>!done(c))||latest;
  required(day(selected.cycleDate)<=day(latest.cycleDate));
  if(selected.cycleDate===latest.cycleDate)
    required(selected.sourceRelease===latest.sourceRelease && selected.changeId===latest.changeId &&
      JSON.stringify(selected.changes)===JSON.stringify(latest.changes));
  if(cycleDate && selected.cycleDate!==cycleDate) return {state:'waiting_cycle',verifiedCycle:true};
  required(selected.complete===true && /^[a-f0-9]{64}$/.test(selected.changeId) && Number.isFinite(Date.parse(selected.completedAt)));
  day(selected.cycleDate);
  required(Array.isArray(selected.markets) && selected.markets.length===2 && Array.isArray(selected.changes) && selected.changes.length===2);
  const seen=new Set();
  for(const m of selected.markets) {
    required(['TW','US'].includes(m.market)&&!seen.has(m.market));seen.add(m.market);
    const g=selected.changes.find(g=>g.market===m.market);
    required(g && g.from===m.intervalFrom && g.to===m.intervalTo && m.snapshotDate===null && typeof m.isOpen==='boolean');
    if(m.isOpen) required(m.sessionDate===selected.cycleDate && g.to===selected.cycleDate && ['baseline','compared'].includes(g.status) && m.dateBasis==='owner-labelled-cycle');
    else required(m.sessionDate===null && g.status==='closed' && !g.events.length && m.dateBasis==='last-valid-closed-market');
  }
  const comparable=selected.changes.filter(g=>g.status!=='closed');
  if(!comparable.length) return {state:'empty',verifiedCycle:true};
  const snapshot=inspectLegacy({...feed,releaseId:selected.sourceRelease,changes:comparable});
  return {...snapshot,verifiedCycle:true,complete:true,cycleDate:selected.cycleDate,changeId:selected.changeId,
    publishedAt:t.publishedAt,completedAt:selected.completedAt,markets:selected.markets.map(({market,sessionDate,isOpen,snapshotDate,intervalFrom,intervalTo,dateBasis})=>
      ({market,sessionDate,isOpen,snapshotDate,intervalFrom,intervalTo,dateBasis})),
    groups:selected.changes.map(({market,from,to})=>({market,from,to}))};
}

const key = row => JSON.stringify([row.market,row.to,row.symbol,row.name,row.kind,row.quantityChange]);
export function match(note,snapshot) {
  if(snapshot.state!=='ready') return snapshot.state;
  if(note?.cycleDate && note.cycleDate!==snapshot.cycleDate) return 'mismatch';
  if(!note) return 'waiting';
  if(note.rows.length!==snapshot.rows.length) return 'mismatch';
  const actual=new Set(snapshot.rows.map(key));
  return note.rows.every(row=>actual.delete(key(row)) && (!row.from || snapshot.groups.find(g=>g.market===row.market)?.from===row.from)) && !actual.size ? 'match':'mismatch';
}
export function validateNote(input) {
  const {mode,summaryBy,rows}=input;
  required(['normal','simple','ai'].includes(mode) && ['本人','AI'].includes(summaryBy));
  required(mode!=='simple'||summaryBy==='本人');
  required(mode!=='ai'||summaryBy==='AI');
  required(Array.isArray(rows)&&rows.length>0 && rows.length<=300);
  const seen=new Set(), dates=new Map();
  const clean=rows.map(row=>{
    const {market,to}=row;
    required(['TW','US'].includes(market) && (!dates.has(market)||dates.get(market)===to));
    dates.set(market,day(to));
    const r={market,to,...normalize(row),review:text(row.review)};
    required(!seen.has(market+':'+r.symbol)); seen.add(market+':'+r.symbol);
    if(row.from!==undefined) {r.from=day(row.from); required(r.from<=to);}
    if(mode==='ai' && input.schemaVersion===1) {
      // Only the private draft carries the per-symbol attribution marker.
      required(row.thought==='' ? !Object.hasOwn(row,'thoughtSource') : row.thoughtSource==='本人');
    }
    if(mode==='simple') required(!row.thought?.trim());
    r.thought=mode==='simple' || (mode==='ai' && row.thought==='') ? '' : text(row.thought);
    return r;
  });
  return {mode,summaryBy,summary:text(input.summary),rows:clean,...(input.cycleDate?{cycleDate:day(input.cycleDate)}:{})};
}
export function gate(draft,feed,now,current=null) {
  const note=validateNote(draft);
  const date=day(draft.publishOn);
  const t=taipei(now);
  if(!feed?.trading && t.slice(0,10)>date) return {state:'expired'};
  if(t.slice(11)<'07:00' || t<date+'T07:00') return {state:'early'};
  const snapshot=inspect(feed, draft.cycleDate, current);
  if(feed?.trading) {
    if(!draft.cycleDate) return {state:'invalid'};
    if(snapshot.cycleDate && (snapshot.cycleDate>=t.slice(0,10) || Date.parse(snapshot.completedAt)>now.getTime() || Date.parse(snapshot.publishedAt)>now.getTime())) return {state:'waiting_cycle'};
    if(snapshot.publishedAt && now.getTime()-Date.parse(snapshot.publishedAt)<300000) return {state:'waiting_cycle'};
  }
  if(snapshot.state!=='ready') return {state:snapshot.state};
  if(!feed?.trading && snapshot.releaseId===text(draft.previousRelease,100)) return {state:'old'};
  if(note.rows.some(row=>row.to>date)) return {state:'mismatch'};
  const state=match(note,snapshot);
  if (state!=='match') return {state};
  for (const row of note.rows) row.from=snapshot.groups.find(g=>g.market===row.market).from;
  return {state:'approved',note:{...note,...(snapshot.verifiedCycle?{cycleDate:snapshot.cycleDate,sourceChangeId:snapshot.changeId}:{})},sourceRelease:snapshot.releaseId};
}
export async function fetchFeed(fetcher=fetch) {
  const response=await fetcher(sourceURL+'?read='+Date.now(),{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!response.ok) throw new Error('來源暫時無法讀取');
  return response.json();
}
