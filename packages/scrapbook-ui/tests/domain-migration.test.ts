import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'../../..');
test('navigation, SEO and CMS preview links follow a completely new domain registry',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cc-domain-helpers-'));
 try{
  const portals=JSON.parse(fs.readFileSync(path.join(root,'content/club/portals.json'),'utf8')).map((p:any)=>({...p,domain:p.isDefault?'club.example.org':`${p.vertical}.club.example.org`}));
  const files=['packages/scrapbook-ui/src/portals.ts','packages/scrapbook-ui/src/portal-seo.ts','apps/main-portal/src/lib/site.ts','apps/cms-studio/src/lib/verticals.ts'];
  for(const file of files){fs.mkdirSync(path.dirname(path.join(tmp,file)),{recursive:true});const source=fs.readFileSync(path.join(root,file),'utf8').replace('from "@coding-club/scrapbook-ui/portals"','from "../../../../packages/scrapbook-ui/src/portals"');fs.writeFileSync(path.join(tmp,file),source);}
  fs.mkdirSync(path.join(tmp,'content/club'),{recursive:true});fs.writeFileSync(path.join(tmp,'content/club/portals.json'),JSON.stringify(portals));
  fs.writeFileSync(path.join(tmp,'check.ts'),`
   const assert=require('node:assert/strict');
   const links=require('./packages/scrapbook-ui/src/portals.ts');
   const seo=require('./packages/scrapbook-ui/src/portal-seo.ts');
   const cms=require('./apps/cms-studio/src/lib/verticals.ts');
   const {siteUrl}=require('./apps/main-portal/src/lib/site.ts');
   const portals=require('./content/club/portals.json');
   assert.equal(siteUrl(),'https://club.example.org');
   assert.equal(links.mainPortalVerticalsUrl,'https://club.example.org/#section-verticals');
   assert.equal(cms.MAIN_PORTAL_URL,'https://club.example.org');
   for(const p of portals){
    assert.equal(seo.portalOrigin(p.id),'https://'+p.domain);
    if(!p.isDefault){
     assert.equal(links.portalUrl(p.vertical),'https://'+p.domain);
     assert.equal(links.postUrl(p.vertical,'sample'),'https://'+p.domain+'/posts/sample');
     assert.equal(cms.publicPostUrl(p.vertical,'sample'),'https://'+p.domain+'/posts/sample');
     assert.equal(seo.postMetadata(p.id,{slug:'sample',title:'Sample'}).alternates.canonical,'https://'+p.domain+'/posts/sample');
    }
   }
  `);
  const env={...process.env};delete env.NEXT_PUBLIC_MAIN_PORTAL_URL;
  const result=spawnSync(process.execPath,['--import','tsx',path.join(tmp,'check.ts')],{cwd:path.join(root,'packages/scrapbook-ui'),env,encoding:'utf8'});
  assert.equal(result.status,0,result.stdout+result.stderr);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
