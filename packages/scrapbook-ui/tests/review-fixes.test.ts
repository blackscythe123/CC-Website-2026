import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {splitEventsAt,eventsEmptyMessage,validStartTime,foldIcsLine,calendarRange,icsContent} from '../src/events';
import {syncFilterFromUrl,initialsOf} from '../src/article';
import {ROADMAP_VIEW_BEFORE_MEASURE} from '../src/roadmap-device';
import {templatePortalRobots,templatePortalSitemap} from '../src/portal-seo';
import {markBehindInert,releaseInert,focusTargetAfterArrival} from '../src/components/arrival-inert';
import {codeTextToCopy} from '../src/components/code-text';
const read=(rel:string)=>fs.readFileSync(new URL(rel,import.meta.url),'utf8');

test('typing a trailing space in the blog search is not undone by the address echo',()=>{
 assert.equal(syncFilterFromUrl({q:'react',tag:''},{q:'react ',tag:''}),null);
 assert.equal(syncFilterFromUrl({q:'',tag:'ai'},{q:'  ',tag:'ai '}),null);
 assert.deepEqual(syncFilterFromUrl({q:'sec',tag:''},{q:'react',tag:''}),{q:'sec',tag:''});
 const feed=read('../../../apps/main-portal/src/components/BlogFeed.tsx');
 assert.doesNotMatch(feed,/setQ\(initial\.q\)/);assert.match(feed,/syncFilterFromUrl\(/);
});
test('the blog page puts the full post list in the server HTML, not an empty Suspense fallback',()=>{
 const page=read('../../../apps/main-portal/src/app/blog/page.tsx');
 assert.doesNotMatch(page,/fallback=\{null\}/);assert.match(page,/fallback=\{<BlogFeedView posts=\{feedPosts\}/);
});
test('the roadmap never falls back to sample stops and starts as the accessible list',()=>{
 const r=read('../src/components/RoadmapLab.tsx');
 const list=r.slice(r.indexOf('function RoadmapList'),r.indexOf('function measureDevice'));
 assert.doesNotMatch(list,/concepts|notes\[/);
 assert.match(list,/if\(!roadmap\|\|!roadmap\.stops\.length\)return null/);
 assert.match(list,/key=\{`\$\{i\}-\$\{s\.title\}`\}/);
 assert.equal(ROADMAP_VIEW_BEFORE_MEASURE,'list');
 assert.match(r,/ROADMAP_VIEW_BEFORE_MEASURE/);assert.match(r,/if\(!props\.roadmap\)return null/);
 assert.doesNotMatch(read('../src/components/VerticalPortalHome.tsx'),/RoadmapLab'\),\{ssr:false\}/);
 assert.doesNotMatch(read('../../../apps/main-portal/src/components/ScrollHome.tsx'),/RoadmapLab'\),\{ssr:false\}/);
});
test('events: the first render does not depend on the clock, and empty lists say so',()=>{
 const e=[{date:'2026-03-01'},{date:'2026-01-01'}];
 const first=splitEventsAt(e,null);
 assert.deepEqual(first.upcoming.map(x=>x.date),['2026-01-01','2026-03-01']);assert.equal(first.past.length,0);
 assert.deepEqual(splitEventsAt(e,'2026-02-01').past.map(x=>x.date),['2026-01-01']);
 const src=read('../src/components/EventsBooks.tsx');
 assert.doesNotMatch(src,/useMemo\(\(\)=>splitEvents\w*\(allEvents,istToday\(\)\)/);
 assert.match(src,/useEffect\(\(\)=>\{setToday\(istToday\(\)\)\},\[\]\)/);
 assert.equal(eventsEmptyMessage(0,0,0,false),'No events yet. Check back soon.');
 assert.equal(eventsEmptyMessage(3,0,3,false),'No upcoming events. See past events.');
 assert.equal(eventsEmptyMessage(3,2,1,false),null);
 assert.equal(eventsEmptyMessage(3,3,0,true),'No past events yet. See upcoming events.');
 assert.match(src,/\{emptyMessage&&/);
});
test('the arrival only releases the inert it set and gives focus back',()=>{
 const mk=(inert:boolean,cls='')=>{const a=new Set<string>(inert?['inert']:[]);return {classList:{contains:(c:string)=>c===cls},hasAttribute:(n:string)=>a.has(n),setAttribute:(n:string)=>{a.add(n)},removeAttribute:(n:string)=>{a.delete(n)}} as unknown as Element};
 const keep=mk(true),page=mk(false),overlay=mk(false,'vertical-arrival');
 const marked=markBehindInert({children:[keep,page,overlay]} as unknown as HTMLElement);
 assert.deepEqual(marked,[page]);assert.equal(page.hasAttribute('inert'),true);assert.equal(overlay.hasAttribute('inert'),false);
 releaseInert(marked);assert.equal(page.hasAttribute('inert'),false);assert.equal(keep.hasAttribute('inert'),true);
 const body={isConnected:true},before={isConnected:true},gone={isConnected:false},main={isConnected:true};
 assert.equal(focusTargetAfterArrival(before,body,main),before);
 assert.equal(focusTargetAfterArrival(gone,body,main),main);
 assert.equal(focusTargetAfterArrival(body,body,main),main);
 assert.equal(focusTargetAfterArrival(null,body,main),main);
 assert.match(read('../src/components/VerticalArrival.tsx'),/focusTargetAfterArrival\(before/);
});
test('the template portal is never indexed and never duplicates the real Full Stack portal',()=>{
 assert.deepEqual(templatePortalRobots(),{rules:{userAgent:'*',disallow:'/'}});
 assert.deepEqual(templatePortalSitemap(),[]);
 const t='../../../apps/vertical-portal-template/';
 assert.match(read(t+'src/app/robots.ts'),/templatePortalRobots/);
 assert.match(read(t+'src/app/sitemap.ts'),/templatePortalSitemap/);
 assert.match(read(t+'README.md'),/Search engines/);
 assert.match(read('../src/portal-seo.ts'),/Production Migration Rule/);
});
test('calendar files: bad times become all-day, multi-day timed events end on the last day, lines fold at 75 octets and text is escaped',()=>{
 assert.equal(validStartTime('9:30'),'09:30');assert.equal(validStartTime('25:00'),null);assert.equal(validStartTime('evening'),null);assert.equal(validStartTime(undefined),null);
 assert.equal(calendarRange({title:'x',date:'2026-12-03',venue:'',description:'',startTime:'tbd'}).allDay,true);
 assert.deepEqual(calendarRange({title:'x',date:'2026-12-03',endDate:'2026-12-05',venue:'',description:'',startTime:'09:00'}),{start:'20261203T033000Z',end:'20261205T043000Z',allDay:false});
 const long=foldIcsLine('DESCRIPTION:'+'é'.repeat(100));
 for(const l of long.split('\r\n'))assert.ok(new TextEncoder().encode(l).length<=75,'line too long');
 assert.equal(long.replace(/\r\n /g,''),'DESCRIPTION:'+'é'.repeat(100));
 const ics=icsContent({id:'a b\r\nX:1',title:'T',date:'2026-12-03',venue:'V',description:'a\r\nb;c\\d',link:'https://x.test/r\r\nEVIL:1'},new Date('2026-12-01T00:00:00Z'));
 assert.doesNotMatch(ics,/\r\nEVIL:1/);assert.doesNotMatch(ics,/^URL:/m);
 assert.match(ics,/UID:a-b--X-1@ssn-coding-club/);
 assert.ok(ics.includes('DESCRIPTION:a\\nb\\;c\\\\d'));
 assert.match(icsContent({id:'i',title:'T',date:'2026-12-03',venue:'',description:'',link:'https://x.test/r'}),/\r\nURL:https:\/\/x\.test\/r\r\n/);
});
test('the article cover is eager and high priority, and initials never split an emoji',()=>{
 assert.match(read('../src/components/Article.tsx'),/className="ccp-cover"[^>]*loading="eager" fetchPriority="high"/);
 assert.equal(initialsOf('asha rao'),'AS');assert.equal(initialsOf('\u{1F600}\u{1F389}x'),'\u{1F600}\u{1F389}');assert.equal(initialsOf('  '),'');
});
test('copying a code block never includes the Copy button label',()=>{
 const mkNode=(text:string,withCode:boolean,button:boolean):any=>{
  const self:any={textContent:null,cloneNode:()=>mkNode(text,withCode,button),
   querySelector:(s:string)=>s==='code'&&withCode?{textContent:text}:null,
   querySelectorAll:()=>button?[{remove:()=>{self.textContent=text}}]:[]};
  self.textContent=button?text+'Copy':text;return self;
 };
 assert.equal(codeTextToCopy(mkNode('npm i',false,true)),'npm i');
 assert.equal(codeTextToCopy(mkNode('npm i',true,true)),'npm i');
 assert.match(read('../src/components/ArticleClient.tsx'),/codeTextToCopy\(pre\)/);
});
