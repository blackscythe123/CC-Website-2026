// Read-only public-site smoke test. Run after deployment and again after a domain cutover.
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const portals=JSON.parse(fs.readFileSync(path.join(root,'content/club/portals.json'),'utf8'));
const cmsOrigin=new URL(JSON.parse(fs.readFileSync(path.join(root,'content/club/site.json'),'utf8')).cmsUrl).origin;
const hosts=new Set(portals.map(p=>p.domain));
const main=portals.find(p=>p.isDefault);
const rows=[];
async function probe(url){
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:'follow'});
  const text=await response.text();
  const emptyBoard=url.endsWith('/api/leaderboard')&&response.status===404&&text.trim()==='null';
  const html=response.headers.get('content-type')?.includes('text/html');
  const managementLink=html&&[...text.matchAll(/<a[^>]+href=["']([^"']+)["']/g)].some(([,href])=>{try{const target=new URL(href,response.url);return target.origin===cmsOrigin||/^\/admin(?:\/|$)/.test(target.pathname);}catch{return false;}});
  const management=html&&(/Write a Post|CMS Studio|\(\/admin\)/.test(text)||managementLink);
  const row={url,status:response.status,final:response.url,emptyBoard,management,ok:(response.ok||emptyBoard)&&!management};
  if(url.includes('/verticals/')){
   const slug=new URL(url).pathname.split('/').pop();const target=portals.find(p=>p.vertical===slug);
   if(target&&new URL(response.url).origin!==`https://${target.domain}`)row.ok=false;
  }
  rows.push(row);return text;
 }catch(e){rows.push({url,ok:false,error:e.message});return '';}
}
async function batch(items){let index=0;await Promise.all(Array.from({length:Math.min(8,items.length)},async()=>{while(index<items.length){const url=items[index++];await probe(url);}}));}
const roots=portals.map(p=>`https://${p.domain}/`);
const routes=roots.flatMap(base=>['','sitemap.xml','robots.txt','api/leaderboard','api/comments-theme'].map(p=>base+p));
const extra=new Set();
for(const base of roots){
 const html=await probe(base);
 for(const [,href] of html.matchAll(/href="([^"]+)"/g)){
  const url=new URL(href.replaceAll('&amp;','&'),base);
  if(hosts.has(url.hostname)&&!/^\/(?:admin|_next|api\/auth)/.test(url.pathname)){url.hash='';extra.add(url.href);}
 }
 const sitemap=await probe(base+'sitemap.xml');
 for(const [,loc] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g))if(hosts.has(new URL(loc).hostname))extra.add(loc);
}
for(const p of portals.filter(p=>!p.isDefault))extra.add(`https://${main.domain}/verticals/${p.vertical}`);
await batch([...new Set([...routes,...extra])].filter(url=>!rows.some(r=>r.url===url)));
for(const row of rows)console.log(`${row.ok?'PASS':'FAIL'} ${row.status??'ERROR'} ${row.url}${row.emptyBoard?' (no published leaderboard)':row.management?' (public management content)':''}${row.error?' '+row.error:''}`);
console.log(`${rows.filter(r=>r.ok).length}/${rows.length} public endpoints passed.`);
if(rows.some(r=>!r.ok))process.exitCode=1;
