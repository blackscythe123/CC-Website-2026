"use client";
import {useCallback,useEffect,useRef} from 'react';
import {consumeInitialReload,replaceNavigationUrl,rememberVisibleSection,reloadSection,finishSectionRestore} from '@coding-club/scrapbook-ui/navigation-lifecycle';
import MakerStamp from '@coding-club/scrapbook-ui/MakerStamp';
import Landing from './Landing';
import PlannedSectionPreview from '@coding-club/scrapbook-ui/PlannedSectionPreview';
import dynamic from 'next/dynamic';
const ClubRoadmap=dynamic(()=>import('@coding-club/scrapbook-ui/RoadmapLab'));
import useSectionEntrances from './useSectionEntrances';
import Verticals from './Verticals';
import AboutLetter from './AboutLetter';
import People from './People';
import JoinUs from './JoinUs';
import ProjectsIsolated from './ProjectsIsolated';
import EventsBooks from './EventsBooks';
import BlogsIsolated from './BlogsIsolated';
import type {Blog} from '@coding-club/scrapbook-ui';
import type {ClubEvent,Project} from '@coding-club/scrapbook-ui/types';
import type {Roadmap} from '@coding-club/content-schema/sections';
import ClubSection from '@coding-club/scrapbook-ui/ClubSection';
import type {PortalSectionsData} from '@coding-club/scrapbook-ui/sections-view';
import type {Team} from '../lib/sections';
import {homePages,fallbackRoute} from '../lib/home-pages';
/** Every section shows real CMS content. The Club's own switches (content/club/sections.json) decide which club sections are on the page; the nav, the terminal and this page share one list (homePages). */
export default function ScrollHome({blogs,events,projects,teams,roadmap,club,clubSections,taglines}:{blogs:Blog[];events:ClubEvent[];projects:Project[];teams:Team[];roadmap:Roadmap|null;club:PortalSectionsData;clubSections:string[];taglines:Record<string,string>}){
const available={clubSections};
 const ids=homePages(available).map(([id])=>id);
 const reload=useRef<boolean|null>(null);
 useSectionEntrances();
 useEffect(()=>rememberVisibleSection(ids.map(id=>'section-'+id),'.ssn-global-navbar'),[ids.join()]);
 useEffect(()=>{const reloaded=reload.current??(reload.current=consumeInitialReload());const requested=reloaded?reloadSection(ids.map(id=>'section-'+id),'section-home'):window.location.hash.slice(1);const id=ids.map(id=>'section-'+id).includes(requested)?requested:'section-home';if(reloaded){replaceNavigationUrl(location.pathname+location.search+'#'+id);history.scrollRestoration='manual'}if(!id.startsWith('section-'))return;let frame=0,stopped=false;const align=()=>{if(stopped)return;const el=document.getElementById(id),nav=document.querySelector<HTMLElement>('.ssn-global-navbar');if(el)window.scrollTo({top:window.scrollY+el.getBoundingClientRect().top-(nav?.offsetHeight||46),behavior:'instant'})};let replayFrame=0;frame=requestAnimationFrame(()=>{align();if(reloaded)replayFrame=requestAnimationFrame(()=>{finishSectionRestore();window.dispatchEvent(new CustomEvent('ssn:section-change',{detail:{id:id.replace('section-','')}}))})});const observer=new ResizeObserver(align);observer.observe(document.body);const nav=document.querySelector('.ssn-global-navbar');if(nav)observer.observe(nav);const stop=()=>{stopped=true;observer.disconnect()};const finish=setTimeout(stop,2500);window.addEventListener('wheel',stop,{passive:true,once:true});window.addEventListener('pointerdown',stop,{once:true});window.addEventListener('touchstart',stop,{passive:true,once:true});return()=>{clearTimeout(finish);observer.disconnect();window.removeEventListener('wheel',stop);window.removeEventListener('pointerdown',stop);window.removeEventListener('touchstart',stop);cancelAnimationFrame(frame);cancelAnimationFrame(replayFrame)}},[]);
 const go=useCallback((route:string)=>{
  const id=route.replace(/^\//,'').replace(/^section-/,'')||'home';
  const el=document.getElementById('section-'+id);
  if(!el){window.location.assign(fallbackRoute(route));return;}
  // Exact section boundary, avoiding a visible strip of the previous section.
  const nav=document.querySelector<HTMLElement>('.ssn-global-navbar');
  const offset=nav?.getBoundingClientRect().height||66;
  const y=window.scrollY+el.getBoundingClientRect().top-offset;
  window.scrollTo({top:Math.max(0,y),behavior:'instant'});
  window.dispatchEvent(new CustomEvent('ssn:section-change',{detail:{id}}));
 },[]);
 const clubBlogs=blogs.filter(b=>b.id.startsWith('club/'));
 const blocks:Record<string,()=>React.ReactNode>={
  home:()=><section key="home" id="section-home" className="ssn-scroll-panel ssn-hero-panel"><Landing onNavigate={go} available={available}/></section>,
  about:()=><section key="about" id="section-about" className="ssn-scroll-panel"><AboutLetter about={clubSections.includes('about')?club.about:null}/></section>,
  verticals:()=><section key="verticals" id="section-verticals" className="ssn-scroll-panel"><Verticals taglines={taglines}/></section>,
  projects:()=>projects.length>0?<section key="projects" id="section-projects" className="ssn-scroll-panel"><ProjectsIsolated projects={projects}/></section>:<PlannedSectionPreview key="projects" type="projects" label="SSN Coding Club"/>,
  events:()=>events.length>0?<section key="events" id="section-events" className="ssn-scroll-panel"><EventsBooks events={events}/></section>:<PlannedSectionPreview key="events" type="events" label="SSN Coding Club"/>,
  blogs:()=><section key="blogs" id="section-blogs" className="ssn-scroll-panel"><BlogsIsolated items={blogs}/></section>,
  people:()=><section key="people" id="section-people" className="ssn-scroll-panel"><People teams={teams}/></section>,
  roadmap:()=>roadmap?<section key="roadmap" id="section-roadmap" className="vertical-roadmap-section" aria-label="SSN Coding Club roadmap"><ClubRoadmap vertical="Coding Club" roadmap={roadmap} command="club-roadmap_"/></section>:<PlannedSectionPreview key="roadmap" type="roadmap" label="Coding Club" roadmapMode="rail"/>,
  join:()=><section key="join" id="section-join" className="ssn-scroll-panel"><JoinUs/></section>,
 };
 return <div className="ssn-scroll-site">{ids.map(id=>blocks[id]?blocks[id]():<ClubSection key={id} type={id} data={club} blogs={clubBlogs} liveLeaderboardUrl="/api/leaderboard"/>)}<MakerStamp/></div>;
}
