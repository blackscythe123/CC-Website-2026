'use client';
import {useEffect,useLayoutEffect,useRef,useState,useId} from 'react';
import gsap from 'gsap';
import SectionHeadingText from './SectionHeadingText';
import {hackathonDateDetails,hackathonRunsOn} from './hackathon-dates';
import {ArrowUpRight,ChevronLeft,ChevronRight,X} from 'lucide-react';
import '../../styles/hackathon-calendar.css';
export type HackathonCalendarEntry={id:string;title:string;date:string;endDate?:string;registrationStartDate?:string;registrationDeadline?:string;duration?:number;durationUnit?:"hours"|"days";url:string;source?:string;description?:string};
const monthName=(date:Date)=>date.toLocaleDateString('en-GB',{month:'long',year:'numeric'});
const monthAt=(base:Date,offset:number)=>new Date(base.getFullYear(),base.getMonth()+offset,1);
const keyOf=(year:number,month:number,day:number)=>`${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
function MonthGrid({month,entries,selected,onSelect,passive=false}:{month:Date;entries:HackathonCalendarEntry[];selected:string|null;onSelect:(key:string)=>void;passive?:boolean}){
 const year=month.getFullYear(),m=month.getMonth(),offset=(new Date(year,m,1).getDay()+6)%7,days=new Date(year,m+1,0).getDate();
 const today=new Date(),todayKey=keyOf(today.getFullYear(),today.getMonth(),today.getDate());
 return <><div className="hc-paper-doodles" aria-hidden="true"><svg className="hc-doodle-star" viewBox="0 0 60 60"><path d="m30 5 5 17 19 1-15 11 5 19-15-11-16 10 6-18L5 22l19 1Z"/><path d="m49 7 5-5M56 17l4-1M40 4V0"/></svg><svg className="hc-doodle-spark" viewBox="0 0 50 50"><path d="M25 4v42M4 25h42M10 10l30 30M40 10 10 40"/></svg><svg className="hc-doodle-loop" viewBox="0 0 90 35"><path d="M3 26q14-24 29-11t-8 10q-9-10 18-12t37 7m-7-10 9 11-14 2"/></svg></div><div className="hc-page-brand" aria-hidden="true">— &nbsp; SSN Coding Club &nbsp; —</div><div className="hc-page-month">{monthName(month)}</div><div className="hc-weekdays" aria-hidden="true">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><span key={d}>{d}</span>)}</div><div className="hc-grid" role={passive?undefined:'group'} aria-label={passive?undefined:monthName(month)+' dates'}>{Array.from({length:42},(_,i)=>{
  const day=i-offset+1;if(day<1||day>days)return <span className="hc-blank" key={i}/>;
  const key=keyOf(year,m,day),items=entries.filter(e=>hackathonRunsOn(e,key)),n=items.length;
  const contents=<><span className="hc-day-number">{day}</span>{n>0&&<span className="hc-day-events" aria-hidden="true"><span className="hc-dots">{Array.from({length:Math.min(3,n)},(_,j)=><i key={j}/>)}</span><b>{n}</b></span>}</>;
  return passive?<span className={'hc-day '+(n?'has-events ':'')+((i%7>=5)?'is-weekend ':'')+(key===todayKey?'is-today ':'')+(selected===key?'is-selected':'')} key={key}>{contents}</span>:<button type="button" key={key} className={'hc-day '+(n?'has-events ':'')+((i%7>=5)?'is-weekend ':'')+(key===todayKey?'is-today ':'')+(selected===key?'is-selected':'')} aria-label={`${day} ${monthName(month)}, ${n} ${n===1?'hackathon':'hackathons'}`} aria-pressed={selected===key} aria-current={key===todayKey?'date':undefined} onClick={()=>onSelect(key)}>{contents}</button>;
 })}</div></>;
}
/** Pure presentation: the caller supplies published dated links; no external feed is invented here. */
export default function HackathonCalendar({entries,title='HACKATHON CALENDAR'}:{entries:HackathonCalendarEntry[];title?:string}){
 const goldId=useId().replaceAll(':','');
 const suppressClick=useRef(false);
 const [base]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
 const [offset,setOffset]=useState(0),[selected,setSelected]=useState<string|null>(null),[turning,setTurning]=useState(false),[direction,setDirection]=useState(1);
 const fit=useRef<HTMLDivElement>(null),scaled=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const box=fit.current,content=scaled.current;if(!box||!content)return;
  const update=()=>{const scale=Math.min(1,box.clientWidth/content.offsetWidth,(box.clientHeight-16)/content.offsetHeight);content.style.setProperty('--calendar-fit',String(Math.max(.1,scale)))};
  const observer=new ResizeObserver(update);observer.observe(box);observer.observe(content);update();return()=>observer.disconnect();
 },[]);
 const root=useRef<HTMLElement>(null),surface=useRef<HTMLDivElement>(null),leaf=useRef<HTMLDivElement>(null),phase=useRef({value:0}),monthOffset=useRef(0),directionRef=useRef(1),busy=useRef(false),tween=useRef<gsap.core.Tween|null>(null);
 const month=monthAt(base,offset),next=monthAt(base,offset+direction);
 const safeEntries=entries.filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&/^https:\/\//i.test(e.url));
 const selectedEntries=safeEntries.filter(e=>selected!==null&&hackathonRunsOn(e,selected));
 const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const paint=()=>{const page=leaf.current;if(!page)return;const strips=Array.from(page.querySelectorAll<HTMLElement>('.hc-curl-strip'));const size=page.clientHeight/Math.max(1,strips.length),p=phase.current.value;let y=0,z=0;strips.forEach((strip,i)=>{const angle=directionRef.current*(Math.PI*p+Math.sin(Math.PI*p)*.8*(i/strips.length));strip.style.height=(size+1)+'px';strip.style.transform=`translate3d(0,${y}px,${z}px) rotateX(${angle*180/Math.PI}deg)`;const print=strip.querySelector<HTMLElement>('.hc-strip-print');if(print){print.style.height=page.clientHeight+'px';print.style.top=(-i*size)+'px'}y+=Math.cos(angle)*size;z+=Math.sin(angle)*size})};
 const begin=(dir:number)=>{if(busy.current)return false;directionRef.current=dir;setDirection(dir);phase.current.value=0;setTurning(true);return true};
 const finish=(complete:boolean)=>{
  busy.current=true;tween.current?.kill();
  tween.current=gsap.to(phase.current,{value:complete?1:0,duration:reduce()?0:.42,ease:'power2.out',onUpdate:paint,onComplete:()=>{if(complete){monthOffset.current+=directionRef.current;setOffset(monthOffset.current);setSelected(null)}phase.current.value=0;busy.current=false;setTurning(false)}});
 };
 const turn=(dir:number)=>{if(!begin(dir))return;busy.current=true;finish(true)};
 useEffect(()=>{
  const el=surface.current;if(!el)return;let wheelTimer:ReturnType<typeof setTimeout>|undefined,gesture=false;
  let drag:{id:number;x:number;y:number;moved:boolean}|null=null;
  const wheel=(event:WheelEvent)=>{
   if(event.ctrlKey||Math.abs(event.deltaX)<=Math.abs(event.deltaY)||Math.abs(event.deltaX)<.5)return;
   event.preventDefault();if(busy.current)return;
   if(!gesture){if(!begin(event.deltaX>0?1:-1))return;gesture=true}
   const pixels=event.deltaX*(event.deltaMode===1?16:event.deltaMode===2?el.clientWidth:1);
   phase.current.value=Math.max(0,Math.min(1,phase.current.value+pixels*directionRef.current/Math.max(180,el.clientWidth*.55)));paint();
   clearTimeout(wheelTimer);wheelTimer=setTimeout(()=>{gesture=false;finish(phase.current.value>.12)},140);
  };
  const down=(event:PointerEvent)=>{if(event.button!==0||busy.current||gesture||(event.target as HTMLElement).closest('.hc-month-controls button,a'))return;drag={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false}};
  const move=(event:PointerEvent)=>{if(!drag||drag.id!==event.pointerId)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;const lift=Math.abs(dy)>Math.abs(dx)?-dy:-dx;if(!drag.moved){if(Math.abs(lift)<7)return;if(!begin(lift>0?1:-1))return;drag.moved=true;el.setPointerCapture(event.pointerId)}event.preventDefault();phase.current.value=Math.max(0,Math.min(1,lift*directionRef.current/Math.max(130,el.clientHeight*.65)));paint()};
  const up=(event:PointerEvent)=>{if(!drag||drag.id!==event.pointerId)return;const moved=drag.moved;if(moved&&event.type!=='pointercancel'){suppressClick.current=true;setTimeout(()=>{suppressClick.current=false},0);}drag=null;if(el.hasPointerCapture(event.pointerId))el.releasePointerCapture(event.pointerId);if(moved)finish(event.type!=='pointercancel'&&phase.current.value>.18)};
  el.addEventListener('wheel',wheel,{passive:false});el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  return()=>{clearTimeout(wheelTimer);tween.current?.kill();el.removeEventListener('wheel',wheel);el.removeEventListener('pointerdown',down);el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',up)};
 },[]);
 useLayoutEffect(()=>{
  const section=root.current;if(!section||reduce())return;let frame=0,replay:number|null=null;
  const context=gsap.context(()=>{const pieces=section.querySelectorAll('[data-calendar-piece]');gsap.set(pieces,{opacity:0,x:(_,el)=>(el.classList.contains('hc-link-panel')?1:-1)*Math.min(innerWidth*.85,1000),y:0,rotation:0});},section);
  const pieces=Array.from(section.querySelectorAll<HTMLElement>('[data-calendar-piece]'));
  const update=()=>{frame=0;const box=section.getBoundingClientRect(),h=innerHeight;const entry=gsap.utils.clamp(0,1,(h*.88-box.top)/(h*.65)),exit=gsap.utils.clamp(0,1,(box.bottom-h*.16)/(h*.58)),arrival=replay===null?1:gsap.utils.clamp(0,1,(performance.now()-replay)/1000);if(arrival<1)schedule();else replay=null;const progress=Math.min(entry,exit,arrival);pieces.forEach(piece=>{gsap.set(piece,{opacity:progress,x:(piece.classList.contains('hc-link-panel')?1:-1)*Math.min(innerWidth*.85,1000)*(1-progress),y:0,rotation:0})})};
  function schedule(){if(!frame)frame=requestAnimationFrame(update)}
  const navigate=(event:Event)=>{if((event as CustomEvent<{id:string}>).detail?.id==='hackathon-calendar'){replay=performance.now();schedule()}};
  window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);window.addEventListener('ssn:section-change',navigate);schedule();
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('ssn:section-change',navigate);context.revert()};
 },[]);
 useEffect(()=>{if(!selected)return;const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setSelected(null)};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape)},[selected]);
 const selectedLabel=selected?new Date(selected+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}):'';
 return <section ref={root} id="section-hackathon-calendar" className="hackathon-calendar" aria-label="Hackathon calendar">
 <header className="hc-heading"><p>ssn@codingclub:~$ <b>hackathons_</b></p><h2><em>//</em> <SectionHeadingText text={title}/></h2><span>Find your next challenge. Pick a date to explore.</span></header>
 <div className="hc-layout">
 <div className="hc-calendar-fit" ref={fit}><div className="hc-calendar-scale" ref={scaled}><div className="hc-object" data-calendar-piece><div className="hc-stand" aria-hidden="true"/><div className="hc-paper-stack" aria-hidden="true"/>
 <div ref={surface} className="hc-paper" onClickCapture={e=>{if(suppressClick.current){suppressClick.current=false;e.preventDefault();e.stopPropagation()}}} onKeyDown={e=>{if(e.key==='ArrowRight'){e.preventDefault();turn(1)}if(e.key==='ArrowLeft'){e.preventDefault();turn(-1)}}}>
 <span className="hc-month-tab" aria-hidden="true">{month.toLocaleDateString('en-GB',{month:'short'}).toUpperCase()}</span><div className="hc-month-controls"><button aria-label="Previous calendar month" onClick={()=>turn(-1)} disabled={turning}><ChevronLeft/></button><button className="hc-today" onClick={()=>{if(turning)return;setOffset(0);monthOffset.current=0;setSelected(null)}} disabled={turning}>Today</button><button aria-label="Next calendar month" onClick={()=>turn(1)} disabled={turning}><ChevronRight/></button></div>
 <div className="hc-page-under" inert={turning||undefined}><MonthGrid month={turning?next:month} entries={safeEntries} selected={selected} onSelect={setSelected}/></div>
 {turning&&<div ref={leaf} className="hc-turn-leaf" aria-hidden="true" inert>{Array.from({length:16},(_,i)=><div className="hc-curl-strip" key={i} style={{top:0,height:`${100/16}%`,transform:`translateY(${i*100}%)`}}><div className="hc-strip-front"><div className="hc-strip-print" style={{height:'1600%',top:`${-i*100}%`}}><MonthGrid month={month} entries={safeEntries} selected={selected} onSelect={()=>{}} passive/></div></div><div className="hc-strip-back"/></div>)}</div>}
 <div className="hc-page-foot"><span>● A dot marks a hackathon · the number shows how many</span><span className="hc-curl" aria-hidden="true"/></div>
 </div><div className="hc-rings" aria-hidden="true">{Array.from({length:4},(_,i)=><span className="hc-gold-ring" key={i}><svg viewBox="0 0 60 100"><defs><linearGradient id={goldId+'-gold-'+i} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#7d541a"/><stop offset=".22" stopColor="#d0a34e"/><stop offset=".44" stopColor="#fff0b4"/><stop offset=".62" stopColor="#d9b164"/><stop offset=".82" stopColor="#a27329"/><stop offset="1" stopColor="#f0cf85"/></linearGradient></defs><ellipse cx="30" cy="79" rx="15" ry="10" fill="#c7b490"/><ellipse cx="30" cy="79" rx="10" ry="6" fill="#4a3c26"/><path d="M30 79C10 80 10 13 28 10C49 7 48 70 30 79" fill="none" stroke="#8a6229" strokeWidth="12"/><path d="M30 78C12 79 12 14 28 11C47 8 46 69 30 78" fill="none" stroke={'url(#'+goldId+'-gold-'+i+')'} strokeWidth="10"/><path d="M24 16C15 27 16 53 21 66" fill="none" stroke="#fff5cb" strokeOpacity=".75" strokeWidth="2" strokeLinecap="round"/></svg></span>)}</div>
 <p className="hc-gesture-hint">Lift the page up and over · swipe sideways on your trackpad · use the arrows</p><p className="hc-live-month" role="status" aria-live="polite">{monthName(month)}</p>
 </div>
 </div></div>
 <aside className="hc-link-panel" data-calendar-piece aria-label="Hackathons on the selected date">
 {selected?<><button className="hc-close-day" aria-label="Close selected date" onClick={()=>setSelected(null)}><X size={18}/></button><span className="hc-ticket-clip" aria-hidden="true"/><span className="hc-panel-eyebrow">{selectedLabel}</span><h3>Hackathons on this date</h3><p className="hc-panel-count">{selectedEntries.length} {selectedEntries.length===1?'hackathon':'hackathons'} on this date</p>{selectedEntries.length?<ul>{selectedEntries.map(item=><li key={item.id}><a href={item.url} target="_blank" rel="noopener noreferrer"><span><strong>{item.title}</strong><small>{item.source||'Visit organiser website'} · opens in a new tab</small>{hackathonDateDetails(item).map(row=><small className="hc-event-date" key={row.label}><b>{row.label}:</b> {row.value}</small>)}{item.description&&<span className="hc-event-description">{item.description}</span>}</span><ArrowUpRight size={21}/></a></li>)}</ul>:<p className="hc-no-events">No hackathons listed for this day yet. Try another marked date.</p>}</>:<><span className="hc-ticket-clip" aria-hidden="true"/><span className="hc-panel-eyebrow">MAKE ROOM FOR SOMETHING NEW</span><h3>A date. A team.<br/>Your next big idea.</h3><p>Select a date to see its hackathons and open their registration pages.</p>{safeEntries.length===0&&<p className="hc-no-events">Hackathon links are coming soon. You can still flip through the calendar.</p>}</>}
 </aside>
 </div></section>;
}
