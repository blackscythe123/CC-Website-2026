import test from 'node:test';
import assert from 'node:assert/strict';
import {portalTabs,toEvents,toHackathonEvents,toProjects,toAchievements,clockText,tabLabel} from '../src/sections-view';

import {splitEvents} from '../src/events';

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

// Regression (PR #70, 2026-12-01): this test pinned each vertical's exact section list, so a Head turning a section
// on or off in the CMS (their job, CLAUDE.md section 4) failed CI. It now checks the renderer follows whatever
// sections.json says, for every vertical, without pinning content the CMS is meant to change.
// Sample lists, never the live sections.json files: what each portal shows is the Head's choice in the CMS
// (bug 2026-12-03, see scripts/__tests__/tests-never-pin-live-content.test.mjs).
test('every portal shows exactly the sections its sections.json lists, in that order',()=>{
 const samples:[string,{type:string;title?:string}[]][]=[
  ['open-source',[{type:'about'},{type:'blogs'},{type:'resources'}]],
  ['full-stack',[{type:'projects'},{type:'events'},{type:'blogs'}]],
  ['competitive-programming',[{type:'leaderboard'},{type:'events'}]],
  ['ar-vr-game-dev',[{type:'projects'},{type:'custom-ar-viewer'},{type:'blogs'}]],
  ['ssnhacks',[]],
 ];
 for(const [slug,sections] of samples){
  const types=sections.map(s=>s.type);
  const expected=types.includes('blogs')?types:['blogs',...types];
  assert.deepEqual(portalTabs(slug,sections,types.filter(t=>t.startsWith('custom-'))).filter(t=>t!=='dispatches'),expected,slug);
 }
 // A Head can turn sections off: the renderer never forces a design plan back in.
 assert.deepEqual(portalTabs('ar-vr-game-dev',[{type:'projects'},{type:'blogs'}]),['projects','blogs']);
 assert.deepEqual(portalTabs('ssnhacks',[{type:'blogs'}]),['blogs']);
});

test('inline published tracks follow the roadmap without forcing tracks onto other portals',()=>{
 const sections=[{type:'blogs'},{type:'roadmap'}];
 assert.deepEqual(portalTabs('competitive-programming',sections,[],true),['blogs','roadmap','tracks']);
 assert.deepEqual(portalTabs('competitive-programming',sections,[],false),['blogs','roadmap']);
 assert.deepEqual(portalTabs('open-source',sections),['blogs','roadmap']);
});

test('a_portal_custom_block_shows_where_the_head_put_it_and_only_when_its_code_exists',()=>{
 const sections=[{type:'projects'},{type:'custom-ar-viewer',title:'AR Viewer'},{type:'blogs'},{type:'custom-gone'}];
 // custom-gone is in the CMS list but the app has no code for it: no tab, no dead link.
 assert.deepEqual(portalTabs('ar-vr-game-dev',sections,['custom-ar-viewer','custom-vr-viewer']),['projects','custom-ar-viewer','blogs']);
 // A portal without custom code never shows custom tabs; CMS sections are unaffected.
 assert.deepEqual(portalTabs('ar-vr-game-dev',sections),['projects','blogs']);
 assert.equal(tabLabel('custom-ar-viewer',sections),'ar viewer');
 assert.equal(tabLabel('custom-vr-viewer',[]),'vr viewer');
 assert.equal(tabLabel('dispatches',[]),'updates');
});

test('custom blocks and inline tracks coexist without dead links or label changes',()=>{
 const sections=[{type:'blogs'},{type:'custom-practice',title:'Practice'},{type:'hall-of-fame',heading:'Contributor of the Month'},{type:'custom-missing'},{type:'roadmap'}];
 assert.deepEqual(portalTabs('competitive-programming',sections,['custom-practice'],true),['blogs','custom-practice','hall-of-fame','roadmap','tracks']);
 assert.equal(tabLabel('hall-of-fame',sections),'hall of fame');
});


test('hackathon calendar listings feed the upcoming books in event date order',()=>{
 const listings=[
  {slug:'fourth',date:'2026-12-30'},
  {slug:'third',date:'2026-12-25'},
  {slug:'past',date:'2026-12-01'},
  {slug:'first',date:'2026-12-20',endDate:'2026-12-21'},
  {slug:'second',date:'2026-12-22'},
 ].map(item=>({...item,title:item.slug,organiser:'Club',url:'https://example.com/register',registrationDeadline:'2026-12-14',description:'Bring a team',body:''}));
 const {upcoming}=splitEvents(toHackathonEvents(listings,'SSN Hacks'),'2026-12-16');
 const books=upcoming.slice(0,3);
 assert.deepEqual(books.map(book=>book.id),['first','second','third']);
 assert.equal(books[0].endDate,'2026-12-21');
 assert.equal(books[0].link,'https://example.com/register');
 assert.equal(books[0].description,'Bring a team');
});
