import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const root=path.resolve(import.meta.dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
function sources(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?sources(path.join(dir,e.name)):/\.(ts|tsx|mjs)$/.test(e.name)&&!e.name.includes('.test.')?[path.join(dir,e.name)]:[]);}
test('public rendering never advertises management controls or imports CMS URLs',()=>{
 const apps=fs.readdirSync(path.join(root,'apps')).filter(a=>a!=='cms-studio');
 const files=apps.flatMap(a=>sources(path.join(root,'apps',a,'src'))).concat(sources(path.join(root,'packages/scrapbook-ui/src')),sources(path.join(root,'packages/content-render/src')));
 for(const file of files){
  const source=fs.readFileSync(file,'utf8');
  assert.doesNotMatch(source,/CMS_ADMIN_URL|from ["'][^"']*cms-url|href=["'][^"']*\/admin|Write a Post|Write for this Vertical/,file);
  // Comments about CMS architecture are allowed; reader-facing JSX is not.
  assert.doesNotMatch(source,/>[^<\n]*(?:CMS Studio|publish through|draft the first article)[^<\n]*</i,file);
 }
});
test('deployment addresses are configuration, never public or CMS URL helper constants',()=>{
 const files=fs.readdirSync(path.join(root,'apps')).filter(a=>a!=='cms-studio').flatMap(a=>sources(path.join(root,'apps',a,'src')));
 files.push(path.join(root,'apps/cms-studio/src/lib/verticals.ts'));
 for(const file of files)assert.doesNotMatch(fs.readFileSync(file,'utf8'),/cc-[a-z-]+\.vercel\.app/,file);
});
test('every public portal is permitted by the comment widget origin configuration',()=>{
 const portals=JSON.parse(read('content/club/portals.json'));
 const origins=JSON.parse(read('giscus.json')).origins;
 for(const p of portals)assert.ok(origins.includes(`https://${p.domain}`),`Add ${p.domain} to giscus.json in the same migration`);
});
test('redirects follow a replaced domain registry without component edits',async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cc-domain-migration-'));
 try{
  const portals=JSON.parse(read('content/club/portals.json')).map((p,i)=>({...p,domain:i===0?'club.example.org':`${p.vertical}.club.example.org`}));
  fs.mkdirSync(path.join(tmp,'apps/main-portal'),{recursive:true});fs.mkdirSync(path.join(tmp,'content/club'),{recursive:true});
  fs.writeFileSync(path.join(tmp,'content/club/portals.json'),JSON.stringify(portals));
  fs.writeFileSync(path.join(tmp,'apps/main-portal/redirects.mjs'),read('apps/main-portal/redirects.mjs'));
  const {buildRedirects}=await import('file://'+path.join(tmp,'apps/main-portal/redirects.mjs'));
  const redirects=buildRedirects('https://studio.club.example.org');
  for(const p of portals.filter(p=>!p.isDefault)){
   assert.equal(redirects.find(r=>r.source===`/verticals/${p.vertical}`).destination,`https://${p.domain}`);
   assert.equal(redirects.find(r=>r.source===`/blog/${p.vertical}/:slug`).destination,`https://${p.domain}/posts/:slug`);
  }
  assert.equal(redirects.find(r=>r.source==='/admin').destination,'https://studio.club.example.org/admin');
  assert.doesNotMatch(JSON.stringify(redirects),/vercel\.app/);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
