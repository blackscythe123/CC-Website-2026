'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowDown} from 'lucide-react';
import {landingCommands,type HomeAvailability} from '../lib/home-pages';

const headline=['A community','for curious minds','who build._'];
function TypeLine({value,delay=0,className=''}:{value:string,delay?:number,className?:string}){
 const [length,setLength]=useState(0);
 useEffect(()=>{let timer:ReturnType<typeof setInterval>;const starter=setTimeout(()=>{timer=setInterval(()=>setLength(v=>{if(v>=value.length){clearInterval(timer);return v;}return v+1;}),55);},delay);return()=>{clearTimeout(starter);clearInterval(timer);};},[value,delay]);
 return <span className={className}>{value.slice(0,length)}<span className={`typing-caret ${length===value.length?'typing-caret-done':''}`}/></span>;
}
export default function Landing({onNavigate,available}:{onNavigate?:(route:string)=>void;available:HomeAvailability}){
 const commands=landingCommands(available);const commandKey=commands.map(([c])=>c).join();
 const router=useRouter();const screenRef=useRef<HTMLDivElement>(null);const [input,setInput]=useState('');const [message,setMessage]=useState('');
 const navigate=useCallback((route:string)=>{
  if(onNavigate){onNavigate(route);return}
  router.push(route==='/roadmap'||route==='/about'?'/#section-'+route.slice(1):route);
 },[router,onNavigate]);
 useEffect(()=>{const trigger=(event:Event)=>{const route=(event as CustomEvent<string>).detail||'/verticals';navigate(route);};window.addEventListener('ssn:landing-escape',trigger);return()=>window.removeEventListener('ssn:landing-escape',trigger);},[navigate]);
 const goAbout=useCallback(()=>navigate('/about'),[navigate]);
 useEffect(()=>{commandKey.split(',').filter(c=>!['roadmap','about'].includes(c)).forEach(v=>router.prefetch('/'+v));},[router,commandKey]);
 const submit=(e:React.FormEvent)=>{e.preventDefault();const command=input.trim().toLowerCase().replace(/^\//,'');
  const target=command==='project'?'projects':command;
  const names=commands.map(([c])=>c);
  if(names.includes(target)){navigate('/'+target)}
  else if(command==='help'){setMessage('available: '+names.join(', '))}
  else{setMessage('type '+names.slice(0,-1).join(', ')+' or '+names[names.length-1])}
  setInput('');};
 return <main className='landing-shell realistic-landing'>
  <section className='photo-hero' aria-label='SSN Coding Club landing page'>
    <div className='hero-scrapbook-background' aria-hidden='true'>
      <div className='hero-paper hero-wireframe'>
        <svg viewBox="0 0 120 90" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="5" y="6" width="110" height="78" rx="4"/>
          <path d="M5 21h110M13 14h5m5 0h5M16 31h42v31H16zM16 31l42 31m0-31L16 62m52-28h36m-36 11h28m-28 11h33M16 72h88"/>
        </svg>
      </div>
      <div className='hero-paper hero-circuit'>
        <svg viewBox="0 0 120 90" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
          <path d="M15 49V23h24l5-7 8 14 8-14 8 14 6-7h31v43H15v-8m-10-9h20m-16 9h12M50 66v12m-11 0h22m-17 6h12M84 40l10-10m-2 9 10-10"/>
          <circle cx="105" cy="66" r="7" className="hero-circuit-signal"/>
          <circle cx="105" cy="66" r="4" className="hero-circuit-light"/>
        </svg>
      </div>
      <div className='hero-keycaps'>
        <div><kbd>Ctrl</kbd><kbd>S</kbd></div>
        <div><kbd>Ctrl</kbd><kbd>/</kbd></div>
        <div><kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>P</kbd></div>
      </div>
      <div className='hero-plane' aria-hidden='true'><span className='hero-plane-loop'>
        <svg viewBox="0 0 64 44" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
          <path d="M3 17 61 3 42 41 30 25 3 17Z" fill="#f9d991"/>
          <path d="M30 25 61 3 21 22l1 14 8-11" fill="#fff0c4"/>
        </svg>
      </span></div>
      <div className='hero-art hero-art-orbit'>
        <svg viewBox="0 0 108 86" aria-hidden="true">
          <circle cx="56" cy="44" r="23" fill="#e8a98c"/>
          <ellipse cx="56" cy="44" rx="42" ry="10" transform="rotate(-27 56 44)" fill="none" stroke="#fff0c4" strokeWidth="4"/>
          <path d="M20 13v12m-6-6h12m55 46v12m-6-6h12" stroke="#fff0c4" strokeWidth="2" strokeLinecap="round"/>
          <circle cx="89" cy="20" r="3" fill="#fff0c4"/>
        </svg>
      </div>
      <div className='hero-art hero-art-window'>
        <svg viewBox="0 0 108 86" aria-hidden="true">
          <circle cx="75" cy="24" r="11" fill="#f3cd75"/>
          <path d="M0 66 29 33 53 58 71 43 108 70v16H0Z" fill="#769e88"/>
          <path d="M0 73Q29 60 54 73t54-5v18H0Z" fill="#477366"/>
          <path d="M36 24q4-5 8 0 4-5 8 0" fill="none" stroke="#477366" strokeWidth="2"/>
        </svg>
      </div>
      <div className='hero-book-stack'><i/><i/><i/></div>
      <div className='hero-pencil'/>
      <span className='hero-braces'>{'{ }'}</span>
      <span className='hero-tiny-star'>✦</span>
      <span className='hero-code-sticker'>&lt;/&gt;</span>
      <span className='hero-spark'>✧</span>
      <span className='hero-scrap hero-scrap-mint'/>
      <span className='hero-scrap hero-scrap-pink'/>
      <svg className='hero-desk-arrow' viewBox="0 0 100 60" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4 52C12 13 49 4 91 19m-11-13 13 14-18 6" strokeDasharray="4 5"/>
      </svg>
    </div>
      <svg aria-hidden='true' className='hero-robot' viewBox="0 0 68 68" stroke="#3b4251" strokeWidth="2">
        <path d="M34 18V8m-25 31H5m54 0h4" fill="none" strokeLinecap="round"/>
        <circle cx="34" cy="7" r="4" fill="#efb66d"/>
        <rect x="10" y="18" width="48" height="36" rx="11" fill="#b7aed7"/>
        <rect x="17" y="25" width="34" height="20" rx="7" fill="#faf0dc"/>
        <path className='hero-robot-eyes' d="M26 32v4m16-4v4" strokeWidth="4" strokeLinecap="round"/>
        <path d="M25 55v6m18-6v6" strokeLinecap="round"/>
      </svg>
      <svg aria-hidden='true' className='hero-plant' viewBox="0 0 78 88" stroke="#36564a" strokeWidth="2" strokeLinejoin="round">
        <g className='hero-plant-leaves'>
          <path d="M39 57V11m0 32Q13 43 12 19q22 2 27 24Zm0-11Q45 8 66 11 61 29 39 32Z" fill="#80a88b"/>
        </g>
        <path d="M21 54h36l-6 27H27Z" fill="#db8e77"/>
        <path d="M19 51h40v8H19Z" fill="#efb197"/>
      </svg>
    <div className='hero-laptop-shell' aria-hidden='true'/>
    <div className='photo-screen' ref={screenRef}>
    <div className='display-main'><div className='terminal-welcome'>ssn@codingclub:~$ <b><TypeLine value='welcome' delay={120}/></b></div><div className='hero-headline'>{headline.map((line,i)=><div key={line} className={i===2?'pink-text':''}><TypeLine value={line} delay={380+i*1050}/></div>)}</div><p className='hero-description'>SSN Coding Club is a space to explore technology<br className='desktop-break'/> in all its forms — through workshops, projects,<br className='desktop-break'/> blogs and a community that learns and builds together.</p>
     <div className='command-box'><div className='command-box-heading'>Type a command to explore:</div>{commands.map(([command,description,color])=><button type='button' key={command} className='command-row' onClick={()=>navigate('/'+command)}><span className='command-chevron' style={{color}}>›</span><b style={{color}}>{command}_</b><span>– {description}</span></button>)}</div>
     <form className='prompt-form' onSubmit={submit}><label htmlFor='command-input'>ssn@codingclub:~$</label><input id='command-input' value={input} onChange={e=>setInput(e.target.value)} placeholder='▮' autoComplete='off' autoCapitalize='none' spellCheck={false} aria-label='Terminal command'/><button type='submit' aria-label='Run command'>↵</button></form>
{message&&<div className='terminal-feedback' role='status'>{message}</div>}</div>
    <div className='screen-illustration' aria-hidden='true'><svg viewBox="0 0 300 230" fill="none" stroke="#17212a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 202H286M80 213H252M108 193l11-76q1-8 10-8h104q9 0 8 9l-8 75zM122 181l9-60h98l-9 60zM97 194h148l-9 9H105z"/><path d="m167 140-13 12 12 11m32-23 13 12-15 12m-12-30-8 39"/><path d="M91 12v40m-6 0h12v9H85zM83 61h16l18 27H66zM82 92q9 9 17 0"/><path d="M154 77h109v7H154zM161 85v9m93-9v9M168 76V51h17v25m6 0V39h15v37m6 0V56h12v20m6 0V64h20v12"/><path d="M65 201l-4-24h26l-4 24zM74 178v-60m0 38q-25-2-22-22 18 4 22 22zm0-14q-17-10-13-28 14 8 13 28zm1 18q23-8 20-27-17 8-20 27zm0-36q17-8 13-24-12 7-13 24z"/><path d="M22 201v-40h12v40m4 0v-49h13v49m-25-32h4m12-10h5M262 201v-25h19v25m-14-25-6-20q8-7 11 20m3-1 7-23m-3 22 9-12"/></svg><div className='tiny-note'>✳</div><div className='sticky-doodle'>☺</div><div className='quote-sticky'>“learn<br/> build<br/> collaborate<br/> <b>repeat.</b>”</div></div>
    </div>
    <button className='scroll-to-projects photo-scroll' onClick={goAbout} aria-label='Enter about'><ArrowDown size={26}/></button>
  </section>
 </main>;
}
