'use client';
import SectionHeadingText from './SectionHeadingText';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';

import {Code2,BrainCircuit,ShieldCheck,Glasses,Palette,Megaphone,GitFork,Crown,ArrowUpRight,Heart,Star,Paperclip,MoveUpRight,Menu,X,Trophy,Rocket} from 'lucide-react';
import '../../styles/people.css';
/** One team on the People page (main site): its label and colour, and the people the CMS lists for it. */
export type Member={id:string;name:string;role:string;photo?:string;github?:string};
export type Team={id:string;name:string;tagline:string;color:string;icon:string;members:Member[]};
const icons={code:Code2,brain:BrainCircuit,shield:ShieldCheck,vr:Glasses,palette:Palette,megaphone:Megaphone,git:GitFork,crown:Crown,trophy:Trophy,rocket:Rocket};
function ropeYAt(fraction:number){const t=Math.max(0,Math.min(1,fraction))*2;return (t<=1?22*(1-t)**2+182*(1-t)*t+45*t*t:45*(2-t)**2-2*(2-t)*(t-1)+22*(t-1)**2)/95}
function Photo({person,index,x,width,top,imageInset,onStart,dragging}:{person:Member;index:number;x:number;width:number;top:number;imageInset:number;onStart:(e:React.PointerEvent<HTMLElement>,index:number)=>void;dragging:boolean}){
 const [failed,setFailed]=useState(false);const unnamed=person.name==='AR / VR team member';
 useEffect(()=>setFailed(false),[person.photo]);
 return <article className="people-polaroid people-draggable" data-dragging={dragging} onPointerDown={e=>onStart(e,index)} style={{left:x,top,width,'--portrait-image-height':`${Math.round((width-imageInset*2)*1.35)}px`, '--twist':`${[-3,2,-2,3,-1][index%5]}deg`} as React.CSSProperties} aria-label={`${person.name}, ${person.role}. Drag sideways along the string.`}>
 <span className="people-clip" aria-hidden="true"><i/><i/></span>
 <div className="people-photo">{!failed&&person.photo?<img src={person.photo} alt={`Portrait of ${person.name}`} draggable={false} loading="lazy" decoding="async" onError={()=>setFailed(true)}/>:<span className="people-fallback">{person.name.slice(0,1)}</span>}</div>
 <div className="people-caption"><strong>{unnamed?'':person.name}</strong><span>{person.role}</span></div></article>
}
function HangingPhotos({members,rowIndex}:{members:Member[];rowIndex:number}){
 const track=useRef<HTMLDivElement>(null);
 const [trackWidth,setTrackWidth]=useState(900);
 const [trackHeight,setTrackHeight]=useState(310);
 const [columns,setColumns]=useState(4);
 const [positions,setPositions]=useState<number[]>([]);
 const positionsRef=useRef<number[]>([]);
 const drag=useRef<{index:number;pointer:number;startX:number;original:number}|null>(null);
 const [active,setActive]=useState<number|null>(null);
 const count=members.length;
 const padding=trackWidth<700?12:20;
 // Reserve a full row of slots even when its last row has fewer people.
 const cardWidth=Math.max(56,Math.min(columns===3?140:168,(trackWidth-padding*2-(columns-1)*12)/columns));
 const maxX=Math.max(padding,trackWidth-padding-cardWidth);
 const initial=(i:number)=>padding+(count===1?0:i*(maxX-padding)/(count-1));
 useLayoutEffect(()=>{const el=track.current;if(!el)return;const measure=()=>{setTrackWidth(el.clientWidth);setColumns(window.matchMedia('(max-width:700px)').matches?3:4);const cards=Array.from(el.querySelectorAll<HTMLElement>('.people-polaroid'));const mobile=window.matchMedia('(max-width:700px)').matches;const ropeReserve=(mobile?58:76)*.7+(mobile?10:13);const bottom=Math.max(0,...cards.map(card=>card.offsetHeight+Math.ceil(card.offsetWidth*.06)));setTrackHeight(Math.ceil(ropeReserve+bottom+24));};const obs=new ResizeObserver(measure);obs.observe(el);el.querySelectorAll('.people-polaroid').forEach(card=>obs.observe(card));measure();return()=>obs.disconnect()},[members.length]);
 useLayoutEffect(()=>{const next=members.map((_,i)=>initial(i));positionsRef.current=next;setPositions(next)},[trackWidth,members,columns]);

 const onStart=(e:React.PointerEvent<HTMLElement>,index:number)=>{
  if(e.button!==0)return;
  e.preventDefault();e.stopPropagation();
  e.currentTarget.setPointerCapture(e.pointerId);
  drag.current={index,pointer:e.pointerId,startX:e.clientX,original:positionsRef.current[index]??initial(index)};
  setActive(index);
 };
 const onMove=(e:React.PointerEvent<HTMLDivElement>)=>{
  const d=drag.current;if(!d||e.pointerId!==d.pointer)return;
  const xs=positionsRef.current;
  const min=d.index===0?padding:xs[d.index-1]+cardWidth+7;
  const max=d.index===count-1?maxX:xs[d.index+1]-cardWidth-7;
  const desired=d.original+e.clientX-d.startX;
  const next=Math.min(Math.max(desired,min),Math.max(min,max));
  if(Math.abs(next-xs[d.index])>.15){const updated=[...xs];updated[d.index]=next;positionsRef.current=updated;setPositions(updated)}
 };
 const onEnd=(e:React.PointerEvent<HTMLDivElement>)=>{
  if(!drag.current||e.pointerId!==drag.current.pointer)return;
  drag.current=null;setActive(null);
  const node=e.target as HTMLElement;
  const captured=node.closest('.people-polaroid') as HTMLElement|null;
  if(captured?.hasPointerCapture(e.pointerId))captured.releasePointerCapture(e.pointerId);
 };
 return <div className="people-photo-row people-free-track" ref={track} style={{'--people-track-height':`${trackHeight}px`} as React.CSSProperties} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}>
 {members.map((person,i)=><Photo key={person.id} person={person} index={i} x={positions[i]??initial(i)} width={cardWidth} top={ropeYAt(((positions[i]??initial(i))+cardWidth/2)/trackWidth)*(columns===3?58:76)+(columns===3?10:13)} imageInset={columns===3?6:9} onStart={onStart} dragging={active===i}/>)}
 </div>
}
function Garland({index,color}:{index:number;color:string}){return <div className="people-garland" aria-hidden="true"><svg viewBox="0 0 1200 95" preserveAspectRatio="none"><path d="M0 22 Q300 91 600 45 T1200 22" fill="none" stroke="#806143" strokeWidth="3"/><path d="M0 19 Q300 88 600 42 T1200 19" fill="none" stroke="#b79b72" strokeWidth="1"/></svg>{Array.from({length:13},(_,i)=><span className="people-bulb" key={i} style={{left:`${i*8.1+1}%`,top:`${ropeYAt((i*8.1+1)/100)*100}%`, '--bulb-delay':`${((i*7+index*3)%13)*-.37}s`, '--bulb-duration':`${2.1+((i*5+index)%7)*.33}s`, '--light-color':color} as React.CSSProperties}/>)}</div>}
function Doodle({type}:{type:'plane'|'arrow'|'star'|'heart'|'spark'}){if(type==='plane')return <svg viewBox="0 0 140 115" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M15 45 127 8 87 103 64 64 15 45Z M64 64 127 8 M64 64 49 91 87 103"/><path d="M6 80 Q18 105 42 100" strokeDasharray="6 9"/></svg>;if(type==='arrow')return <svg viewBox="0 0 130 110" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M8 10 Q7 100 95 69 Q120 61 113 27 M92 37 113 22 126 44"/></svg>;if(type==='heart')return <Heart/>;if(type==='spark')return <span>✳</span>;return <Star/>}
function TeamRow({team,index}:{team:Team;index:number}){const [perRow,setPerRow]=useState(4);useLayoutEffect(()=>{const mq=window.matchMedia('(max-width:700px)');const update=()=>setPerRow(mq.matches?3:4);update();mq.addEventListener('change',update);return()=>mq.removeEventListener('change',update)},[]);const Icon=icons[team.icon as keyof typeof icons]||Code2;return <section className="people-team" id={team.id} aria-label={`${team.name} team`}><div className="people-team-label"><div className="people-label-paper" style={{'--team-color':team.color} as React.CSSProperties}><span className="people-label-tape"/><div className="people-label-name"><strong>{team.name}</strong><Icon size={38} strokeWidth={2}/></div><div className="people-label-underline"/></div><p>{team.tagline}</p><Doodle type="arrow"/></div><div className="people-team-members"><div className="people-member-strings">{Array.from({length:Math.ceil(team.members.length/perRow)},(_,row)=><div className="people-string-row" key={row} style={{'--member-count':Math.min(perRow,team.members.length-row*perRow)} as React.CSSProperties}><Garland index={index*3+row} color={team.color}/><HangingPhotos members={team.members.slice(row*perRow,row*perRow+perRow)} rowIndex={row}/></div>)}</div></div></section>}
export default function People({teams}:{teams:Team[]}){const [menuOpen,setMenuOpen]=useState(false);const [lightsOn,setLightsOn]=useState(true);const [query,setQuery]=useState('');const [selected,setSelected]=useState('all');const allTeams=teams;const visibleTeams=allTeams.filter(t=>(selected==='all'||t.id===selected)&&t.name.toLowerCase().includes(query.toLowerCase()));const root=useRef<HTMLElement>(null);useEffect(()=>{const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target)}}),{threshold:.13});root.current?.querySelectorAll('.people-team').forEach(el=>observer.observe(el));return()=>observer.disconnect()},[]);return <main id="top" className="people-page" data-lights={lightsOn ? "on" : "off"} ref={root}><div className="people-board"><div className="people-heading"><div className="people-heading-grid"><h1><em>//</em> <SectionHeadingText text="OUR PEOPLE"/></h1><div className="people-handwritten">Different people,<br/>same curiosity.<span className="pink-burst">✳</span></div><p>The people behind the projects,<br/>events and ideas — a team of<br/>learners, builders and dreamers.</p></div></div><div className="people-decoration people-deco-star"><Doodle type="star"/></div><div className="people-decoration people-deco-heart"><Doodle type="heart"/></div><div className="people-leaves left" aria-hidden="true"><i/><i/><i/><i/><i/></div><div className="people-search-panel"><label htmlFor="team-search">Find a vertical <span>↗</span></label><div className="people-search-controls"><input id="team-search" type="search" placeholder="Search Full Stack, AI / ML, Design..." value={query} onChange={e=>{setQuery(e.target.value);setSelected('all')}}/><select aria-label="Filter by vertical" value={selected} onChange={e=>{setSelected(e.target.value);setQuery('')}}><option value="all">All teams</option>{allTeams.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select>{(query||selected!=='all')&&<button type="button" onClick={()=>{setQuery('');setSelected('all')}}>Clear ×</button>}</div><button type="button" className="people-lights-toggle" aria-pressed={lightsOn} onClick={()=>setLightsOn(v=>!v)}>{lightsOn ? "✦ Fairy lights: ON" : "✧ Fairy lights: OFF"}</button><div className="people-search-hint">{visibleTeams.length} {visibleTeams.length===1?'section':'sections'} · drag a portrait sideways along its string</div></div><div id="teams" className="people-team-list">{!allTeams.length&&<p className="people-search-hint">Our team will be introduced here soon.</p>}{visibleTeams.map((team,i)=><TeamRow team={team} key={team.id} index={i}/>)}</div></div></main>}
