import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {istToday,isUpcoming,splitEvents,defaultShowPast,googleCalendarUrl,icsContent,calendarRange} from '../src/events';
import {readingMinutes,postNeighbors,relatedPosts,tagHref,filterPosts,parseBlogFilter,blogFilterQuery,allTags} from '../src/article';
import {decideRoadmapView,roadmapPixelRatio,roadmapShadows} from '../src/roadmap-device';
import {portalOrigin,portalMetadata,postMetadata,portalSitemap,portalRobots,absoluteUrl} from '../src/portal-seo';
import {mainPortalUrl,mainPortalVerticalsUrl} from '../src/portals';
const read=(rel:string)=>fs.readFileSync(new URL(rel,import.meta.url),'utf8');

test('an event stays upcoming through its last day in India time, not the visitor timezone',()=>{
 assert.equal(istToday(new Date('2026-12-01T19:00:00Z')),'2026-12-02');   // 00:30 IST next day
 assert.equal(istToday(new Date('2026-12-01T18:00:00Z')),'2026-12-01');
 assert.equal(isUpcoming({date:'2026-12-01'},'2026-12-01'),true);
 assert.equal(isUpcoming({date:'2026-12-01'},'2026-12-02'),false);
 assert.equal(isUpcoming({date:'2026-11-30',endDate:'2026-12-02'},'2026-12-02'),true);
});
test('events split into upcoming (soonest first) and past (latest first); past is the default only when nothing is upcoming',()=>{
 const e=[{date:'2026-01-01'},{date:'2026-12-05'},{date:'2026-12-03'},{date:'2026-02-01'}];
 const s=splitEvents(e,'2026-12-01');
 assert.deepEqual(s.upcoming.map(x=>x.date),['2026-12-03','2026-12-05']);
 assert.deepEqual(s.past.map(x=>x.date),['2026-02-01','2026-01-01']);
 assert.equal(defaultShowPast(2,5),false);assert.equal(defaultShowPast(0,5),true);assert.equal(defaultShowPast(0,0),false);
});
test('calendar links use IST converted to UTC for timed events and all-day dates otherwise',()=>{
 const timed={id:'x',title:'Talk, live',date:'2026-12-03',startTime:'17:30',venue:'Hall; A',description:'About it',link:'https://example.com/r'};
 assert.deepEqual(calendarRange(timed),{start:'20261203T120000Z',end:'20261203T140000Z',allDay:false});
 assert.deepEqual(calendarRange({...timed,startTime:undefined,endDate:'2026-12-04'}),{start:'20261203',end:'20261205',allDay:true});
 const url=new URL(googleCalendarUrl(timed));
 assert.equal(url.origin+url.pathname,'https://calendar.google.com/calendar/render');
 assert.equal(url.searchParams.get('dates'),'20261203T120000Z/20261203T140000Z');
 assert.match(url.searchParams.get('details')!,/Register: https:\/\/example.com\/r/);
 const ics=icsContent(timed,new Date('2026-12-01T00:00:00Z'));
 assert.match(ics,/BEGIN:VEVENT/);assert.match(ics,/DTSTART:20261203T120000Z/);assert.match(ics,/SUMMARY:Talk\\, live/);assert.match(ics,/LOCATION:Hall\\; A/);assert.match(ics,/\r\nEND:VCALENDAR\r\n$/);
});

