import test from 'node:test';
import assert from 'node:assert/strict';
import {portalTabs,toEvents,toProjects,toAchievements,clockText} from '../src/sections-view';

test('a vertical with no sections shows blogs only (dispatches for AI/ML and Cyber)',()=>{
 assert.deepEqual(portalTabs('full-stack',[]),['blogs']);
 assert.deepEqual(portalTabs('ai-ml',[]),['blogs','dispatches']);
 assert.deepEqual(portalTabs('competitive-programming',[{type:'leaderboard'},{type:'events'}]),['blogs','leaderboard','events']);
});
test('event items map to the calendar shape without inventing links',()=>{
 const [e]=toEvents([{slug:'orientation',title:'Orientation',date:'2026-12-02',time:'17:30',venue:'Main hall',kind:'community',summary:'Welcome',body:''}],'CP','competitive-programming');
 assert.equal(e.time,'5:30 PM');assert.equal(e.type,'Community');assert.equal(e.link,undefined);assert.equal(e.image,'/event-posters/cp.svg');
 assert.equal(clockText(undefined),'Time to be announced');assert.equal(clockText('00:05'),'12:05 AM');
});
test('projects and achievements keep only what the files say',()=>{
 const [p]=toProjects([{slug:'algo',title:'Algo',tagline:'t',summary:'s',features:[],stack:['C++'],status:'completed',body:''}],'CP','competitive-programming');
 assert.equal(p.name,'Algo');assert.equal(p.note,'shipped.');assert.equal(p.url,undefined);
 const [a]=toAchievements([{slug:'win',people:[{name:'Asha',photo:'https://example.org/asha.jpg'}],featured:true,order:1,result:'1st',event:'Hack',year:'2026',summary:'s',body:'d'}]);
 assert.equal(a.portraits[0].image,'https://example.org/asha.jpg');assert.equal(a.portraits.length,1);assert.equal(a.members,'Asha');
});
test('no sample data ships with the package',async()=>{
 const fs=await import('node:fs');
 assert.equal(fs.existsSync(new URL('../src/data/projects.ts',import.meta.url)),false);
 assert.equal(fs.existsSync(new URL('../src/data/events.ts',import.meta.url)),false);
});

test('explicit Blogs position and enabled sections drive the SSN Hacks navbar',()=>{
 const order=['events','hackathon-calendar','find-people','hall-of-fame','blogs','senior-tapes'];
 assert.deepEqual(portalTabs('ssnhacks',order.map(type=>({type}))),order);
 assert.deepEqual(portalTabs('ssnhacks',[{type:'events'},{type:'blogs'}]),['events','blogs']);
 assert.deepEqual(portalTabs('ai-ml',[{type:'events'},{type:'blogs'}]),['events','blogs','dispatches']);
});

test('the standalone SSN Hacks board follows Senior Tapes only when configured',()=>{
 const order=['events','hackathon-calendar','find-people','hall-of-fame','blogs','senior-tapes','q-and-a'];
 assert.deepEqual(portalTabs('ssnhacks',order.map(type=>({type}))),order);
 assert.deepEqual(portalTabs('ssnhacks',[{type:'blogs'}]),['blogs']);
});

test('published configuration keeps the original section plans, including empty designs',async()=>{
 const fs=await import('node:fs');
 const expected:Record<string,string[]>={
  'ai-ml':['projects','events','blogs','resources','roadmap'],
  'competitive-programming':['projects','events','blogs','leaderboard','resources','roadmap'],
  cybersecurity:['projects','events','blogs','leaderboard','resources'],
  ssnhacks:['events','hackathon-calendar','find-people','hall-of-fame','blogs','senior-tapes','q-and-a'],
  'open-source':['blogs','resources','hall-of-fame'],
 };
 for(const slug of ['ar-vr-game-dev','design-ui-ux','full-stack'])expected[slug]=['projects','events','blogs'];
 for(const [slug,types] of Object.entries(expected)){
  const config=JSON.parse(fs.readFileSync(new URL(`../../../content/verticals/${slug}/sections.json`,import.meta.url),'utf8'));
  assert.deepEqual(config.sections.map((s:{type:string})=>s.type),types,slug);
  const tabs=portalTabs(slug,config.sections);
  assert.deepEqual(tabs.filter(t=>t!=='dispatches'),types,slug);
 }
 // A lead can still disable sections: the renderer must not force the design plan back in.
 assert.deepEqual(portalTabs('ssnhacks',[{type:'blogs'}]),['blogs']);
});
