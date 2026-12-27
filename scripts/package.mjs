// Explicit public-file allowlist. Never package the project root or owner staging directory.
import {mkdir,copyFile,readdir,stat} from 'node:fs/promises';
export const files=['index.html','style.css','reader.mjs','check.mjs','confirmed.json','journal.webp','.nojekyll'];
export async function packageSite(destination='docs') {
  await mkdir(destination,{recursive:true});
  const existing=await readdir(destination);
  if(existing.some(f=>!files.includes(f))) throw Error('Unexpected output file');
  for(const f of files) {
    const s=await stat('dist/'+f);
    if(!s.isFile()||s.size>2000000) throw Error('Invalid public file');
    await copyFile('dist/'+f,destination+'/'+f);
  }
}
if(process.argv[1]?.endsWith('/package.mjs')) await packageSite();
