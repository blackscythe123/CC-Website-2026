'use client';
import {useEffect,useRef,useState} from 'react';
import {codeTextToCopy} from './code-text';

/** Copies the address of the current page. */
export function CopyLinkButton({label='Copy link'}:{label?:string}){
 const [done,setDone]=useState(false);
 return <button type="button" className="ccp-copy-link" onClick={async()=>{try{await navigator.clipboard.writeText(location.href.split('#')[0]);setDone(true);setTimeout(()=>setDone(false),2000)}catch{window.prompt('Copy this link',location.href)}}}><span aria-live="polite">{done?'Link copied':label}</span></button>;
}

/** The article's rendered HTML. Every code block gets a Copy button. */
export function ArticleBody({html}:{html:string}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const root=ref.current;if(!root)return;
  const added:HTMLButtonElement[]=[];
  root.querySelectorAll('pre').forEach(pre=>{
   if(pre.querySelector(':scope > .ccp-copy-code'))return;
   const b=document.createElement('button');b.type='button';b.className='ccp-copy-code';b.textContent='Copy';b.setAttribute('aria-label','Copy code to clipboard');
   b.addEventListener('click',async()=>{const text=codeTextToCopy(pre);try{await navigator.clipboard.writeText(text);b.textContent='Copied'}catch{b.textContent='Press Ctrl+C'}setTimeout(()=>{b.textContent='Copy'},2000)});
   pre.appendChild(b);added.push(b);
  });
  return()=>{added.forEach(b=>b.remove())};
 },[html]);
 return <div ref={ref} className="ccp-body" dangerouslySetInnerHTML={{__html:html}}/>;
}
