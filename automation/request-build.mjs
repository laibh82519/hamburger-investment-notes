// No custom cache/artifact upload, paid API, PAT or persistent credential.
// Native Pages still creates a short-lived deployment artifact (see OPERATIONS).
import {readFile} from 'node:fs/promises';
const repo='laibh82519/hamburger-investment-notes';
if(process.env.GITHUB_REPOSITORY!==repo || process.env.GITHUB_REF!=='refs/heads/main') throw Error('Wrong repository or branch');
if(process.env.FORCE_BUILD!=='true') {
  try {
    const live=await fetch('https://laibh82519.github.io/hamburger-investment-notes/confirmed.json',{cache:'no-store',signal:AbortSignal.timeout(10000)});
    const current=JSON.parse(await readFile(new URL('../dist/confirmed.json',import.meta.url),'utf8'));
    if(live.ok && JSON.stringify(await live.json())===JSON.stringify(current)) {
      console.log('Public version is current; no build required.');
      process.exit(0);
    }
  } catch { /* One bounded request repairs a stale/failed deployment; never print response data. */ }
}
const response=await fetch('https://api.github.com/repos/'+repo+'/pages/builds',{
  method:'POST',headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
  signal:AbortSignal.timeout(15000)
});
if(response.status!==201) {console.error('Pages build request failed: HTTP '+response.status);process.exitCode=1;}
else console.log('Pages build requested; verify public URL before considering publication complete.');
