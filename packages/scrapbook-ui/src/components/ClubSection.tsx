'use client';
import dynamic from 'next/dynamic';
import PlannedSectionPreview from './PlannedSectionPreview';
const HackathonCalendar=dynamic(()=>import('./HackathonCalendar'));
const FindYourPeople=dynamic(()=>import('./FindYourPeople'));
const SeniorTapes=dynamic(()=>import('./SeniorTapes'));
const QuestionsBoard=dynamic(()=>import('./QuestionsBoard'));
import AboutSection from './AboutSection';
const LiveLeaderboard=dynamic(()=>import('./LiveLeaderboard'));
const CodingLeaderboard=dynamic(()=>import('./CommunityExtras').then(m=>m.CodingLeaderboard));
const HallOfFame=dynamic(()=>import('./CommunityExtras').then(m=>m.HallOfFame));
const ResourceRoom=dynamic(()=>import('./CommunityExtras').then(m=>m.ResourceRoom));
import {toAchievements,type PortalSectionsData} from '../sections-view';
import type {Blog} from '../blog';
import '../../styles/new-section-layout.css';
const LABEL='Coding Club';
/**
 * One section of the Club on the main site (hall of fame, resources, leaderboard, hackathon calendar, senior tapes,
 * find your people, Q&A), drawn from the Club's own files (content/club/**) with the same components the vertical
 * portals use. Events, projects, roadmap and people have their own main-site layouts (see ScrollHome). Every section
 * shows an empty state until the Club publishes something; nothing here is sample content.
 * liveLeaderboardUrl: same-origin route that serves the latest content/club/leaderboard.json.
 */
export default function ClubSection({type,data,blogs=[],liveLeaderboardUrl}:{type:string;data:PortalSectionsData;blogs?:Blog[];liveLeaderboardUrl?:string}){
 const title=(t:string)=>{const section=data.sections.find(s=>s.type===t);return section?.heading || section?.title;};
 const blocks:Record<string,()=>React.ReactNode>={
  about:()=><AboutSection key="about" id="club-about" title={title('about')} about={data.about}/>,
  'q-and-a':()=><QuestionsBoard key="q-and-a" vertical="club" title={title('q-and-a')} settings={data.questions} commentsConfig={data.questionsComments}/>,
  'find-people':()=><FindYourPeople key="find-people" links={data.findPeople||[]} title={title('find-people')}/>,
  'senior-tapes':()=><SeniorTapes key="senior-tapes" tapes={data.seniorTapes||[]} title={title('senior-tapes')}/>,
  'hackathon-calendar':()=><HackathonCalendar key="hackathon-calendar" title={title('hackathon-calendar')?.toUpperCase()} entries={(data.hackathons||[]).map(event=>({id:event.slug,title:event.title,date:event.date,endDate:event.endDate,registrationStartDate:event.registrationStartDate,registrationDeadline:event.registrationDeadline,duration:event.duration,durationUnit:event.durationUnit,url:event.url,source:event.organiser,description:event.description}))}/>,
  leaderboard:()=>liveLeaderboardUrl?<LiveLeaderboard key="leaderboard" url={liveLeaderboardUrl} initial={data.leaderboard} title={title('leaderboard')} label={LABEL}/>:!(data.leaderboard?.boards||[]).some(b=>b.entries.length)?<PlannedSectionPreview key="leaderboard" type="leaderboard" title={title('leaderboard')} label={LABEL}/>:<CodingLeaderboard key="leaderboard" title={title('leaderboard')} label={LABEL} boards={data.leaderboard?.boards||[]}/>,
  'hall-of-fame':()=>!data.hallOfFame.length?<PlannedSectionPreview key="hall-of-fame" type="hall-of-fame" title={title('hall-of-fame')} label={LABEL}/>:<HallOfFame key="hall-of-fame" title={title('hall-of-fame')} label={LABEL} entries={toAchievements(data.hallOfFame)}/>,
  resources:()=><ResourceRoom key="resources" title={title('resources')} vertical={LABEL} blogs={blogs} links={data.resources}/>,
 };
 return <div className="club-section" data-section={type}>{blocks[type]?.()}</div>;
}
