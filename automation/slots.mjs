import {taipei,validateNote} from '../dist/check.mjs';

const common=['schemaVersion','mode','summaryBy','summary','publishOn','cycleDate','sourceRelease','sourceChangeId','rows'];
const rowKeys=['market','from','to','symbol','name','kind','quantityChange','thought','review'];
const aiRowKeys=[...rowKeys,'thoughtSource'];
const allowed=(value,keys)=>Object.keys(value).every(k=>keys.includes(k));
const validDay=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d).toISOString().slice(0,10)===d;

export function parseSlot(raw,ai=false){
  if(raw==null || raw==='') return null;
  if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>47000) throw Error('invalid');
  const d=JSON.parse(raw);
  if(d===null) return null;
  if(!validDay(d.cycleDate)) throw Error('invalid');
  if(!ai && allowed(d,['cycleDate'])) return d;
  if(!allowed(d,ai?common:[...common,'confirmed','previousRelease']) ||
     d.schemaVersion!==1 || !validDay(d.publishOn) ||
     (ai ? d.mode!=='ai' : !['normal','simple'].includes(d.mode) ||
       typeof d.confirmed!=='boolean' || typeof d.previousRelease!=='string' || !d.previousRelease.trim()) ||
     !Array.isArray(d.rows) || d.rows.some(r=>!allowed(r,ai?aiRowKeys:rowKeys)||!r.from))
    throw Error('invalid');
  if(ai || 'sourceRelease' in d || 'sourceChangeId' in d){
    if(typeof d.sourceRelease!=='string'||!d.sourceRelease.trim()||
       typeof d.sourceChangeId!=='string'||!/^[a-f0-9]{64}$/.test(d.sourceChangeId)) throw Error('invalid');
  }
  validateNote(d);
  return d;
}

// A first-attempt run created after cutoff cannot have queued before cutoff.
// This is a lower bound, not a Secret timestamp. Never trust a time in a draft.
export async function scheduledProof(env,fetcher=fetch){
  const repo='laibh82519/hamburger-investment-notes';
  const id=env.GITHUB_RUN_ID;
  if(env.GITHUB_REPOSITORY!==repo || env.GITHUB_REF!=='refs/heads/main' ||
     env.GITHUB_EVENT_NAME!=='schedule' || env.GITHUB_RUN_ATTEMPT!=='1' ||
     !/^\d+$/.test(id) || !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA)) return null;
  try {
    const response=await fetcher('https://api.github.com/repos/'+repo+'/actions/runs/'+id,
      {redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(9000)});
    if(!response.ok) return null;
    const run=await response.json();
    if(String(run.id)!==id || run.run_attempt!==1 || run.event!=='schedule' ||
       run.path!=='.github/workflows/publish.yml' || run.head_branch!=='main' ||
       run.head_sha!==env.GITHUB_SHA || run.repository?.full_name!==repo ||
       !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(run.created_at)) return null;
    return {verified:true,attempt:1,createdMs:Date.parse(run.created_at)};
  } catch {return null;}
}

function eligible(proof,now){
  if(proof?.verified!==true || proof.attempt!==1 || !Number.isFinite(proof.createdMs)) return false;
  const cutoff=Date.parse(taipei(now).slice(0,10)+'T06:45:00+08:00');
  return proof.createdMs>cutoff && proof.createdMs<=now.getTime();
}

export function selectSlot({raw,aiRaw,aiEnabled=false,proof,now},snapshot){
  const owner=parseSlot(raw);
  if(owner && owner.cycleDate===snapshot.cycleDate){
    if(!owner.mode) return {state:'hold'};
    return {draft:owner};
  }
  if(aiEnabled!==true || !aiRaw) return {state:owner?'waiting_cycle':'no_draft'};
  if(!eligible(proof,now)) return {state:'unverified_snapshot'};
  const ai=parseSlot(aiRaw,true);
  return ai?{draft:ai}:{state:'no_draft'};
}

// Editorial guidance only. Hard limits and nonempty text are enforced by validateNote.
export function outsideGuide(d){
  const length=s=>Array.from(s.trim()).length;
  return length(d.summary)<100 || length(d.summary)>150 ||
    d.rows.some(r=>length(r.review)<50 || length(r.review)>100);
}
