// Owner-operated, offline staging. Run manually; never writes a schedule, a remote or the source site.
import {readFile,writeFile,mkdir,rename,unlink,realpath} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {fetchFeed,validateNote,taipei} from '../dist/check.mjs';
import {decide} from '../automation/publish.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const dir=join(homedir(),'.hamburger-private');
const pending=join(dir,'pending.json');
const output=join(root,'dist','confirmed.json');
const read=async path=>JSON.parse(await readFile(path,'utf8'));
async function replace(path,data) {
  await writeFile(path+'.tmp',JSON.stringify(data,null,2),{mode:0o600,flag:'wx'});
  await rename(path+'.tmp',path);
}
async function run(){
  const command=process.argv[2];
  if(!['stage','check','release'].includes(command)) throw Error('使用 stage、check 或 release');
  await mkdir(dir,{mode:0o700,recursive:true});
  if(!(relative(root,await realpath(dir)).startsWith('..'+ '/'))) throw Error('草稿區必須在站外');
  if(command==='stage'){
    const draft=JSON.parse(await new Promise((resolve,reject)=>{
      let data='';process.stdin.setEncoding('utf8');
      process.stdin.on('data',s=>data+=s).on('end',()=>resolve(data)).on('error',reject);
    }));
    if(draft.confirmed!==true || draft.schemaVersion!==1 || !draft.cycleDate) throw Error('請先確認真實複盤及交易週期');
    const note=validateNote(draft);
    if(!/^\d{4}-\d\d-\d\d$/.test(draft.publishOn)||!draft.previousRelease?.trim()) throw Error('請確認日期及先前批次');
    await replace(pending,{...note,schemaVersion:1,confirmed:true,publishOn:draft.publishOn,previousRelease:draft.previousRelease});
    console.log('待發布內容已存於站外，未公開。');
    return;
  }
  const draft=await read(pending);
  const result=decide(draft,await fetchFeed(),await read(output),new Date());
  if(result.state!=='approved') {console.log('未放行：'+result.state);process.exitCode=2;return;}
  if(command==='check'){console.log('核對通過，未公開。');return;}
  await replace(output,result.note);
  await unlink(pending);
  console.log('已更新本機正式內容，仍需單獨部署。');
}
run().catch(()=>{console.error('未完成，請核對待發布內容、站外目錄或資料來源。');process.exitCode=1;});
