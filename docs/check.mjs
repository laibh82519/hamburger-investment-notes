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
export function inspect(feed) {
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
const key = row => JSON.stringify([row.market,row.to,row.symbol,row.name,row.kind,row.quantityChange]);
export function match(note,snapshot) {
  if(snapshot.state!=='ready') return snapshot.state;
  if(!note) return 'waiting';
  if(note.rows.length!==snapshot.rows.length) return 'mismatch';
  const actual=new Set(snapshot.rows.map(key));
  return note.rows.every(row=>actual.delete(key(row)) && (!row.from || snapshot.groups.find(g=>g.market===row.market)?.from===row.from)) && !actual.size ? 'match':'mismatch';
}
export function validateNote(input) {
  const {mode,summaryBy,rows}=input;
  required(['normal','simple'].includes(mode) && ['本人','AI'].includes(summaryBy));
  required(mode!=='simple'||summaryBy==='本人');
  required(Array.isArray(rows)&&rows.length>0 && rows.length<=300);
  const seen=new Set(), dates=new Map();
  const clean=rows.map(row=>{
    const {market,to}=row;
    required(['TW','US'].includes(market) && (!dates.has(market)||dates.get(market)===to));
    dates.set(market,day(to));
    const r={market,to,...normalize(row),review:text(row.review)};
    required(!seen.has(market+':'+r.symbol)); seen.add(market+':'+r.symbol);
    if(row.from!==undefined) {r.from=day(row.from); required(r.from<=to);}
    if(mode==='simple') required(!row.thought?.trim());
    r.thought=mode==='simple' ? '' : text(row.thought);
    return r;
  });
  return {mode,summaryBy,summary:text(input.summary),rows:clean};
}
export function gate(draft,feed,now) {
  const note=validateNote(draft);
  const date=day(draft.publishOn);
  const t=taipei(now);
  if(t.slice(0,10)>date) return {state:'expired'};
  if(t<date+'T07:00') return {state:'early'};
  const snapshot=inspect(feed);
  if(snapshot.state!=='ready') return {state:snapshot.state};
  if(snapshot.releaseId===text(draft.previousRelease,100)) return {state:'old'};
  if(note.rows.some(row=>row.to>date)) return {state:'mismatch'};
  const state=match(note,snapshot);
  if (state!=='match') return {state};
  for (const row of note.rows) row.from=snapshot.groups.find(g=>g.market===row.market).from;
  return {state:'approved',note,sourceRelease:snapshot.releaseId};
}
export async function fetchFeed(fetcher=fetch) {
  const response=await fetcher(sourceURL,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!response.ok) throw new Error('來源暫時無法讀取');
  return response.json();
}
