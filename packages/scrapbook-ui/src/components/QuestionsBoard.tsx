"use client";
import {useLayoutEffect,useRef} from 'react';
import gsap from 'gsap';
import Comments from '@coding-club/content-render/comments';
import {commentsOn,commentTerm,type CommentsConfig} from '@coding-club/content-render';
import type {QuestionsConfig} from '@coding-club/content-schema/sections';
import SectionHeadingText from './SectionHeadingText';
import '../../styles/questions-board.css';

export default function QuestionsBoard({vertical,title,settings,commentsConfig}:{vertical:string;title?:string;settings:QuestionsConfig|null;commentsConfig:CommentsConfig|null}){
 const root=useRef<HTMLElement>(null);
 const enabled=Boolean(settings&&commentsOn(commentsConfig,vertical));
 useLayoutEffect(()=>{
  const section=root.current;if(!section)return;let frame=0;const replay={value:1};let tween:gsap.core.Tween|null=null;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pieces=Array.from(section.querySelectorAll<HTMLElement>('[data-question-piece]'));
  const update=()=>{frame=0;const box=section.getBoundingClientRect(),h=innerHeight,nav=document.querySelector<HTMLElement>('.vertical-nav')?.offsetHeight||64;
   const p=reduced?1:Math.min(gsap.utils.clamp(0,1,(h*.9-box.top)/(h*.65)),gsap.utils.clamp(0,1,(box.bottom-nav-h*.12)/(h*.6)),replay.value);
   pieces.forEach((piece,i)=>gsap.set(piece,{x:(i%2?1:-1)*70*(1-p),y:22*(1-p),rotation:(i%2?3:-2)*(1-p),opacity:piece.classList.contains('questions-board__conversation') ? .35+.65*p : p}));
  };
  function schedule(){if(!frame)frame=requestAnimationFrame(update)}
  const navigate=(event:Event)=>{if((event as CustomEvent<{id:string}>).detail?.id!=='q-and-a')return;tween?.kill();replay.value=reduced?1:0;tween=gsap.to(replay,{value:1,duration:reduced?0:1,ease:'none',onUpdate:schedule});schedule()};
  window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);window.addEventListener('ssn:section-change',navigate);schedule();
  return()=>{tween?.kill();cancelAnimationFrame(frame);window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('ssn:section-change',navigate);gsap.set(pieces,{clearProps:'transform,opacity'})};
 },[]);
 return <section ref={root} id="section-q-and-a" className="questions-board ssn-scroll-panel" aria-labelledby="questions-board-title">
  <header className="questions-board__heading"><p>ssn@codingclub:~$ <b>ask-the-community_</b></p><h2 id="questions-board-title"><em>//</em> <SectionHeadingText text={(title||'QUESTIONS & ANSWERS').toUpperCase()}/></h2>{settings&&<p className="questions-board__introduction">{settings.introduction}</p>}</header>
  <div className="questions-board__desk">
   <aside className="questions-board__margin" data-question-piece><span className="questions-board__pin" aria-hidden="true"/><p className="questions-board__eyebrow">A LITTLE CONTEXT HELPS</p><p>{settings?.guidance||'The question you ask could help someone else get started.'}</p><span className="questions-board__scribble" aria-hidden="true">ask. share. build. ↳</span></aside>
   <div className="questions-board__conversation" data-question-piece>{enabled?<Comments config={commentsConfig} term={commentTerm('section',vertical,'q-and-a')} mode="board" returnAnchor="section-q-and-a" label="Community questions and replies"/>:<div className="questions-board__waiting" role="status"><span aria-hidden="true">✧</span><h3>There’s room for your questions.</h3><p>{settings?'Community questions and replies are currently unavailable. Please check back soon.':'The community question board is being prepared. Check back soon.'}</p></div>}</div>
  </div>
 </section>;
}