test('reading time is at least a minute and counts words, not markup',()=>{
 assert.equal(readingMinutes(''),1);
 assert.equal(readingMinutes('<p>'+'word '.repeat(401)+'</p>'),3);
 assert.equal(readingMinutes('<img src="a" alt="b"><code>x</code>'),1);
});
const P=(slug:string,date:string,tags:string[]=[],vertical='ai-ml')=>({slug,vertical,title:slug,date,tags});
test('previous and next stay inside the same vertical, older is previous',()=>{
 const posts=[P('a','2026-01-01'),P('b','2026-02-01'),P('c','2026-03-01'),P('x','2026-02-15',[],'cybersecurity')];
 const n=postNeighbors(posts,posts[1]);
 assert.equal(n.previous?.slug,'a');assert.equal(n.next?.slug,'c');
 assert.equal(postNeighbors(posts,posts[0]).previous,null);
 assert.equal(postNeighbors(posts,posts[3]).next,null);
});
test('related posts: shared tags first, then same vertical, never itself, at most three',()=>{
 const cur=P('cur','2026-05-01',['rag','llm']);
 const posts=[cur,P('same-vert','2026-04-01'),P('tag2','2026-01-01',['RAG','LLM'],'cybersecurity'),P('tag1','2026-02-01',['rag'],'cybersecurity'),P('other','2026-03-01',['css'],'cybersecurity'),P('v2','2026-04-15')];
 assert.deepEqual(relatedPosts(posts,cur).map(p=>p.slug),['tag2','tag1','v2']);
 assert.equal(relatedPosts(posts,cur,1).length,1);
 assert.ok(!relatedPosts(posts,cur).some(p=>p.slug==='cur'||p.slug==='other'));
});
test('tag links point at the main-site blog filter',()=>{
 assert.equal(tagHref('c++'),'/blog?tag=c%2B%2B');
 assert.equal(tagHref('rag','https://main.example'),'https://main.example/blog?tag=rag');
});
test('the blog filter matches title, tag and author, keeps its query in the address and round-trips',()=>{
 const posts=[{...P('a','2026-01-01',['React']),title:'Hooks deep dive',author:'Asha'},{...P('b','2026-01-02',['security']),title:'XSS basics',author:'Ravi'}];
 assert.deepEqual(filterPosts(posts,{q:'hooks',tag:''}).map(p=>p.slug),['a']);
 assert.deepEqual(filterPosts(posts,{q:'ravi',tag:''}).map(p=>p.slug),['b']);
 assert.deepEqual(filterPosts(posts,{q:'',tag:'REACT'}).map(p=>p.slug),['a']);
 assert.deepEqual(filterPosts(posts,{q:'xss asha',tag:''}),[]);
 assert.equal(filterPosts(posts,{q:'',tag:''}).length,2);
 const f={q:'hooks react',tag:'React'};
 assert.equal(blogFilterQuery(f),'?q=hooks+react&tag=React');
 assert.deepEqual(parseBlogFilter(new URLSearchParams(blogFilterQuery(f))),f);
 assert.equal(blogFilterQuery({q:' ',tag:''}),'');
 assert.deepEqual(allTags([P('a','1',['x','y']),P('b','2',['X'])]),['x','y']);
});

test('the 3D roadmap is only chosen for capable devices that allow motion',()=>{
 const ok={reducedMotion:false,deviceMemory:8,hardwareConcurrency:8,webgl:true};
 assert.equal(decideRoadmapView(ok).view,'3d');
 assert.deepEqual(decideRoadmapView({...ok,reducedMotion:true}),{view:'list',reason:'reduced-motion'});
 assert.deepEqual(decideRoadmapView({...ok,webgl:false}),{view:'list',reason:'no-webgl'});
 assert.deepEqual(decideRoadmapView({...ok,deviceMemory:4,hardwareConcurrency:4}),{view:'list',reason:'low-end-device'});
 assert.equal(decideRoadmapView({...ok,deviceMemory:undefined,hardwareConcurrency:4}).reason,'low-end-device');   // Firefox: cores only
 assert.equal(decideRoadmapView({...ok,deviceMemory:2,hardwareConcurrency:undefined}).reason,'low-end-device');
 assert.equal(decideRoadmapView({...ok,deviceMemory:undefined,hardwareConcurrency:undefined}).view,'3d');   // Safari/Firefox expose neither
 assert.equal(roadmapPixelRatio(3),1.5);assert.equal(roadmapPixelRatio(1),1);
 assert.equal(roadmapShadows(390),false);assert.equal(roadmapShadows(1280),true);
 const src=read('../src/components/RoadmapLab.tsx');
 assert.match(src,/IntersectionObserver/);assert.match(src,/decideRoadmapView/);assert.match(src,/roadmapPixelRatio\(devicePixelRatio\)/);
});

