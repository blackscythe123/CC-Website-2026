'use client';
import {useEffect,useLayoutEffect,useState,useRef} from 'react';
import {consumeInitialReload,replaceNavigationUrl,rememberVisibleSection,reloadSection,finishSectionRestore} from './navigation-lifecycle';
import dynamic from 'next/dynamic';
import {localSectionPlan} from '../local-section-plan';
import SectionHeadingText from './SectionHeadingText';
import PlannedSectionPreview from './PlannedSectionPreview';
const HackathonCalendar=dynamic(()=>import('./HackathonCalendar'));
const FindYourPeople=dynamic(()=>import('./FindYourPeople'));
const SeniorTapes=dynamic(()=>import('./SeniorTapes'));
const QuestionsBoard=dynamic(()=>import('./QuestionsBoard'));
import AboutSection from './AboutSection';
import '../../styles/new-section-layout.css';
import VerticalArrival,{isStickyArrival} from './VerticalArrival';
const RoadmapJourney=dynamic(()=>import('./RoadmapLab'));
import ClubBroadcast,{type BroadcastItem} from './ClubBroadcast';
const CodingLeaderboard=dynamic(()=>import('./CommunityExtras').then(m=>m.CodingLeaderboard));
const HallOfFame=dynamic(()=>import('./CommunityExtras').then(m=>m.HallOfFame));
const ResourceRoom=dynamic(()=>import('./CommunityExtras').then(m=>m.ResourceRoom));
import useSectionEntrances from './useSectionEntrances';
import ProjectsIsolated from './ProjectsIsolated';
import EventsBooks from './EventsBooks';
import BlogsIsolated from './BlogsIsolated';
const LiveLeaderboard=dynamic(()=>import('./LiveLeaderboard'));
import {verticalCategories,type VerticalSlug} from '../vertical-content';
import {portalTabs,tabLabel,toEvents,toHackathonEvents,toProjects,toAchievements,EMPTY_SECTIONS,type PortalSectionsData} from '../sections-view';
import {roadmapConnections} from '../roadmap-links';
import type {Blog} from '../blog';
/**
 * A vertical portal home. Blogs are always shown; every other section appears only when the vertical switched it
 * on in the CMS (content/verticals/<v>/sections.json), with the real items from its files.
 * liveLeaderboardUrl: same-origin route that serves the latest leaderboard.json (refreshes without a redeploy).
 * custom: the portal's own blocks (apps/<portal>/src/custom-sections.tsx, declared in custom-sections.json). Each shows
 * where the Head placed its "custom-…" entry in the CMS and only while it is switched on; CMS sections always render
 * exactly as configured. Anything an app renders after this component instead stays below every section, outside the nav.
 */
