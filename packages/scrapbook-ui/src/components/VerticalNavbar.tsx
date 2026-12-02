'use client';
import {localSectionPlan} from '../local-section-plan';
import {replaceNavigationUrl} from './navigation-lifecycle';
import {useEffect,useRef,useState,useMemo} from 'react';
import {usePathname} from 'next/navigation';
import {portalTabs,isPortalHomeRoute} from '../sections-view';
import {mainPortalVerticalsUrl} from '../portals';
const NO_SECTIONS:{type:string;title?:string}[]=[];
const NO_LINKS:{href:string;label:string}[]=[];
/** extraLinks: real pages beyond the home sections (e.g. /tracks), shown after the section tabs. */
/** sections: the vertical's enabled CMS sections (content/verticals/<v>/sections.json), in order. */
export default function VerticalNavbar({name,preview=false,slug,extraLinks=NO_LINKS,sections=NO_SECTIONS,inlineTracks=false}:{name:string;preview?:boolean;slug?:string;extraLinks?:{href:string;label:string}[];sections?:{type:string;title?:string}[];inlineTracks?:boolean}){
 const tabs=useMemo(()=>slug?portalTabs(slug,localSectionPlan(slug,sections),inlineTracks&&extraLinks.some(l=>l.href==='/tracks')):['blogs'],[slug,sections,inlineTracks,extraLinks]);
 const [active,setActive]=useState(tabs[0]);
 const ref=useRef<HTMLElement>(null),path=usePathname();
 useEffect(()=>{const node=ref.current;if(!node)return;const update=()=>(preview?node.parentElement!:document.documentElement).style.setProperty('--site-nav-height',`${node.offsetHeight}px`);const observer=new ResizeObserver(update);observer.observe(node);update();return()=>observer.disconnect()},[preview]);
 useEffect(()=>{if(preview)return;if(extraLinks.some(l=>path===l.href||path.startsWith(l.href+'/'))){setActive(inlineTracks&&path.startsWith('/tracks')?'tracks':'');return}if(path!=='/'&&!path.startsWith('/verticals/')){setActive('blogs');return}let frame=0;const update=()=>{if(frame)return;frame=requestAnimationFrame(()=>{frame=0;const offset=ref.current?.offsetHeight||64;let largest=-1,current=tabs[0];for(const id of tabs){const r=document.getElementById('section-'+id)?.getBoundingClientRect();if(!r)continue;const visible=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,offset));if(visible>largest){largest=visible;current=id}}setActive(current)})};window.addEventListener('scroll',update,{passive:true});update();return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',update)}},[path,preview,tabs,extraLinks]);
 const go=(e:React.MouseEvent<HTMLAnchorElement>,id:string)=>{
  if(!isPortalHomeRoute(path)||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const section=document.getElementById('section-'+id);if(!section)return;
  e.preventDefault();
  window.scrollTo({top:window.scrollY+section.getBoundingClientRect().top-(ref.current?.offsetHeight||64),behavior:'instant'});
  replaceNavigationUrl('#section-'+id);
  setActive(id);window.dispatchEvent(new CustomEvent('ssn:section-change',{detail:{id}}));
 };
 return <header className="vertical-nav" ref={ref}>
  <a className="vertical-brand" href={mainPortalVerticalsUrl} aria-label="Back to all verticals on the main Coding Club site"><span aria-hidden="true">←</span><div><small>SSN CODING CLUB</small><strong>{name}</strong></div></a>
  <nav aria-label={`${name} navigation`}>{tabs.map((id,i)=><a key={id} href={`${path.startsWith('/verticals/')?'':'/'}#section-${id}`} onClick={e=>go(e,id)} className={active===id?'is-active':undefined} aria-current={isPortalHomeRoute(path)&&active===id?'location':undefined}><span>{String(i+1).padStart(2,'0')}.</span> {id==='dispatches'?'updates':(sections.find(s=>s.type===id)?.title||id.replaceAll('-',' ')).toLowerCase()}</a>)}{extraLinks.filter(l=>!(inlineTracks&&l.href==='/tracks')).map((l,j)=>{const here=path===l.href||path.startsWith(l.href+'/');return <a key={l.href} href={l.href} aria-current={here?'page':undefined}><span>{String(tabs.length+j+1).padStart(2,'0')}.</span> {l.label}</a>})}</nav>
 </header>;
}
