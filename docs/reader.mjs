import {inspect,match,validateNote,fetchFeed} from './check.mjs';
const el=(tag,value='',className='')=>{
  const node=document.createElement(tag);
  node.className=className;
  node.textContent=value;
  return node;
};
const labels={TW:'台股',US:'美股'};
const messages={
  empty:'這次庫存比對沒有股數變動，暫無新複盤。',
  waiting:'這次操作的想法與複盤尚未確認。',
  mismatch:'最新持股變化與已確認的筆記不同，本次複盤尚未更新。',
  baseline:'目前只有首次庫存紀錄，尚無前次資料可供比較。',
  uncertain:'有持股異動需要確認，暫不配對複盤。',
  failed:'暫時無法核對慢慢自由的資料，請稍後重新整理。'
};
const period=g=>labels[g.market]+' '+(g.from===g.to?g.to:g.from+' 至 '+g.to);
export function render(snapshot,confirmed) {
  const state=match(confirmed,snapshot);
  const header=el('header','','heading');
  header.append(el('h2','今日操作'));
  const details=el('div','','details');
  if(snapshot.groups) for (const group of snapshot.groups) details.append(el('span',period(group)));
  header.append(details);
  const elements=[header];
  const note=state==='match'?confirmed:null;
  if (!note) elements.push(el('p',messages[state],'message'));
  if(snapshot.state==='ready') for (const row of snapshot.rows) {
    const trade=el('section','','trade');
    const title=el('h3');
    title.append(el('span',row.symbol,'code'),document.createTextNode(' '+row.name),
      el('span',row.kind+' '+row.quantityChange.replace(/^-/,'')+' 股','action '+(row.quantityChange.startsWith('-')?'reduce':'add')));
    trade.append(title);
    if(note) {
      const comment=note.rows.find(item=>item.market===row.market && item.symbol===row.symbol);
      const list=el('dl');
      for(const [label,body] of [['我的想法',comment.thought],['AI 複盤',comment.review]]){
        const field=el('div');
        const desc=el('dd',body);
        if(!body) desc.setAttribute('aria-label','未提供');
        field.append(el('dt',label),desc);
        list.append(field);
      }
      trade.append(list);
    }
    elements.push(trade);
  }
  if(note){
    const summary=el('section','','summary');
    const title=el('h2','今日投資小結');
    title.append(el('span',note.summaryBy,'author'));
    summary.append(title,el('p',note.summary));
    elements.push(summary);
  }
  if(snapshot.groups) elements.push(el('p','依兩次庫存的股數差異整理，並非逐筆成交明細。','source-note'));
  return elements;
}
async function loadPage(){
  const entry=document.querySelector('.entry');
  try {
    const [feedResult,confirmed]=await Promise.all([fetchFeed().then(value=>({value}),()=>({failed:true})),fetch('./confirmed.json',{cache:'no-store'}).then(r=>{
      if(!r.ok) throw Error();
      return r.json();
    })]);
    const note=confirmed?validateNote(confirmed):null;
    let snapshot;
    try {snapshot=feedResult.failed?{state:'failed'}:inspect(feedResult.value);} catch {snapshot={state:'failed'};}
    if(note && confirmed.sourceSnapshot && match(note,snapshot)!=='match' && match(note,confirmed.sourceSnapshot)==='match') {
      entry.replaceChildren(el('p','目前顯示上一份正式複盤；最新來源尚未完成核對。','message'),...render(confirmed.sourceSnapshot,note));
    } else entry.replaceChildren(...render(snapshot,note));
  } catch {
    entry.replaceChildren(...render({state:'failed'},null));
  }
  entry.setAttribute('aria-busy','false');
}
if(typeof document!=='undefined') loadPage();
