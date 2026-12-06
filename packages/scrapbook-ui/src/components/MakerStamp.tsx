"use client";
import {useEffect,useRef,useState} from 'react';
import '../../styles/maker-stamp.css';
/** The tool presses down, leaves its ink, then lifts away. Replays on re-entry. */
export default function MakerStamp(){
 const ref=useRef<HTMLElement>(null);
 const [pressed,setPressed]=useState(false);
 useEffect(()=>{
  const node=ref.current;if(!node)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){setPressed(true);return}
  const observer=new IntersectionObserver(([entry])=>setPressed(entry.isIntersecting),{threshold:.45});
  observer.observe(node);return()=>observer.disconnect();
 },[]);
 return <footer ref={ref} className={'maker-footer'+(pressed?' maker-pressed':'')} aria-label="Website credits">
  <div className="maker-stamp-scene">
   <div className="maker-stamp-tool" aria-hidden="true"><i className="maker-stamp-grip"/><i className="maker-stamp-neck"/><i className="maker-stamp-base"/></div>
   <div className="maker-stamp-ink"><span>DESIGNED &amp; BUILT BY</span><i aria-hidden="true">✦</i><strong>FULL STACK TEAM</strong></div>
  </div>
 </footer>;
}