test('every portal gets its origin from the registry and unknown ids fail loudly',()=>{
 assert.equal(portalOrigin('cp-portal'),'https://cp.ssncc.in');
 assert.throws(()=>portalOrigin('nope-portal'));
 assert.equal(absoluteUrl('https://a.b','/uploads/x.png'),'https://a.b/uploads/x.png');
 assert.equal(absoluteUrl('https://a.b','https://c.d/x.png'),'https://c.d/x.png');
 const m=portalMetadata({portalId:'cp-portal',name:'CP Wing',description:'d'});
 assert.equal(m.metadataBase?.href,'https://cp.ssncc.in/');
 assert.deepEqual(m.title,{default:'CP Wing | SSN Coding Club',template:'%s | CP Wing'});
});
test('a post carries article OpenGraph with date, author and an absolute cover image',()=>{
 const m=postMetadata('cp-portal',{slug:'s',title:'T',summary:'S',date:'2026-10-01',author:'Asha',coverImage:'/uploads/c.png',tags:['a']});
 const og=m.openGraph as Record<string,unknown>;
 assert.equal(og.type,'article');assert.equal(og.publishedTime,'2026-10-01');assert.deepEqual(og.authors,['Asha']);
 assert.deepEqual(og.images,['https://cp.ssncc.in/uploads/c.png']);
 assert.equal(m.alternates?.canonical,'https://cp.ssncc.in/posts/s');
 assert.equal(m.title,'T');   // the layout template appends the portal name
});
test('the sitemap lists home, tracks and posts with absolute URLs; robots points at it',()=>{
 const s=portalSitemap('cp-portal',[{slug:'p1',date:'2026-01-01'},{slug:'p2'}],['dsa']).map(x=>x.url);
 assert.deepEqual(s,['https://cp.ssncc.in/','https://cp.ssncc.in/tracks','https://cp.ssncc.in/tracks/dsa','https://cp.ssncc.in/posts/p1','https://cp.ssncc.in/posts/p2']);
 assert.equal(portalSitemap('cp-portal',[],[]).length,1);
 assert.equal(portalRobots('cp-portal').sitemap,'https://cp.ssncc.in/sitemap.xml');
});

test('every portal back arrow returns to the main sticky-note section, without replaying arrival',()=>{
 assert.equal(mainPortalVerticalsUrl,`${mainPortalUrl}/#section-verticals`);
 assert.doesNotMatch(mainPortalVerticalsUrl,/from=|sticky-note/);
 const nav=read('../src/components/VerticalNavbar.tsx');
 assert.match(nav,/href=\{mainPortalVerticalsUrl\}/);
 assert.doesNotMatch(nav,/href=\{mainPortalVerticalUrl\(slug\)\}/);
});

test('the sticky-note arrival has a visible Skip button, makes the page behind inert and the scroll realign stops on keydown',()=>{
 const a=read('../src/components/VerticalArrival.tsx');
 assert.match(a,/<button type="button" className="arrival-skip"[\s\S]*?>Skip<\/button>/);
 assert.match(a,/markBehindInert\(site\)/);assert.match(a,/releaseInert\(marked\)/);
 assert.match(read('../src/components/VerticalArrival.css'),/\.arrival-skip\{[^}]*min-height:44px/);
 const h=read('../src/components/VerticalPortalHome.tsx');
 assert.match(h,/addEventListener\('keydown',stop/);assert.match(h,/settleSoon/);
});
test('events show an upcoming/past toggle, the registration link and add-to-calendar links',()=>{
 const s=read('../src/components/EventsBooks.tsx');
 assert.match(s,/splitEventsAt\(allEvents,today\)/);assert.match(s,/aria-pressed=\{showPast\}/);
 assert.match(s,/googleCalendarUrl\(detail\)/);assert.match(s,/icsDataUrl\(detail\)/);assert.match(s,/detail\.link&&/);
});

// Bug (2026-12-03): Brave reported 4 GB on a 22-core PC, so the owner saw the plain list instead of the 3D roadmap.
test('a_fast_pc_that_reports_little_memory_still_gets_the_3d_roadmap',()=>{
 assert.equal(decideRoadmapView({reducedMotion:false,deviceMemory:4,hardwareConcurrency:22,webgl:true}).view,'3d');
 assert.equal(decideRoadmapView({reducedMotion:false,deviceMemory:8,hardwareConcurrency:4,webgl:true}).view,'3d');
});
