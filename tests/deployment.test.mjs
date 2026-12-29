import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const current=readFileSync(new URL('../dist/confirmed.json',import.meta.url),'utf8');
const run=({live=current,force='false',repo='laibh82519/hamburger-investment-notes',post=201}={})=>spawnSync(process.execPath,['--input-type=module','-e',`
process.env.GITHUB_REPOSITORY=${JSON.stringify(repo)};
process.env.GITHUB_REF='refs/heads/main';process.env.FORCE_BUILD=${JSON.stringify(force)};
globalThis.fetch=async(url,options)=>{
 if(options?.method==='POST') {console.log('POST_REQUEST');return new Response('',{status:${post}});}
 console.log('PUBLIC_READ');return new Response(${JSON.stringify(live)},{status:200});
};
await import('./automation/request-build.mjs');
`],{cwd:process.cwd(),encoding:'utf8'});
test('部署內容相同，不重新建置',()=>{const r=run();assert.equal(r.status,0);assert.ok(r.stdout.includes('no build required'));assert.ok(!r.stdout.includes('POST_REQUEST'))});
test('部署落後，單次備援要求重新建置',()=>{const r=run({live:'{"sourceRelease":"stale"}'});assert.equal(r.status,0);assert.equal(r.stdout.match(/POST_REQUEST/g).length,1)});
test('明確 acceptance 可驗證 Pages API',()=>{const r=run({force:'true'});assert.equal(r.status,0);assert.ok(r.stdout.includes('POST_REQUEST'));assert.ok(!r.stdout.includes('PUBLIC_READ'))});
test('Pages 建置拒絕只輸出 HTTP 狀態',()=>{const r=run({force:'true',post:403});assert.equal(r.status,1);assert.ok(r.stderr.includes('HTTP 403'))});
test('禁止在其他 repo 要求建置',()=>{const r=run({repo:'other/repo'});assert.notEqual(r.status,0);assert.ok(!r.stdout.includes('POST_REQUEST'))});
