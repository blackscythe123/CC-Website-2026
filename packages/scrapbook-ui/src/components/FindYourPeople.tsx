'use client';
import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from 'react';
import gsap from 'gsap';
import {ArrowUpRight} from 'lucide-react';
import SectionHeadingText from './SectionHeadingText';
import '../../styles/find-your-people.css';
import type {FindPeopleItem} from '@coding-club/content-schema/sections';

const people=[{shirt:'#bc6388',skin:'#bd805e',hair:'#332820',style:'woman curls',label:'The idea person'},{shirt:'#8da684',skin:'#efd0a4',hair:'#825437',style:'man glasses',label:'The builder'},{shirt:'#dfb453',skin:'#9b6448',hair:'#282524',style:'woman ponytail',label:'The connector'},{shirt:'#a79abf',skin:'#dba783',hair:'#3a2826',style:'man curly',label:'The designer'},{shirt:'#6c9b9b',skin:'#f1cfb0',hair:'#71503c',style:'woman bob',label:'The problem solver'}];
export default function FindYourPeople({links,title='FIND YOUR PEOPLE'}:{links:FindPeopleItem[];title?:string}){
 const link=links[0];
 const root=useRef<HTMLElement>(null);const [waving,setWaving]=useState<number|null>(null);
 useEffect(()=>{if(waving===null)return;const timer=setTimeout(()=>setWaving(null),1600);return()=>clearTimeout(timer)},[waving]);
 useLayoutEffect(()=>{
  const section=root.current;if(!section)return;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const figures=Array.from(section.querySelectorAll<HTMLElement>('.fyp-person'));
  const bubble=section.querySelector<HTMLElement>('.fyp-bubble'),cast=section.querySelector<HTMLElement>('.fyp-cast');let frame=0;
  const clock={value:0};let sequence:gsap.core.Tween|null=null,started=false,settled=false;
  const clamp=gsap.utils.clamp(0,1);
  const reset=()=>{sequence?.kill();sequence=null;clock.value=0;started=false;settled=false;section.classList.remove('is-together','is-walking-out');figures.forEach(f=>f.classList.remove('is-arriving'));};
  const update=()=>{frame=0;const box=section.getBoundingClientRect(),h=innerHeight,team=cast?.getBoundingClientRect();
   const entry=clamp((h*.95-box.top)/(h*.55)),exit=clamp((box.bottom-h*.15)/(h*.4));
   const visibility=reduced?1:Math.min(entry,exit);
   if(!reduced&&visibility<=.015){reset();}
   if(!reduced&&!started&&visibility>.03&&team&&team.top<h*.92&&team.bottom>h*.25){started=true;sequence=gsap.to(clock,{value:people.length,duration:people.length*.88,ease:'none',onUpdate:schedule,onComplete:()=>{section.classList.add('is-together');schedule()}});}
   if(started&&entry>=.97)settled=true;
   const departure=!reduced&&settled?1-visibility:0;
   section.classList.toggle('is-walking-out',departure>.005);
   if(cast)gsap.set(cast,{x:departure*(section.clientWidth+180)});
   figures.forEach((figure,i)=>{const local=reduced?1:clock.value-i,p=clamp(local/.32),ease=1-Math.pow(1-p,3);gsap.set(figure,{y:(1-ease)*100,opacity:p*(settled?1:visibility),scale:.65+ease*.35,rotation:(i%2?9:-9)*(1-ease)});figure.style.setProperty('--reach',String(clamp((local-.25)/.25)*(settled?1:visibility)));figure.style.setProperty('--walk-angle',`${Math.sin(departure*Math.PI*14+i*.5)*16}deg`);figure.style.setProperty('--walk-lift',`${Math.abs(Math.sin(departure*Math.PI*14+i*.5))*4}px`);figure.classList.toggle('is-arriving',!reduced&&local>.35&&local<.95&&visibility>.8);});
   const b=visibility;if(bubble)gsap.set(bubble,{opacity:b,y:(1-b)*25,scale:.95+b*.05});
  };
  function schedule(){if(!frame)frame=requestAnimationFrame(update)}
  const navigate=(event:Event)=>{if((event as CustomEvent<{id:string}>).detail?.id==='find-people'){reset();schedule()}};
  window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);window.addEventListener('ssn:section-change',navigate);schedule();
  return()=>{sequence?.kill();cancelAnimationFrame(frame);window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('ssn:section-change',navigate);section.classList.remove('is-together','is-walking-out');gsap.set([...figures,...(bubble?[bubble]:[]),...(cast?[cast]:[])],{clearProps:'transform,opacity'});};
 },[]);
 return <section ref={root} id="section-find-people" className="find-your-people" aria-label="Find your people">
  <header className="fyp-heading"><p>ssn@codingclub:~$ <b>find-your-people_</b></p><h2><em>//</em> <SectionHeadingText text={title.toUpperCase()}/></h2><p>Big ideas start with a little “hey”. Find your next hackathon team.</p></header>
  <div className="fyp-scene">
   <div className="fyp-bubble"><span className="fyp-kicker">ONE IDEA. YOUR KIND OF PEOPLE.</span><h3>{link?.title||"Your next great team starts here."}</h3><p>{link?.description||"Teammate-finding links are coming soon."}</p>{link&&<><a href={link.url} target="_blank" rel="noopener noreferrer">{link.buttonLabel} <ArrowUpRight size={22}/></a><small>{new URL(link.url).hostname} · opens in a new tab</small></>}</div>
   <span className="fyp-spark fyp-spark-one" aria-hidden="true">✳</span><span className="fyp-spark fyp-spark-two" aria-hidden="true">✧</span>
   <div className="fyp-cast" aria-label="Your future team">
    {people.map((person,i)=><button type="button" key={person.label} className={'fyp-person '+person.style+' '+(waving===i?'is-waving':'')} style={{'--shirt':person.shirt,'--skin':person.skin,'--hair':person.hair,'--index':i} as CSSProperties} aria-label={`${person.label}: say hello`} onClick={()=>setWaving(waving===i?null:i)}>
     <span className="fyp-figure" aria-hidden="true"><span className="fyp-hair-back"/><span className="fyp-head"><span className="fyp-hair"/><span className="fyp-ear left"/><span className="fyp-ear right"/><span className="fyp-face"><span className="fyp-eye left"/><span className="fyp-eye right"/><span className="fyp-glasses"><i/><i/></span><span className="fyp-nose"/><span className="fyp-smile"/></span></span><span className="fyp-neck"/><span className="fyp-body"><span className="fyp-shirt-mark">{['✳','⌘','↗','✧','&'][i]}</span></span><span className="fyp-arm left"><span/></span><span className="fyp-arm right"><span/></span><span className="fyp-waist"/><span className="fyp-leg left"/><span className="fyp-leg right"/><span className="fyp-shoe left"/><span className="fyp-shoe right"/></span><span className="fyp-shadow"/><span className="fyp-hello">Hey, teammate!</span><span className="fyp-chat" aria-hidden="true">{["What if…","Let’s build it.","I have an idea!","Count me in.","Together?"][i]}</span>
    </button>)}
   </div><p className="fyp-caption">Different skills. Shared curiosity. <span>One great team.</span><small>Tap someone to say hello ↗</small></p>
  </div>
 </section>;
}
