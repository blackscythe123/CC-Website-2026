'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import gsap from 'gsap';
import {ArrowUpRight,ChevronLeft,ChevronRight,Play,Search,X} from 'lucide-react';
import SectionHeadingText from './SectionHeadingText';
import type {ResourceItem} from '../sections-view';
import TapeRackScene from './TapeRackScene';
import '../../styles/senior-tapes.css';
export type TapeEntry={id:string;title:string;description:string;source:string;url?:string;type:'article'|'video'};
const previews:TapeEntry[]=Array.from({length:4},(_,i)=>({id:'preview-'+i,title:['Senior interviews coming soon','More conversations to come','Fresh perspectives coming soon','Lessons worth sharing'][i],description:'Senior interviews and preparation links will appear here when they are published. Browse the tapes for a preview of the collection.',source:'COMING SOON',type:'video'}));
export default function SeniorTapes({resources}:{resources:ResourceItem[]}){
 const entries:TapeEntry[]=resources.length?resources.map(r=>({id:r.slug,title:r.title,description:r.description,source:r.source,url:r.url,type:r.type})):previews;
 const [query,setQuery]=useState(''),[searchOpen,setSearchOpen]=useState(false),[activeResult,setActiveResult]=useState(0);
 const words=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);const matches=entries.map((entry,index)=>({entry,index})).filter(({entry})=>words.every(word=>(entry.title+' '+entry.description+' '+entry.source).toLocaleLowerCase().includes(word)));
 const [selected,setSelected]=useState(0),[busy,setBusy]=useState(false);const root=useRef<HTMLElement>(null),surface=useRef<HTMLDivElement>(null),assembly=useRef({value:0}),release=useRef<ReturnType<typeof setTimeout>|null>(null);
 const index=Math.min(selected,entries.length-1),entry=entries[index];
 const choose=(next:number)=>{if(busy||entries.length<2||((next+entries.length)%entries.length)===index)return;setBusy(true);setSelected((next+entries.length)%entries.length);release.current=setTimeout(()=>setBusy(false),700)};
 useEffect(()=>()=>{if(release.current)clearTimeout(release.current)},[]);
 useLayoutEffect(()=>{const section=root.current;if(!section)return;let frame=0;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;const clamp=gsap.utils.clamp(0,1);
  const update=()=>{frame=0;const b=section.getBoundingClientRect(),h=innerHeight,nav=document.querySelector<HTMLElement>('.vertical-nav')?.offsetHeight||64,usable=h-nav;
   // Scroll is the only clock: start with the section visibly entering, settle at its aligned position,
   // hold through a little more travel, and reverse the same tape phases on either exit.
   const entrance=clamp((h-usable*.18-b.top)/(usable*.82));
   const exit=clamp((b.bottom-nav-usable*.12)/(usable*.62));
   assembly.current.value=reduced?1:Math.min(entrance,exit);
  };function schedule(){if(!frame)frame=requestAnimationFrame(update)}
  window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);window.addEventListener('ssn:section-change',schedule);schedule();return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('ssn:section-change',schedule)}},[]);

 useEffect(()=>{const el=surface.current;if(!el)return;const wheel=(e:WheelEvent)=>{if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();if(Math.abs(e.deltaX)>20&&!busy)choose(index+(e.deltaX>0?1:-1))};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel)},[index,busy,entries.length]);
 const drag=useRef<{id:number;x:number;y:number}|null>(null);
 return <section ref={root} id="section-senior-tapes" className="senior-tapes" aria-label="Senior interviews and preparation links">
  <header className="st-heading"><p>ssn@codingclub:~$ <b>senior-insights_</b></p><h2><em>//</em> <SectionHeadingText text="THE SENIOR TAPES"/></h2><p>Good stories. Great head starts.</p></header>
  <div className="st-search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setSearchOpen(false)}}><Search size={17}/><input type="search" role="combobox" aria-label="Search senior interviews and preparation links" aria-expanded={searchOpen&&!!query.trim()} aria-controls="senior-tape-results" aria-autocomplete="list" aria-activedescendant={searchOpen&&query.trim()&&matches[activeResult]?`tape-result-${activeResult}`:undefined} placeholder="Find an interview or preparation link…" value={query} onFocus={()=>setSearchOpen(true)} onChange={e=>{setQuery(e.target.value);setActiveResult(0);setSearchOpen(true)}} onKeyDown={e=>{if(e.key==='Escape'){setSearchOpen(false);return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setSearchOpen(true);setActiveResult(n=>Math.max(0,Math.min(matches.length-1,n+(e.key==='ArrowDown'?1:-1))));}if(e.key==='Enter'&&matches[activeResult]){e.preventDefault();const result=matches[activeResult];if(result.entry.url)window.open(result.entry.url,'_blank','noopener,noreferrer');else choose(result.index);setSearchOpen(false);}}}/>{query&&<button type="button" aria-label="Clear interview search" onClick={()=>{setQuery('');setSearchOpen(false)}}><X size={16}/></button>}{searchOpen&&!!query.trim()&&<ul className="st-search-results" id="senior-tape-results" role="listbox" aria-label="Matching interviews and resources">{matches.length?matches.map(({entry:result,index:resultIndex},i)=><li key={result.id} id={`tape-result-${i}`} role="option" aria-selected={i===activeResult} onMouseEnter={()=>setActiveResult(i)}>{result.url?<a href={result.url} target="_blank" rel="noopener noreferrer" onClick={()=>{choose(resultIndex);setSearchOpen(false)}}><span><strong>{result.title}</strong><small>{result.source} · opens in a new tab</small></span><ArrowUpRight size={17}/></a>:<button type="button" onClick={()=>{choose(resultIndex);setSearchOpen(false)}}><span><strong>{result.title}</strong><small>Coming soon · preview this tape</small></span><ChevronRight size={17}/></button>}</li>):<li className="st-no-results" role="option" aria-selected="false">No matching links. Try another word.</li>}</ul>}</div>
  <div className="st-player" ref={surface} onPointerDown={e=>{if(e.button===0&&!(e.target as HTMLElement).closest('button,a'))drag.current={id:e.pointerId,x:e.clientX,y:e.clientY}}} onPointerUp={e=>{const d=drag.current;drag.current=null;if(d&&d.id===e.pointerId&&Math.abs(e.clientX-d.x)>45&&Math.abs(e.clientX-d.x)>Math.abs(e.clientY-d.y)*1.4)choose(index+(e.clientX<d.x?1:-1))}} onPointerCancel={()=>{drag.current=null}}>
   <TapeRackScene entries={entries} selected={index} assembly={assembly} onSelect={choose}/>
   <button className="st-arrow st-prev" aria-label="Previous interview tape" onClick={()=>choose(index-1)} disabled={busy||entries.length<2}><ChevronLeft/></button><button className="st-arrow st-next" aria-label="Next interview tape" onClick={()=>choose(index+1)} disabled={busy||entries.length<2}><ChevronRight/></button>
  </div>
  <div className="st-details" key={entry.id} aria-live="polite">{entry.url?<><span className="st-source"><Play size={12}/>{entry.source}</span><h3 className="st-accessible-title">{entry.title}</h3><p>{entry.description}</p><a className="st-watch" href={entry.url} target="_blank" rel="noopener noreferrer">{entry.type==='video'?'Watch interview':'Open resource'} <ArrowUpRight size={19}/></a></>:<p className="st-empty">Senior interviews coming soon.</p>}</div>
  <nav className="st-controls" aria-label="Interview position"><span className="st-count">{String(index+1).padStart(2,'0')} / {String(entries.length).padStart(2,'0')}</span></nav>
 </section>;
}
