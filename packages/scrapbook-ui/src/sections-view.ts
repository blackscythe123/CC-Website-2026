// Maps CMS-managed section items (content-schema/sections) onto the shapes the scrapbook components draw.
// Colours and icons are decoration chosen here; every word comes from the content files.
import type {EventItem,ProjectItem,HallOfFameItem,ResourceItem,Leaderboard,Roadmap,SectionType,ConfigSectionType,HackathonItem,SeniorTapeItem,FindPeopleItem,QuestionsConfig,AboutConfig} from '@coding-club/content-schema/sections';
import type {CommentsConfig} from '@coding-club/content-render';
import type {ClubEvent,Project} from './types';

export type {EventItem,ProjectItem,HallOfFameItem,ResourceItem,Leaderboard,Roadmap,SectionType};

/** What a vertical portal home receives from the server (see content-render/sections loadPortalSections). */
export type PortalSectionsData={
 sections:{type:ConfigSectionType;title?:string;heading?:string}[];
 events:EventItem[];
 projects:ProjectItem[];
 hallOfFame:HallOfFameItem[];
 resources:ResourceItem[];
 hackathons:HackathonItem[];
 seniorTapes:SeniorTapeItem[];
 findPeople:FindPeopleItem[];
 leaderboard:Leaderboard|null;
 roadmap:Roadmap|null;
 questions:QuestionsConfig|null;
 about:AboutConfig|null;
 questionsComments:CommentsConfig|null;
};
export const EMPTY_SECTIONS:PortalSectionsData={sections:[],events:[],projects:[],hallOfFame:[],resources:[],hackathons:[],seniorTapes:[],findPeople:[],leaderboard:null,roadmap:null,questions:null,about:null,questionsComments:null};

/**
 * Configured anchor order; legacy configurations keep Blogs first. AI/ML and Cyber updates follow Blogs.
 * customTypes: the portal's own blocks that exist in its code (apps/<portal>/src/custom-sections.tsx). A "custom-…"
 * entry in sections.json shows only when the app really has that block, so a stale entry never leaves a dead link.
 */
export function portalTabs(slug:string,sections:{type:string}[],customTypes:readonly string[]=[],includeTracks=false):string[]{
 const configured=sections.map(s=>s.type).filter(type=>!type.startsWith('custom-')||customTypes.includes(type));
 const ordered=configured.includes('blogs')?configured:['blogs',...configured];
 return [...ordered.flatMap(type=>type==='blogs'&&(slug==='ai-ml'||slug==='cybersecurity')?['blogs','dispatches']:[type]),...(includeTracks?['tracks']:[])];
}

const palette=[['#f6bfc8','#b86d7d'],['#c9ddbd','#5f8a4f'],['#d3c8e5','#7a68a3'],['#f0d992','#a08530'],['#c7ddef','#4f7ea6'],['#f8c19b','#b4693a'],['#b4e5da','#3f8a7a'],['#f4b5cc','#a85878']];
const verticalIcon:Record<string,string>={'ai-ml':'brain','ar-vr-game-dev':'gamepad','competitive-programming':'trophy',cybersecurity:'shield',ssnhacks:'rocket','design-ui-ux':'palette','full-stack':'layers','open-source':'git'};

export function toProjects(items:ProjectItem[],category:string,vertical:string):Project[]{
 return items.map((p,i)=>{const [color,dark]=palette[i%palette.length];return {id:p.slug,name:p.title,tag:p.tagline,desc:p.summary,color,dark,icon:verticalIcon[vertical]||'rocket',features:p.features,stack:p.stack,category,note:p.note||(p.status==='completed'?'shipped.':'in progress.'),url:p.url};});
}

const kindLabel:Record<EventItem['kind'],ClubEvent['type']>={workshop:'Workshop',talk:'Talk',design:'Design',hackathon:'Hackathon',competition:'Competition',community:'Community'};
const kindAccent:Record<EventItem['kind'],string>={workshop:'#f59abf',talk:'#83d9b0',design:'#bb8beb',hackathon:'#ffb16c',competition:'#a9a0ed',community:'#ffd36d'};
const verticalPoster:Record<string,string>={'ai-ml':'ai','ar-vr-game-dev':'ar','competitive-programming':'cp',cybersecurity:'cyber',ssnhacks:'ssnhacks','design-ui-ux':'design','full-stack':'fullstack','open-source':'open',club:'capture'};

/** "17:30" → "5:30 PM" (club time, IST). */
export function clockText(time?:string){if(!time)return 'Time to be announced';const [h,m]=time.split(':').map(Number);return `${(h%12)||12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`;}

export function toEvents(items:(EventItem&{scope?:string})[],category:string,vertical:string):ClubEvent[]{
 return items.map(e=>({id:e.slug,title:e.title,date:e.date,endDate:e.endDate,time:clockText(e.time),venue:e.venue,type:kindLabel[e.kind],vertical:category,description:e.summary,story:e.body||undefined,image:e.poster||`/event-posters/${verticalPoster[e.scope||vertical]||'capture'}.svg`,accent:kindAccent[e.kind],link:e.registrationUrl,startTime:e.time||undefined}));
}

/** SSN Hacks uses the calendar collection for its three upcoming books. */
export function toHackathonEvents(items: HackathonItem[], category: string): ClubEvent[] {
 return items.map(item => ({
  id: item.slug,
  title: item.title,
  date: item.date,
  endDate: item.endDate,
  time: clockText(),
  venue: '',
  type: 'Hackathon',
  vertical: category,
  description: item.description || '',
  story: item.body || undefined,
  image: '/event-posters/ssnhacks.svg',
  accent: kindAccent.hackathon,
  link: item.url,
 }));
}

export type AchievementPortrait={name:string;image:string;position?:string};
export type Achievement={id:string;team:string;title:string;event:string;year:string;members:string;portraits:AchievementPortrait[];story:string;detail:string};
export function toAchievements(items:HallOfFameItem[]):Achievement[]{
 return items.map(a=>({id:a.slug,team:a.team||a.people.map(p=>p.name).join(' · '),title:a.result,event:a.event,year:a.year,members:a.people.map(p=>p.name).join(' · '),portraits:a.people.map(p=>({name:p.name,image:p.photo||''})),story:a.summary,detail:a.body}));
}

/** The portal home (and its /verticals preview). Section links and aria-current only make sense there. */
export function isPortalHomeRoute(path:string):boolean{return path==='/'||path.startsWith('/verticals/')}

/** Nav label: the CMS title, else the type in words ("custom-ar-viewer" → "ar viewer"). */
export function tabLabel(type:string,sections:{type:string;title?:string}[]):string{
 if(type==='dispatches')return 'updates';
 return (sections.find(s=>s.type===type)?.title||type.replace(/^custom-/,'').replaceAll('-',' ')).toLowerCase();
}
