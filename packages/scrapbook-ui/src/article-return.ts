import registry from '../../../content/club/portals.json';
/** Accept only our configured sites (or the current preview origin) and a real blog-section route. */
export function safeBlogReturn(raw:string|null,currentOrigin:string):string|null{
 if(!raw)return null;
 try{
  const url=new URL(raw,currentOrigin);
  const origins=new Set([currentOrigin,...registry.map(p=>'https://'+p.domain)]);
  const vertical=registry.some(p=>'vertical' in p&&url.pathname==='/verticals/'+p.vertical);
  if(!origins.has(url.origin)||!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash!=='#section-blogs'||(url.pathname!=='/'&&!vertical))return null;
  return url.href;
 }catch{return null}
}
/** Decorate the canonical post link with its source; keep that source while reading related posts. */
export function articleHrefWithReturn(href:string,sourceHref:string):string{
 const source=new URL(sourceHref),target=new URL(href,source);
 let back=safeBlogReturn(source.searchParams.get('returnTo'),source.origin);
 if(!back){const path=source.pathname.startsWith('/verticals/')?source.pathname.replace(/\/$/,''):'/';back=safeBlogReturn(source.origin+path+'#section-blogs',source.origin)}
 if(back)target.searchParams.set('returnTo',back);
 return target.href;
}