export default function VerticalPortalHome({slug,blogs=[],broadcastItems=[],sections:data=EMPTY_SECTIONS,liveLeaderboardUrl,preview=false,only,custom,tracks=[]}:{slug:VerticalSlug;only?:string;blogs?:Blog[];broadcastItems?:BroadcastItem[];sections?:PortalSectionsData;liveLeaderboardUrl?:string;preview?:boolean;custom?:Record<string,React.ReactNode>;tracks?:{slug:string;title:string;summary?:string;topicCount:number}[]}){
 const category=verticalCategories[slug];
 // only: draw just this one section, with no arrival, scrolling or entrance motion (the CMS Studio's live preview).
 const quiet=preview||!!only;
 const displayedSections=localSectionPlan(slug,data.sections);
 const tabs=portalTabs(slug,displayedSections,Object.keys(custom||{}),tracks.length>0);
 const first='section-'+tabs[0];
 const reload=useRef<boolean|null>(null);
 // isStickyArrival reads window/sessionStorage, so it is only read after mount (a lazy initialiser would differ between server and client).
 const [arrived,setArrived]=useState(false);
 const [motionReady,setMotionReady]=useState(false);
 useLayoutEffect(()=>{const a=!quiet&&isStickyArrival(slug);setArrived(a);setMotionReady(!a)},[preview,slug]);
 useSectionEntrances(!quiet&&motionReady);
 useEffect(()=>{if(!arrived||motionReady)return;const enable=()=>{if((document.getElementById(first)?.getBoundingClientRect().bottom??Infinity)<innerHeight*.6)setMotionReady(true)};window.addEventListener('scroll',enable,{passive:true});window.addEventListener('ssn:section-change',enable);return()=>{window.removeEventListener('scroll',enable);window.removeEventListener('ssn:section-change',enable)}},[arrived,motionReady]);

 useEffect(()=>{if(quiet)return;return rememberVisibleSection(tabs.map(tab=>'section-'+tab),'.vertical-nav')},[preview,tabs.join()]);
 useLayoutEffect(()=>{if(quiet)return;const reloaded=reload.current??(reload.current=consumeInitialReload());const sectionIds=tabs.map(tab=>'section-'+tab);const requested=reloaded?reloadSection(sectionIds,first):location.hash.slice(1);const id=sectionIds.includes(requested)?requested:first;if(reloaded){history.scrollRestoration='manual';replaceNavigationUrl(location.pathname+location.search+'#'+id)}
  let stopped=false;const align=()=>{if(stopped)return;const section=document.getElementById(id);if(section)window.scrollTo({top:scrollY+section.getBoundingClientRect().top-(document.querySelector<HTMLElement>('.vertical-nav')?.offsetHeight||64),behavior:'instant'})};
  align();let replayFrame=0;const frame=requestAnimationFrame(()=>{align();if(reloaded)replayFrame=requestAnimationFrame(()=>{finishSectionRestore();window.dispatchEvent(new CustomEvent('ssn:section-change',{detail:{id:id.replace('section-','')}}))})});let settle=0;const settleSoon=()=>{clearTimeout(settle);settle=window.setTimeout(()=>{stopped=true;observer.disconnect()},600)};const observer=new ResizeObserver(()=>{align();settleSoon()});settleSoon();observer.observe(document.body);const nav=document.querySelector('.vertical-nav');if(nav)observer.observe(nav);const finish=window.setTimeout(()=>{stopped=true;observer.disconnect()},2500);
  const stop=()=>{stopped=true};window.addEventListener('keydown',stop,{once:true});window.addEventListener('wheel',stop,{passive:true,once:true});window.addEventListener('pointerdown',stop,{once:true});window.addEventListener('touchstart',stop,{passive:true,once:true});
  return()=>{clearTimeout(finish);clearTimeout(settle);window.removeEventListener('keydown',stop);observer.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(replayFrame);window.removeEventListener('wheel',stop);window.removeEventListener('pointerdown',stop);window.removeEventListener('touchstart',stop)};
 },[preview,slug,tabs.join()]);
 const title=(type:string)=>data.sections.find(s=>s.type===type)?.heading || displayedSections.find(s=>s.type===type)?.title;
 const events=slug==='ssnhacks'
  ? toHackathonEvents(data.hackathons||[],category)
  : toEvents(data.events,category,slug);
 const projects=toProjects(data.projects,category,slug);
 const empty=(id:string,_label:string,_text:string)=><PlannedSectionPreview type={id} title={title(id)} label={category} upcomingLimit={slug==='ssnhacks'&&id==='events'?3:undefined}/>;
 if(preview)return <div className="ssn-scroll-site vertical-portal">{projects.length?<section id="preview-projects" className="ssn-scroll-panel" aria-label={`${category} projects preview`}><ProjectsIsolated projects={projects} settled/></section>:null}</div>;
 const blocks:Record<string,()=>React.ReactNode>={
  tracks:()=><section key="tracks" id="section-tracks" className="learning-tracks community-extra" aria-label={`${category} learning tracks`}><div className="terminal-command extra-terminal">ssn@codingclub:~$ <b>tracks_</b></div><header className="extra-heading"><h2><em>//</em> <SectionHeadingText text="LEARNING TRACKS"/></h2><p>Step-by-step paths through topics, articles, videos and practice.</p></header><div className="learning-track-grid">{tracks.map(track=><a className="learning-track-card" key={track.slug} href={`/tracks/${track.slug}`}><span>{track.topicCount} {track.topicCount===1?'topic':'topics'}</span><h3>{track.title}</h3>{track.summary&&<p>{track.summary}</p>}<strong>Explore track <span aria-hidden="true">↗</span></strong></a>)}</div></section>,
  blogs:()=><section key="blogs" id="section-blogs" className="ssn-scroll-panel" aria-label={`${category} blogs`}><BlogsIsolated items={blogs} title={title("blogs")?.toUpperCase()}/></section>,
  dispatches:()=><ClubBroadcast key="dispatches" items={broadcastItems}/>,
  about:()=><AboutSection key="about" title={title('about')} about={data.about}/>,
  'q-and-a':()=><QuestionsBoard key="q-and-a" vertical={slug} title={title('q-and-a')} settings={data.questions} commentsConfig={data.questionsComments}/>,
  'find-people':()=><FindYourPeople key="find-people" links={data.findPeople||[]} title={title("find-people")}/>,
  'senior-tapes':()=><SeniorTapes key="senior-tapes" tapes={data.seniorTapes||[]} title={title("senior-tapes")}/>,
  'hackathon-calendar':()=><HackathonCalendar key="hackathon-calendar" title={title('hackathon-calendar')?.toUpperCase()} entries={(data.hackathons||[]).map(event=>({id:event.slug,title:event.title,date:event.date,endDate:event.endDate,registrationStartDate:event.registrationStartDate,registrationDeadline:event.registrationDeadline,duration:event.duration,durationUnit:event.durationUnit,url:event.url,source:event.organiser,description:event.description}))}/>,
  projects:()=>projects.length?<section key="projects" id="section-projects" className="ssn-scroll-panel" aria-label={`${category} projects`}><div className="vertical-project-surface"><ProjectsIsolated projects={projects} heading={title('projects')?.toUpperCase()} settled={arrived}/></div></section>:<div key="projects">{empty('projects','projects','Projects from this vertical will appear here soon.')}</div>,
  events:()=>events.length?<section key="events" id="section-events" className="ssn-scroll-panel" aria-label={`${category} events`}><EventsBooks events={events} heading={title('events')?.toUpperCase()} upcomingLimit={slug==='ssnhacks'?3:undefined}/></section>:<div key="events">{empty('events','events','No events scheduled yet. Check back soon.')}</div>,
  leaderboard:()=>liveLeaderboardUrl?<LiveLeaderboard key="leaderboard" url={liveLeaderboardUrl} initial={data.leaderboard} title={title('leaderboard')} label={category}/>:!(data.leaderboard?.boards||[]).some(b=>b.entries.length)?<PlannedSectionPreview key="leaderboard" type="leaderboard" title={title('leaderboard')} label={category}/>:<CodingLeaderboard key="leaderboard" title={title('leaderboard')} label={category} boards={data.leaderboard?.boards||[]}/>,
  'hall-of-fame':()=>!data.hallOfFame.length?<PlannedSectionPreview key="hall-of-fame" type="hall-of-fame" portraitLimit={slug==='open-source'?1:3} showSubmission={slug!=='open-source'} title={title('hall-of-fame')} label={category}/>:<HallOfFame portraitLimit={slug==='open-source'?1:3} showSubmission={slug!=='open-source'} key="hall-of-fame" title={title('hall-of-fame')} label={category} entries={toAchievements(data.hallOfFame)}/>,
  resources:()=><ResourceRoom key="resources" title={title('resources')} vertical={category} blogs={blogs} links={data.resources}/>,
  roadmap:()=>data.roadmap?<section key="roadmap" id="section-roadmap" className="vertical-roadmap-section" aria-label={`${category} learning roadmap`}><RoadmapJourney vertical={category} roadmap={data.roadmap} connections={roadmapConnections(data.roadmap,data.resources,tracks,displayedSections.some(s=>s.type==='resources'))} command={slug+'-roadmap_'}/></section>:<div key="roadmap">{empty('roadmap','roadmap','The learning roadmap is being written.')}</div>,
 };
 if(only)return <div className="ssn-scroll-site vertical-portal" data-vertical={slug}>{blocks[only]?.()}</div>;
 return <div className="ssn-scroll-site vertical-portal" data-vertical={slug}>
  <VerticalArrival slug={slug} tagline={data.about?.tagline}/>
  {tabs.map(type=>type.startsWith('custom-')?<div key={type} id={'section-'+type} className="portal-custom-section" aria-label={tabLabel(type,displayedSections)}>{custom?.[type]}</div>:blocks[type]?.())}
 </div>;
}
