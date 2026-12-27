// No cache, Actions artifact upload, paid API, PAT or persistent credential.
const repo='laibh82519/hamburger-investment-notes';
if(process.env.GITHUB_REPOSITORY!==repo || process.env.GITHUB_REF!=='refs/heads/main') throw Error('Wrong repository or branch');
const response=await fetch('https://api.github.com/repos/'+repo+'/pages/builds',{
  method:'POST',headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
  signal:AbortSignal.timeout(15000)
});
if(response.status!==201) {console.error('Pages build request failed: HTTP '+response.status);process.exitCode=1;}
else console.log('Pages build requested; verify public URL before considering publication complete.');
