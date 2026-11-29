"use client";
import {useEffect,useLayoutEffect,useRef,useState,useId,type ReactNode} from 'react';
import gsap from 'gsap';
import {Trophy,Medal,Star,Code2,ArrowUpRight,Search,Bookmark,BookOpen,Play,ExternalLink,X,ChevronRight,GitBranch,BrainCircuit,ChartNoAxesColumnIncreasing,Library,Check,ShieldCheck} from 'lucide-react';
import SectionHeadingText from './SectionHeadingText';
import './RoyalHall.css';
import OptimizedDecorImage from './OptimizedDecorImage';
import type {Blog} from '../blog';
import {rankEntries} from '@coding-club/content-schema/sections';
import type {LeaderboardBoard,ResourceItem} from '@coding-club/content-schema/sections';
import type {Achievement,AchievementPortrait} from '../sections-view';

function useReveal(key:string=''){
 const ref=useRef<HTMLElement>(null);
 useEffect(()=>{const node=ref.current;if(!node)return;const observer=new IntersectionObserver(entries=>{if(entries[0].isIntersecting){node.setAttribute('data-artwork-ready','true');observer.disconnect()}},{rootMargin:'600px'});observer.observe(node);return()=>observer.disconnect()},[]);
 useLayoutEffect(()=>{const root=ref.current;if(!root||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 let drawerAssembly:gsap.core.Timeline|null=null;let hallAssembly:gsap.core.Timeline|null=null;let leagueAssembly:gsap.core.Timeline|null=null;
 const ctx=gsap.context(()=>{
  const drawers=Array.from(root.querySelectorAll<HTMLElement>('[data-shelf-part]'));if(drawers.length){drawerAssembly=gsap.timeline({paused:true});drawers.forEach((node,i)=>{gsap.set(node,{x:i%2?360:-360,y:i===1?-75:70,z:100,rotationY:i%2?-32:32,rotation:i%2?12:-12,autoAlpha:0});drawerAssembly!.to(node,{x:0,y:0,z:0,rotation:0,rotationY:0,autoAlpha:1,duration:1.05,ease:'none'},i*.18)});const decor=root.querySelector('[data-cabinet-decor]');if(decor){gsap.set(decor,{x:-120,y:-95,rotation:-7,autoAlpha:0});drawerAssembly.to(decor,{x:0,y:0,rotation:0,autoAlpha:1,duration:1.25,ease:'none'},.24)}}
  const scenes=Array.from(root.querySelectorAll<HTMLElement>('[data-honour-scene]'));if(scenes.length){hallAssembly=gsap.timeline({paused:true});scenes.forEach((scene,row)=>{const royalGroup=root.classList.contains('royal-hall');const nodes=Array.from(scene.querySelectorAll<HTMLElement>(royalGroup?'.royal-window,.royal-pilaster,.royal-base':'[data-award-part]'));if(row%2)nodes.reverse();nodes.forEach((node,i)=>{const royal=root.classList.contains('royal-hall');gsap.set(node,{x:royal?0:(row%2?190:-190),y:royal?55:0,autoAlpha:0});hallAssembly!.to(node,{x:0,y:0,autoAlpha:1,duration:1.05,ease:'none'},royal?0:row*.1+i*.12)})})}
  const blocks=Array.from(root.querySelectorAll<HTMLElement>('.podium-block'));const medals=Array.from(root.querySelectorAll<HTMLElement>('.league-medal'));const board=root.querySelector('.league-score-sheet');if(blocks.length&&board){leagueAssembly=gsap.timeline({paused:true});blocks.forEach((block,i)=>{gsap.set(block,{scaleY:.035,autoAlpha:0,transformOrigin:'50% 100%'});leagueAssembly!.to(block,{scaleY:1,autoAlpha:1,duration:1.2,ease:'none'},i*.14)});medals.forEach((medal,i)=>{gsap.set(medal,{y:65,scale:.6,autoAlpha:0});leagueAssembly!.to(medal,{y:0,scale:1,autoAlpha:1,duration:.8,ease:'none'},.35+i*.14)});gsap.set(board,{x:160,autoAlpha:0});leagueAssembly.to(board,{x:0,autoAlpha:1,duration:1,ease:'none'},.18);const rows=board.querySelectorAll('tbody tr');gsap.set(rows,{x:70,autoAlpha:0});leagueAssembly.to(rows,{x:0,autoAlpha:1,duration:.6,stagger:.1,ease:'none'},.45)}
 },root);
 // Use the same entry / hold / exit windows as the homepage scrapbook sections.
 // Timeline progress is a scroll position, never a queued play/reverse animation.
 let frame=0,replayStart:number|null=null,gridX=0,gridY=0;
 const clamp=(value:number)=>gsap.utils.clamp(0,1,value);
 const render=()=>{
  frame=0;const box=root.getBoundingClientRect(),height=innerHeight;
  const entry=clamp((height*.78-box.top)/(height*.68));
  const exit=clamp((box.bottom-height*.20)/(height*.56));
  const arrival=replayStart===null?1:clamp((performance.now()-replayStart)/950);
  if(arrival===1)replayStart=null;else schedule();
  const progress=Math.min(entry,exit,arrival);
  drawerAssembly?.progress(progress).pause();hallAssembly?.progress(progress).pause();leagueAssembly?.progress(progress).pause();
  const grid=root.querySelector<HTMLElement>('.resource-card-grid');
  const drawer=root.querySelector<HTMLElement>('.resource-drawer-slot.is-chosen');
  if(grid&&drawer){
   // Keep layout fixed while the whole collection travels to/from its actual drawer.
   // Separate from the click-flight animation on individual cards.
   const target=grid.getBoundingClientRect(),source=drawer.getBoundingClientRect();
   const left=target.left-gridX,top=target.top-gridY;
   gridX=(source.left+source.width*.55-left)*(1-progress);
   gridY=(source.top+source.height*.35-top)*(1-progress);
   gsap.set(grid,{x:gridX,y:gridY,scale:.07+.93*progress,autoAlpha:progress,transformOrigin:'0% 0%'});
  }
 };
 function schedule(){if(!frame)frame=requestAnimationFrame(render)}
 const navigate=(event:Event)=>{const id=(event as CustomEvent<{id:string}>).detail?.id;if(root.id==='section-'+id){replayStart=performance.now();render()}};
 window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);window.addEventListener('ssn:section-change',navigate);
 const observer=new ResizeObserver(schedule);observer.observe(root);
 const changes=new MutationObserver(schedule);changes.observe(root,{childList:true,subtree:true});
 render();
 return()=>{window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('ssn:section-change',navigate);observer.disconnect();changes.disconnect();cancelAnimationFrame(frame);const grid=root.querySelector('.resource-card-grid');if(grid)gsap.set(grid,{clearProps:'transform,opacity,visibility,transformOrigin'});ctx.revert()};
 },[key]);return ref;
}
function Heading({command,title,children}:{command:string;title:string;children:ReactNode}){return <><div className="terminal-command extra-terminal">ssn@codingclub:~$ <b>{command}</b><i aria-hidden="true">▍</i></div><header className="extra-heading"><h2><em>//</em> <SectionHeadingText text={title}/></h2><p>{children}</p></header></>}
function Dialog({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=ref.current;if(!node)return;const previous=document.body.style.overflow;node.showModal();document.body.style.overflow='hidden';return()=>{node.close();document.body.style.overflow=previous}},[]);
 return <dialog ref={ref} className="extra-dialog" aria-label={title} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}><div className="extra-dialog-paper"><button className="extra-close" onClick={onClose} aria-label="Close details"><X size={20}/></button>{children}</div></dialog>;
}
/** Leaderboard boards from the CMS (content/verticals/<v>/leaderboard.json). Rank is computed, never stored. */
export function CodingLeaderboard({title,label,boards,designPreview=false}:{title?:string;label:string;boards:LeaderboardBoard[];designPreview?:boolean}){
  const visible=boards.filter(b=>b.entries.length>0);const ordered=[...visible.filter(b=>b.status==='active'),...visible.filter(b=>b.status!=='active')];
  const [boardId,setBoardId]=useState(ordered[0]?.id||'');const board=ordered.find(b=>b.id===boardId)||ordered[0];const ref=useReveal(board?.id||'');
  const rows=board?rankEntries(board.entries):[];const podium=[1,0,2].filter(i=>i<rows.length);
  return <section id="section-leaderboard" className="community-extra coding-league" ref={ref} aria-label={`${label} leaderboard`}>
  <Heading command="rankings" title={(title||'THE LEADERBOARD').toUpperCase()}>Solve. Build. Compete. Climb the leaderboard.<br/>A little friendly competition goes a long way.</Heading>
  {!board?<EmptyShelf text="No standings published yet. Check back after the next contest."/>:<div className="league-layout"><div className="podium-scene"><p className="extra-handwritten podium-note">Good work,<br/>higher places. ↘</p><div className="podium-steps">{podium.map((index)=>{const person=rows[index];return <div key={index} className={'podium-unit podium-'+(index+1)} data-podium-part><div className="league-medal"><span>{designPreview?index+1:person.rank}</span><svg className="medal-engraving" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43"/>{Array.from({length:14},(_,leaf)=><ellipse key={leaf} cx="50" cy="12" rx="2.5" ry="5" transform={`rotate(${leaf<7?-62+leaf*12:62+(leaf-7)*12} 50 50)`}/>)}</svg><i/><i/></div><div className="podium-block"><span>{person.name}</span></div></div>})}</div><div className="podium-base"><span>★ &nbsp; SSN CODING CLUB &nbsp; ★</span></div></div>
  <div className="league-score-sheet"><i className="score-clip" aria-hidden="true"/><div className="league-sheet-top"><h3>{board.title.toUpperCase()} · {board.period.toUpperCase()}</h3>{ordered.length>1&&<div className="extra-toggle" aria-label="Choose a leaderboard">{ordered.map(b=><button key={b.id} onClick={()=>setBoardId(b.id)} aria-pressed={b.id===board.id}>{b.title.toUpperCase()}{b.status==='archived'?' (PAST)':''}</button>)}</div>}</div><div className="score-table-wrap"><table><caption className="sr-only">{board.title}, {board.period}</caption><thead><tr><th scope="col">#</th><th scope="col">NAME</th><th scope="col">{board.unit.toUpperCase()}</th><th scope="col">NOTE</th></tr></thead><tbody>{rows.map((row,i)=><tr key={row.id}><td><span className={'rank-dot rank-'+Math.min(i,4)}>{designPreview?i+1:row.rank}</span></td><th scope="row">{row.github?<a href={`https://github.com/${row.github}`} target="_blank" rel="noopener noreferrer">{row.name}</a>:row.name}</th><td>{designPreview?'—':row.score.toLocaleString()}</td><td>{row.note||''}</td></tr>)}</tbody></table></div><span className="keep-solving">KEEP<br/>SOLVING ↗</span></div></div>}
  </section>;
}
/** Shown when a switched-on section has nothing published yet. */
export function EmptyShelf({text}:{text:string}){return <div className="extra-empty" role="status"><p className="extra-handwritten">{text}</p></div>}
/** All ornament is live SVG/CSS; the only image is the published portrait. */
function RoyalLaurel({crown=false}:{crown?:boolean}){
 const gold=useId().replaceAll(':','');
 return <svg className="royal-laurel" viewBox="0 0 120 92" aria-hidden="true"><defs><linearGradient id={gold} x2="1" y2="1"><stop stopColor="#fff2b6"/><stop offset=".45" stopColor="#bf8c32"/><stop offset=".7" stopColor="#f5d58a"/><stop offset="1" stopColor="#8d5b20"/></linearGradient></defs><g fill={`url(#${gold})`} stroke="#a6762e" strokeWidth=".6">{[-1,1].map(side=><g key={side} transform={`translate(60 0) scale(${side} 1)`}><path d="M0 84 C-42 66 -44 34 -32 12" fill="none" strokeWidth="2"/>{Array.from({length:7},(_,i)=><g key={i} transform={`translate(${-34*Math.sin((i+1)/8*Math.PI*.85)} ${80-(i+1)*8}) rotate(${-56+i*13})`}><ellipse rx="4.5" ry="10"/><path d="M0 -8V8" stroke="#fff0b1"/></g>)}</g>)}{crown&&<><circle cx="60" cy="43" r="25" fill="var(--royal-enamel)" strokeWidth="2"/><path d="M44 35l8 8 8-15 8 15 8-8-4 22H48z"/><path d="M48 61h24" strokeWidth="3"/>{[44,60,76].map((x,i)=><circle key={x} cx={x} cy={i===1?27:34} r="2.5"/>)}</>}</g></svg>
}
function RoyalPortrait({person}:{person:AchievementPortrait}){
 const [failed,setFailed]=useState(false);useEffect(()=>setFailed(false),[person.image]);
 return <div className="royal-photo">{person.image&&!failed?<img src={person.image} alt={person.name} style={{objectPosition:person.position||'center 30%'}} loading="lazy" decoding="async" onError={()=>setFailed(true)}/>:<div className="royal-photo-empty"><span aria-hidden="true">✧</span><span>Your place here</span></div>}</div>
}
export function HallOfFame({title,label,entries}:{title?:string;label:string;entries:Achievement[]}){
 const wheelTime=useRef(0),suppressClick=useRef(false);const ref=useReveal();const [current,setCurrent]=useState(0),[selected,setSelected]=useState<Achievement|null>(null);const start=useRef<{x:number;y:number}|null>(null);
 const honours=entries.flatMap(item=>item.portraits.map(person=>({item,person}))).slice(0,3);const index=Math.min(current,Math.max(0,honours.length-1));
 const move=(direction:number)=>setCurrent(n=>Math.max(0,Math.min(honours.length-1,n+direction)));
 return <section id="section-hall-of-fame" className="community-extra royal-hall" ref={ref} aria-label={`${label} hall of fame`}>
 <Heading command="achievements" title={(title||'HALL OF FAME').toUpperCase()}>Celebrating exceptional minds.</Heading>
 <div className="royal-gallery" data-honour-scene>
 <div className="royal-pilaster royal-pilaster-left" data-award-part aria-hidden="true"><i/><span/><i/></div><div className="royal-pilaster royal-pilaster-right" data-award-part aria-hidden="true"><i/><span/><i/></div>
 <div className="royal-window" onPointerDown={e=>{suppressClick.current=false;start.current={x:e.clientX,y:e.clientY}}} onPointerUp={e=>{const origin=start.current;start.current=null;if(origin&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>12)suppressClick.current=true;if(origin&&Math.abs(e.clientX-origin.x)>45&&Math.abs(e.clientX-origin.x)>Math.abs(e.clientY-origin.y)*1.3)move(e.clientX<origin.x?1:-1)}} onPointerCancel={()=>{start.current=null}} onWheel={e=>{if(!matchMedia('(max-width:700px)').matches||Math.abs(e.deltaX)<35||Math.abs(e.deltaX)<Math.abs(e.deltaY)*1.5)return;const now=Date.now();if(now-wheelTime.current<650)return;wheelTime.current=now;move(e.deltaX>0?1:-1)}}>
 <div className="royal-awards" style={{'--royal-index':index} as React.CSSProperties}>
 {honours.map(({item,person},i)=><div className={'royal-award-slot royal-tone-'+i} key={item.id+'-'+i}><button className="royal-award" data-award-part onFocus={()=>setCurrent(i)} onClick={()=>{if(suppressClick.current){suppressClick.current=false;return}setSelected(item)}} aria-label={`Read about ${person.name}: ${item.title}`}>
 <div className="royal-arch"><RoyalPortrait person={person}/><div className="royal-crest"><RoyalLaurel crown/></div><div className="royal-column royal-column-left" aria-hidden="true"/><div className="royal-column royal-column-right" aria-hidden="true"/></div>
 <div className="royal-plaque"><strong>{person.name}</strong><span>{item.title}</span><small>{item.event} · {item.year}</small><i aria-hidden="true"/><i aria-hidden="true"/></div><div className="royal-foot" aria-hidden="true"/>
 </button></div>)}
 </div></div>
 {!honours.length&&<EmptyShelf text="Achievements will be celebrated here soon."/>}
 <div className="royal-base" aria-hidden="true" data-award-part><i/><i/><i/></div>
 </div>
 {honours.length>1&&<nav className="royal-navigation" aria-label="Browse honourees"><button aria-label="Previous honouree" disabled={index===0} onClick={()=>move(-1)}>←</button><span aria-live="polite">{String(index+1).padStart(2,'0')} / {String(honours.length).padStart(2,'0')}</span><button aria-label="Next honouree" disabled={index===honours.length-1} onClick={()=>move(1)}>→</button></nav>}
 <div className="royal-invitation"><RoyalLaurel/><div><h3>Your place among the remarkable.</h3><p>Share your achievement with the club.</p></div><a href="https://forms.gle/wBse21iGCKcVn97D7" target="_blank" rel="noopener noreferrer">Submit your achievement <ArrowUpRight size={18}/><span className="sr-only"> (opens in a new tab)</span></a></div>
 {selected&&<Dialog title={selected.team} onClose={()=>setSelected(null)}><div className="royal-detail-photos">{selected.portraits.map((person,i)=><RoyalPortrait key={i} person={person}/>)}</div><h3>{selected.portraits.map(p=>p.name).join(', ')}</h3><p className="achievement-result">{selected.title} · {selected.event} · {selected.year}</p><p>{selected.story}</p><p>{selected.detail}</p></Dialog>}
 </section>;
}

type Resource={id:string;title:string;description:string;type:'article'|'video';difficulty?:string;accent:string;source:string;url?:string;content?:string[]};
const resourceAccents=['#c9ddbd','#d3c8e5','#f1c3d2','#f0d992','#c7ddef'];
function ResourceDrawer({id,label,resources,active,onActivate}:{id:string;label:string;resources:Resource[];active:boolean;onActivate:()=>void}){
 return <div className={'resource-drawer-slot '+(active?'is-chosen':'')} data-shelf-part data-drawer-id={id}><div className="resource-drawer-well"><div className="resource-drawer-box"><div className="resource-drawer-tray" aria-hidden="true"><div className="stacked-files">{Array.from({length:7},(_,i)=><span key={i} style={{'--file-colour':['#efc2c4','#d6c8e5','#bad6d6','#efd79b','#b9d4bd','#c5d6e8','#efcbb4'][i],'--file-order':i} as React.CSSProperties}/>)}</div></div><i className="drawer-side drawer-side-left" aria-hidden="true"/><i className="drawer-side drawer-side-right" aria-hidden="true"/><button className="resource-drawer-pull" aria-pressed={active} aria-label={`Explore ${label.toLowerCase()} resources`} onClick={onActivate}><span className="drawer-label">{label}</span><span className="drawer-count">{resources.length} CARDS</span><i className="drawer-handle"/></button></div></div></div>;
}
function flyResourceCards(cards:HTMLElement[],drawer:DOMRect,outward:boolean,done?:()=>void){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;const copies:HTMLElement[]=[];const follow=()=>copies.forEach((copy,i)=>{const box=cards[i].getBoundingClientRect();copy.style.left=box.left+'px';copy.style.top=box.top+'px'});const timeline=gsap.timeline({onComplete:()=>{gsap.ticker.remove(follow);copies.forEach(node=>node.remove());if(outward)cards.forEach(node=>gsap.set(node,{clearProps:'opacity,visibility'}));done?.()}});
 if(reduced){cards.forEach(node=>gsap.set(node,{autoAlpha:outward?1:0}));done?.();return {kill:()=>{}}}
 cards.forEach((card,i)=>{const box=card.getBoundingClientRect();const copy=card.cloneNode(true) as HTMLElement;
 // The copy lives under body, outside .resource-room. Freeze the rendered card's
 // responsive styles before its first paint, including every text/layout child.
 const originals=[card,...Array.from(card.querySelectorAll<HTMLElement>('*'))];
 const duplicates=[copy,...Array.from(copy.querySelectorAll<HTMLElement>('*'))];
 originals.forEach((original,index)=>{const computed=getComputedStyle(original),duplicate=duplicates[index];for(let property=0;property<computed.length;property++){const name=computed[property];duplicate.style.setProperty(name,computed.getPropertyValue(name))}});
 copy.setAttribute('aria-hidden','true');copy.inert=true;copy.classList.add('resource-flight-copy');Object.assign(copy.style,{position:'fixed',left:box.left+'px',top:box.top+'px',width:card.offsetWidth+'px',height:card.offsetHeight+'px',margin:'0',pointerEvents:'none',zIndex:'10000',transform:'none',visibility:'visible',opacity:'1',overflow:'hidden',boxSizing:'border-box'});document.body.append(copy);copies.push(copy);gsap.set(card,{autoAlpha:0});const x=drawer.left+drawer.width*.55-(box.left+box.width/2),y=drawer.top+drawer.height*.25-(box.top+box.height/2);const midX=x*.65,midY=y*.65-80;
 if(outward){gsap.set(copy,{x,y,scale:.09,rotation:-20+i*7,autoAlpha:0});timeline.to(copy,{x:midX,y:midY,scale:.42,rotation:-12+i*4,autoAlpha:1,duration:.38,ease:'power2.out'},i*.1).to(copy,{x:0,y:0,scale:1,rotation:0,duration:.65,ease:'power3.out'},i*.1+.38)}else{timeline.to(copy,{x:midX,y:midY,scale:.45,rotation:12-i*4,duration:.32,ease:'power2.in'},i*.065).to(copy,{x,y,scale:.07,rotation:-16,autoAlpha:0,duration:.38,ease:'power2.in'},i*.065+.32)}});
 gsap.ticker.add(follow);
 return {kill:()=>{gsap.ticker.remove(follow);timeline.kill();copies.forEach(node=>node.remove());cards.forEach(node=>gsap.set(node,{clearProps:'opacity,visibility'}))}};
}
export function ResourceRoom({title,vertical,blogs,links}:{title?:string;vertical:string;blogs:Blog[];links:ResourceItem[]}){
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[saved,setSaved]=useState<string[]>([]),[selected,setSelected]=useState<Resource|null>(null);
 const [openDrawer,setOpenDrawer]=useState<string|null>('all'),[flight,setFlight]=useState(0),[resourcePage,setResourcePage]=useState(0),[phone,setPhone]=useState(false),[phoneCapacity,setPhoneCapacity]=useState(2);const exchange=useRef<{kill:()=>void}|null>(null);const layout=useRef<{phone:boolean|null;capacity:number|null}>({phone:null,capacity:null});
 useEffect(()=>{const media=matchMedia('(max-width:700px)');const update=()=>{const capacity=innerHeight>=780?3:2;setPhone(media.matches);setPhoneCapacity(capacity);if(layout.current.phone!==media.matches||layout.current.capacity!==capacity){layout.current={phone:media.matches,capacity};setResourcePage(0)}};update();media.addEventListener('change',update);window.addEventListener('resize',update);return()=>{media.removeEventListener('change',update);window.removeEventListener('resize',update);exchange.current?.kill()}},[]);
 const key='ssn-resources-'+vertical;const [storageReady,setStorageReady]=useState(false);
 useEffect(()=>{try{const value=JSON.parse(localStorage.getItem(key)||'[]');setSaved(Array.isArray(value)?value.filter(v=>typeof v==='string'):[])}catch{}setStorageReady(true)},[key]);
 useEffect(()=>{if(storageReady)try{localStorage.setItem(key,JSON.stringify(saved))}catch{}},[saved,key,storageReady]);
 const resources:Resource[]=[...blogs.map(blog=>({id:'post-'+blog.id,title:blog.title,description:blog.excerpt,type:'article' as const,accent:blog.accent,source:'Club reading room',url:blog.href,content:blog.content.length?blog.content:undefined})),...links.map((link,i)=>({id:link.slug,title:link.title,description:link.description,type:link.type,difficulty:link.level,accent:resourceAccents[i%resourceAccents.length],source:link.source,url:link.url,content:link.body?link.body.split(/\n{2,}/):undefined}))];
 const filtered=resources.filter(r=>(r.title+' '+r.description+' '+r.source).toLowerCase().includes(query.toLowerCase())&&(filter==='all'||filter==='saved'&&saved.includes(r.id)||filter==='beginner'&&r.difficulty==='beginner'||r.type===filter));
 const ref=useReveal();
 const pageSize=phone?phoneCapacity:4;const pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));const displayed=filtered.slice(resourcePage*pageSize,(resourcePage+1)*pageSize);
 const chooseDrawer=(id:string,nextFilter=id)=>{exchange.current?.kill();const reveal=()=>{setOpenDrawer(id);setFilter(nextFilter);setResourcePage(0);setQuery('');setFlight(n=>n+1)};const cards=Array.from(ref.current?.querySelectorAll<HTMLElement>('.resource-index-card')||[]);const destination=ref.current?.querySelector(`[data-drawer-id="${openDrawer||id}"]`)?.getBoundingClientRect();if(!cards.length||!destination){reveal();return}exchange.current=flyResourceCards(cards,destination,false,reveal)};
 useLayoutEffect(()=>{if(flight===0||!openDrawer||!ref.current)return;const cards=Array.from(ref.current.querySelectorAll<HTMLElement>('.resource-index-card'));const source=ref.current.querySelector(`[data-drawer-id="${openDrawer}"]`)?.getBoundingClientRect();if(!source)return;exchange.current?.kill();const animation=flyResourceCards(cards,source,true);exchange.current=animation;return()=>animation.kill()},[flight,openDrawer,filter,query,resourcePage]);

 const bookmark=(id:string)=>setSaved(xs=>xs.includes(id)?xs.filter(x=>x!==id):[...xs,id]);
 return <section id="section-resources" className="community-extra resource-room" ref={ref} aria-label={`${vertical} learning resources`}><Heading command="resources" title={(title||"THE RESOURCE ROOM").toUpperCase()}>Curated guides, explainers and practice resources<br/>to help you grow, at your own pace.</Heading><label className="resource-search"><Search size={19}/><input aria-label="Search learning resources" placeholder="Find a resource…" value={query} onChange={e=>{setQuery(e.target.value);setResourcePage(0)}}/>{query&&<button onClick={()=>setQuery('')} aria-label="Clear resource search"><X size={15}/></button>}</label><div className="resource-tools"><div className="resource-filters" aria-label="Resource filters">{[['all','All'],['article','Articles'],['video','Videos'],['beginner','Beginner'],['saved','Saved']].map(([id,label])=><button key={id} aria-pressed={filter===id} onClick={()=>chooseDrawer(id==='video'?'video':id==='article'?'article':'all',id)}>{label}{id==='saved'&&saved.length>0?' ('+saved.length+')':''}</button>)}</div><p className="resource-count" aria-live="polite">{filtered.length} {filtered.length===1?'resource':'resources'} on this shelf</p></div><div className="resource-layout"><aside className="catalogue-scene"><div className="catalogue-top"><div className="cabinet-decor-arrival" data-cabinet-decor aria-hidden="true"><i className="cabinet-lamp-glow"/><OptimizedDecorImage className="cabinet-top-decor" src="/images/community/cabinet-study-decor-v1.webp"/></div><span>SSN / {vertical}</span></div><div className="catalogue-cabinet"><span className="cabinet-grain" aria-hidden="true"/>{[['all','LEARN'],['video','WATCH'],['article','EXPLORE']].map(([id,label])=><ResourceDrawer key={id} id={id} label={label} resources={resources.filter(resource=>id==='all'||resource.type===id)} active={openDrawer===id} onActivate={()=>chooseDrawer(id)}/>)}</div><p className="drawer-click-cue">Choose a drawer to switch resources <span>↙</span></p></aside><div className="resource-catalogue"><p className="drawer-interaction-hint">Hover for a peek · choose a drawer or filter to switch resources</p>{!openDrawer&&<div className="resource-await"><BookOpen size={40}/><h3>A little drawer. A world of ideas.</h3><p>Choose LEARN, WATCH or EXPLORE.<br/>The cards inside will find their way here.</p></div>}<div className="resource-card-grid">{(openDrawer?displayed:[]).map((resource,i)=>{const Icon=resource.type==='video'?Play:vertical==='CP'?GitBranch:vertical==='Cybersecurity'?ShieldCheck:BrainCircuit;return <article className="resource-index-card" style={{'--card-accent':resource.accent,'--card-angle':(i%2?1:-1)+'deg'} as React.CSSProperties} key={resource.id}><span className="index-tab"/><div className="resource-card-meta">{resource.type==='video'?<Play size={12}/>:<BookOpen size={12}/>} {resource.type.toUpperCase()}{resource.difficulty?' · '+resource.difficulty.toUpperCase():''}</div><div className="resource-card-title"><button onClick={()=>setSelected(resource)}>{resource.title}</button><Icon size={28} strokeWidth={1.5}/></div><p>{resource.description}</p><footer><span>{resource.source}</span><div><button aria-label={`Open ${resource.title}`} onClick={()=>setSelected(resource)}><ArrowUpRight size={18}/></button><button aria-label={`${saved.includes(resource.id)?'Unsave':'Save'} ${resource.title}`} aria-pressed={saved.includes(resource.id)} onClick={()=>bookmark(resource.id)}><Bookmark size={17} fill={saved.includes(resource.id)?'currentColor':'none'}/></button></div></footer></article>})}</div>{openDrawer&&pageCount>1&&<div className="resource-paging"><button disabled={resourcePage===0} onClick={()=>setResourcePage(n=>n-1)} aria-label="Previous resource cards">←</button><span>{resourcePage+1} / {pageCount}</span><button disabled={resourcePage>=pageCount-1} onClick={()=>setResourcePage(n=>n+1)} aria-label="Next resource cards">→</button></div>}{openDrawer&&filtered.length===0&&<div className="resource-empty"><Search size={28}/><h3>No cards on this shelf yet.</h3><p>Try another search, or save a resource to find it here.</p><button className="paper-action" onClick={()=>{setFilter('all');setQuery('')}}>SHOW ALL RESOURCES <ChevronRight size={14}/></button></div>}</div></div>{selected&&<Dialog title={selected.title} onClose={()=>setSelected(null)}><span className="extra-dialog-tag">{selected.type.toUpperCase()}{selected.difficulty?' / '+selected.difficulty.toUpperCase():''}</span><h3>{selected.title}</h3><p>{selected.description}</p>{selected.content?.map((paragraph,i)=><p key={i}>{paragraph}</p>)}{selected.url&&<a className="paper-action" href={selected.url} target="_blank" rel="noopener noreferrer">VISIT {selected.source.toUpperCase()} <ExternalLink size={15}/><span className="sr-only"> (opens in a new tab)</span></a>}<button className="paper-action resource-save-action" onClick={()=>bookmark(selected.id)}>{saved.includes(selected.id)?<Check size={16}/>:<Bookmark size={16}/>} {saved.includes(selected.id)?'SAVED TO YOUR SHELF':'SAVE TO YOUR SHELF'}</button></Dialog>}</section>;
}
