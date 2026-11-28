'use client';
import {useEffect,useState} from 'react';
import {validateLeaderboard,MAX_LEADERBOARD_BYTES,type Leaderboard} from '@coding-club/content-schema/sections';
import {CodingLeaderboard} from './CommunityExtras';
import PlannedSectionPreview from './PlannedSectionPreview';
/**
 * Leaderboard that refreshes without a redeploy: shows the copy built into the site, then swaps in the latest
 * published file from the portal's own route (cached ~5 min on the server). Anything invalid keeps the built copy.
 */
export default function LiveLeaderboard({url,initial,title,label}:{url:string;initial:Leaderboard|null;title?:string;label:string}){
 const [board,setBoard]=useState<Leaderboard|null>(initial);
 useEffect(()=>{const ctrl=new AbortController();
  fetch(url,{signal:ctrl.signal}).then(async r=>{if(!r.ok)return;const text=await r.text();if(text.length>MAX_LEADERBOARD_BYTES)return;const result=validateLeaderboard(JSON.parse(text));if(result.ok&&result.leaderboard)setBoard(result.leaderboard)}).catch(()=>{});
  return()=>ctrl.abort()},[url]);
 const key=(board?.boards||[]).map(b=>b.id+':'+b.entries.length).join('|');
 if(process.env.NODE_ENV==='development'&&!(board?.boards||[]).some(b=>b.entries.length))return <PlannedSectionPreview type="leaderboard" title={title} label={label}/>;
 return <CodingLeaderboard key={key} title={title} label={label} boards={board?.boards||[]}/>;
}
