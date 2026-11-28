'use client';
import {useLayoutEffect,useRef,useState,type CSSProperties} from 'react';
import gsap from 'gsap';
import {ArrowUpRight} from 'lucide-react';
import SectionHeadingText from './SectionHeadingText';
import '../../styles/find-your-people.css';

const people=[{shirt:'#bc6388',skin:'#bd805e',hair:'#332820',label:'The idea person'},{shirt:'#8da684',skin:'#efd0a4',hair:'#825437',label:'The builder'},{shirt:'#dfb453',skin:'#9b6448',hair:'#282524',label:'The connector'},{shirt:'#a79abf',skin:'#dba783',hair:'#3a2826',label:'The designer'},{shirt:'#6c9b9b',skin:'#f1cfb0',hair:'#71503c',label:'The problem solver'}];
export default function FindYourPeople(){
 const root=useRef<HTMLElement>(null);const [waving,setWaving]=useState<number|null>(null);
 useLayoutEffect(()=>{
  const section=root.current;if(!section)return;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const figures=Array.from(section.querySelectorAll<HTMLElement>('.fyp-person'));
  const bubble=section.querySelector<HTMLElement>('.fyp-bubble');let frame=0,replay:number|null=null;
  const clamp=gsap.utils.clamp(0,1);
  const update=()=>{frame=0;const box=section.getBoundingClientRect(),h=innerHeight;
   const entry=clamp((h*.92-box.top)/(h*.68)),exit=clamp((box.bottom-h*.18)/(h*.53));
   const arrival=replay===null?1:clamp((performance.now()-replay)/1100);if(arrival<1)schedule();else replay=null;
   const progress=reduced?1:Math.min(entry,exit,arrival);
   figures.forEach((figure,i)=>{const p=clamp((progress-i*.095)/.6),ease=1-Math.pow(1-p,3);gsap.set(figure,{y:(1-ease)*160,opacity:p,scale:.55+ease*.45,rotation:(i%2?12:-12)*(1-ease)});figure.style.setProperty('--reach',String(clamp((progress-.45)/.3)));});
   const b=clamp((progress-.32)/.65);if(bubble)gsap.set(bubble,{opacity:b,y:(1-b)*30,scale:.85+b*.15});
  };
  function schedule(){if(!frame)frame=requestAnimationFrame(update)}
  const navigate=(event:Event)=>{if((event as CustomEvent<{id:string}>).detail?.id==='find-people'){replay=performance.now();schedule()}};
  window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);window.addEventListener('ssn:section-change',navigate);schedule();
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('ssn:section-change',navigate);gsap.set([...figures,...(bubble?[bubble]:[])],{clearProps:'transform,opacity'});};
 },[]);
 return <section ref={root} id="section-find-people" className="find-your-people" aria-label="Find your people">
  <header className="fyp-heading"><p>ssn@codingclub:~$ <b>find-your-people_</b></p><h2><em>//</em> <SectionHeadingText text="FIND YOUR PEOPLE"/></h2><p>Big ideas start with a little “hey”. Find your next hackathon team.</p></header>
  <div className="fyp-scene">
   <div className="fyp-bubble"><span className="fyp-kicker">ONE IDEA. YOUR KIND OF PEOPLE.</span><h3>Better together.<br/><i>Build something great.</i></h3><p>A teammate, a fresh perspective, your next big collaboration. Start a conversation on Collabicx.</p><a href="https://collabicx.vercel.app/" target="_blank" rel="noopener noreferrer">Find teammates on Collabicx <ArrowUpRight size={22}/></a><small>collabicx.vercel.app · opens in a new tab</small></div>
   <span className="fyp-spark fyp-spark-one" aria-hidden="true">✳</span><span className="fyp-spark fyp-spark-two" aria-hidden="true">✧</span>
   <div className="fyp-cast" aria-label="Your future team">
    {people.map((person,i)=><button type="button" key={person.label} className={'fyp-person '+(waving===i?'is-waving':'')} style={{'--shirt':person.shirt,'--skin':person.skin,'--hair':person.hair,'--index':i} as CSSProperties} aria-label={`${person.label}: say hello`} onClick={()=>setWaving(waving===i?null:i)}>
     <span className="fyp-figure" aria-hidden="true"><span className="fyp-head"><span className="fyp-hair"/><span className="fyp-ear left"/><span className="fyp-ear right"/><span className="fyp-eyes"/><span className="fyp-nose"/><span className="fyp-smile"/></span><span className="fyp-neck"/><span className="fyp-body"><span className="fyp-shirt-mark">{['✳','⌘','↗','✧','&'][i]}</span></span><span className="fyp-arm left"><span/></span><span className="fyp-arm right"><span/></span><span className="fyp-leg left"/><span className="fyp-leg right"/><span className="fyp-shoe left"/><span className="fyp-shoe right"/></span><span className="fyp-shadow"/><span className="fyp-hello">Hey, teammate!</span>
    </button>)}
   </div><p className="fyp-caption">Different skills. Shared curiosity. <span>One great team.</span><small>Tap someone to say hello ↗</small></p>
  </div>
 </section>;
}
