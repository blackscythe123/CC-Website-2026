'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import gsap from 'gsap';
import {ArrowUpRight,ChevronLeft,ChevronRight,Play} from 'lucide-react';
import SectionHeadingText from './SectionHeadingText';
import type {ResourceItem} from '../sections-view';
import TapeRackScene from './TapeRackScene';
import '../../styles/senior-tapes.css';
export type TapeEntry={id:string;title:string;description:string;source:string;url?:string;type:'article'|'video'};
const previews:TapeEntry[]=Array.from({length:4},(_,i)=>({id:'preview-'+i,title:['Senior interviews coming soon','More conversations to come','Fresh perspectives coming soon','Lessons worth sharing'][i],description:'Senior interviews and preparation links will appear here when they are published. Browse the tapes for a preview of the collection.',source:'COMING SOON',type:'video'}));
export default function SeniorTapes({resources}:{resources:ResourceItem[]}){
 const entries:TapeEntry[]=resources.length?resources.map(r=>({id:r.slug,title:r.title,description:r.description,source:r.source,url:r.url,type:r.type})):previews;
 const [selected,setSelected]=useState(0),[busy,setBusy]=useState(false);const root=useRef<HTMLElement>(null),surface=useRef<HTMLDivElement>(null),assembly=useRef({value:0}),replay=useRef<number|null>(null),release=useRef<ReturnType<typeof setTimeout>|null>(null);
 const index=Math.min(selected,entries.length-1),entry=entries[index];
 const choose=(next:number)=>{if(busy||entries.length<2||((next+entries.length)%entries.length)===index)return;setBusy(true);setSelected((next+entries.length)%entries.length);release.current=setTimeout(()=>setBusy(false),700)};
 useEffect(()=>()=>{if(release.current)clearTimeout(release.current)},[]);
 useLayoutEffect(()=>{const section=root.current;if(!section)return;let frame=0;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;const update=()=>{frame=0;const b=section.getBoundingClientRect(),h=innerHeight;const entrance=gsap.utils.clamp(0,1,(h*.9-b.top)/(h*.62)),exit=gsap.utils.clamp(0,1,(b.bottom-h*.15)/(h*.5)),arrival=replay.current===null?1:gsap.utils.clamp(0,1,(performance.now()-replay.current)/1200);assembly.current.value=reduced?1:Math.min(entrance,exit,arrival);if(arrival<1)schedule();else replay.current=null;};function schedule(){if(!frame)frame=requestAnimationFrame(update)}const navigate=(event:Event)=>{if((event as CustomEvent<{id:string}>).detail?.id==='senior-tapes'){replay.current=performance.now();schedule()}};window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);window.addEventListener('ssn:section-change',navigate);schedule();return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('ssn:section-change',navigate)}},[]);
 useEffect(()=>{const el=surface.current;if(!el)return;const wheel=(e:WheelEvent)=>{if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();if(Math.abs(e.deltaX)>20&&!busy)choose(index+(e.deltaX>0?1:-1))};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel)},[index,busy,entries.length]);
 const drag=useRef<{id:number;x:number;y:number}|null>(null);
 return <section ref={root} id="section-senior-tapes" className="senior-tapes" aria-label="Senior interviews and preparation links">
  <header className="st-heading"><p>ssn@codingclub:~$ <b>senior-insights_</b></p><h2><em>//</em> <SectionHeadingText text="THE SENIOR TAPES"/></h2><p>Good stories. Great head starts.</p></header>
  {!resources.length&&<p className="st-preview-note">CONTENT COMING SOON · Explore the interactive design below</p>}
  <div className="st-player" ref={surface} onPointerDown={e=>{if(e.button===0&&!(e.target as HTMLElement).closest('button,a'))drag.current={id:e.pointerId,x:e.clientX,y:e.clientY}}} onPointerUp={e=>{const d=drag.current;drag.current=null;if(d&&d.id===e.pointerId&&Math.abs(e.clientX-d.x)>45&&Math.abs(e.clientX-d.x)>Math.abs(e.clientY-d.y)*1.4)choose(index+(e.clientX<d.x?1:-1))}} onPointerCancel={()=>{drag.current=null}}>
   <TapeRackScene entries={entries} selected={index} assembly={assembly} onSelect={choose}/>
   <button className="st-arrow st-prev" aria-label="Previous interview tape" onClick={()=>choose(index-1)} disabled={busy||entries.length<2}><ChevronLeft/></button><button className="st-arrow st-next" aria-label="Next interview tape" onClick={()=>choose(index+1)} disabled={busy||entries.length<2}><ChevronRight/></button>
  </div>
  <div className="st-details" key={entry.id} aria-live="polite"><span className="st-source"><Play size={12}/>{entry.url?(entry.type==='video'?'VIDEO INTERVIEW':'PREPARATION LINK'):'INTERVIEWS COMING SOON'} · {entry.source}</span><h3 className="st-accessible-title">{entry.title}</h3><p>{entry.description}</p>{entry.url?<a className="st-watch" href={entry.url} target="_blank" rel="noopener noreferrer">{entry.type==='video'?'Watch interview':'Open resource'} <ArrowUpRight size={19}/></a>:<span className="st-unpublished">The first conversation is on its way</span>}</div>
  <nav className="st-controls" aria-label="Choose a senior interview"><span className="st-count">{String(index+1).padStart(2,'0')} / {String(entries.length).padStart(2,'0')}</span><div className="st-dots">{entries.map((item,i)=><button key={item.id} aria-label={`Select tape ${i+1}: ${item.title}`} aria-current={index===i?'true':undefined} disabled={busy} onClick={()=>choose(i)}/>)}</div><p>Swipe, drag or choose a tape</p></nav>
 </section>;
}
