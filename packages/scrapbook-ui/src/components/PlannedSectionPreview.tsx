"use client";
import dynamic from 'next/dynamic';
import ProjectsIsolated from './ProjectsIsolated';
import EventsBooks from './EventsBooks';
const CodingLeaderboard=dynamic(()=>import('./CommunityExtras').then(m=>m.CodingLeaderboard));
const HallOfFame=dynamic(()=>import('./CommunityExtras').then(m=>m.HallOfFame));
const ResourceRoom=dynamic(()=>import('./CommunityExtras').then(m=>m.ResourceRoom));
import type {ClubEvent,Project} from '../types';
import '../../styles/section-preview.css';
const RoadmapJourney=dynamic(()=>import('./RoadmapLab'),{ssr:false});
/** Explicitly empty design objects, rendered by the actual production components. */
export default function PlannedSectionPreview({type,title,label,upcomingLimit,roadmapMode,showSubmission=true,portraitLimit=3}:{type:string;title?:string;label:string;upcomingLimit?:number;roadmapMode?:'rail'|'road'|'sea';showSubmission?:boolean;portraitLimit?:number}){
 const explanation='Content coming soon. This is an empty design preview, not a published entry.';
 let content:React.ReactNode;
 if(type==='projects'){
  const projects:Project[]=Array.from({length:3},(_,i)=>({id:'empty-project-'+i,name:'Coming soon',tag:'AWAITING PUBLICATION',desc:explanation,color:['#f3d3a0','#b9d5c6','#d8c6e6'][i],dark:'#a58d70',icon:'layers',features:['Project details will appear here after publication.'],stack:[],category:label,note:explanation}));
  content=<section id="section-projects" className="ssn-scroll-panel" aria-label={label+' projects coming soon'}><div className="vertical-project-surface"><ProjectsIsolated projects={projects} heading={title?.toUpperCase()}/></div></section>;
 }else if(type==='events'){
  const events:ClubEvent[]=Array.from({length:3},(_,i)=>({id:'empty-event-'+i,title:'Coming soon',date:`2000-01-${String(1+i*3).padStart(2,'0')}`,time:'To be announced',venue:'To be announced',type:'Community',vertical:label,description:explanation,story:'The next event will take its place here once published.',image:'',accent:['#e6abc2','#9bc5af','#c7b6db'][i]}));
  content=<section id="section-events" className="ssn-scroll-panel" aria-label={label+' events coming soon'}><EventsBooks events={events} heading={title?.toUpperCase()} upcomingLimit={upcomingLimit} designPreview/></section>;
 }else if(type==='hall-of-fame'){
  content=<HallOfFame portraitLimit={portraitLimit} showSubmission={showSubmission} title={title} label={label} entries={Array.from({length:portraitLimit},(_,i)=>({id:'empty-award-'+i,team:'Coming soon',title:'Awaiting an achievement',event:'To be announced',year:'Coming soon',members:'',portraits:Array.from({length:1},()=>({name:'Your place here',image:''})),story:explanation,detail:'Published achievements and their photos will replace these empty frames.'}))}/>;
 }else if(type==='leaderboard'){
  content=<CodingLeaderboard title={title} label={label} designPreview boards={[{id:'empty-board',title:'Standings coming soon',period:'Awaiting publication',unit:'points',status:'active',entries:Array.from({length:3},(_,i)=>({id:'empty-place-'+i,name:'To be announced',score:0}))}]}/>;
 }else if(type==='resources')content=<ResourceRoom title={title} vertical={label} blogs={[]} links={[]}/>;
 else content=<section id="section-roadmap" className="vertical-roadmap-section"><RoadmapJourney vertical={label} roadmap={{mode:roadmapMode||(label==='AI / ML'?'sea':'road'),name:label,stops:Array.from({length:5},()=>({title:'Coming soon',summary:explanation,practice:'Learning resources will appear here.',prerequisites:'To be announced'}))}}/></section>;
 return <div className="local-design-preview"><aside className="local-design-preview-notice" role="status"><strong>CONTENT COMING SOON</strong><span>Awaiting publication. New content will appear here automatically.</span></aside>{content}</div>;
}
