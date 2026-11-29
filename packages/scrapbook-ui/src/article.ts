// Pure helpers for blog reading and browsing: reading time, previous/next, related posts, tag links and the /blog filter.
export type PostRef={slug:string;vertical:string;title:string;date:string;tags:string[];author?:string;summary?:string};

const WORDS_PER_MINUTE=200;
/** Reading time in whole minutes (at least 1) for plain text or rendered HTML. */
export function readingMinutes(textOrHtml:string):number{
 const words=textOrHtml.replace(/<[^>]+>/g,' ').split(/\s+/).filter(Boolean).length;
 return Math.max(1,Math.ceil(words/WORDS_PER_MINUTE));
}

const byNewest=<T extends PostRef>(a:T,b:T)=>a.date<b.date?1:a.date>b.date?-1:a.slug.localeCompare(b.slug);
const same=(a:PostRef,b:PostRef)=>a.vertical===b.vertical&&a.slug===b.slug;

/** Older ("previous") and newer ("next") post in the same vertical as the current one; either can be null. */
export function postNeighbors<T extends PostRef>(posts:T[],current:PostRef):{previous:T|null;next:T|null}{
 const list=posts.filter(p=>p.vertical===current.vertical).sort(byNewest);
 const i=list.findIndex(p=>same(p,current));
 if(i<0)return {previous:null,next:null};
 return {previous:list[i+1]??null,next:list[i-1]??null};
}

const norm=(t:string)=>t.trim().toLowerCase();
/** Up to `limit` posts: the ones sharing most tags first, then the rest of the same vertical, newest first. Never the current post. */
export function relatedPosts<T extends PostRef>(posts:T[],current:PostRef,limit=3):T[]{
 const mine=new Set(current.tags.map(norm));
 const scored=posts.filter(p=>!same(p,current)).map(p=>({p,shared:p.tags.filter(t=>mine.has(norm(t))).length})).filter(x=>x.shared>0||x.p.vertical===current.vertical);
 scored.sort((a,b)=>b.shared-a.shared||(a.p.vertical===current.vertical?0:1)-(b.p.vertical===current.vertical?0:1)||byNewest(a.p,b.p));
 return scored.slice(0,limit).map(x=>x.p);
}

/** Main-site link that lists every post with this tag. */
export const tagHref=(tag:string,base='')=>`${base}/blog?tag=${encodeURIComponent(tag)}`;

export type BlogFilter={q:string;tag:string};
export function parseBlogFilter(params:URLSearchParams|{get(name:string):string|null}):BlogFilter{
 return {q:(params.get('q')||'').trim(),tag:(params.get('tag')||'').trim()};
}
/** Query string for the address bar ("" when nothing is filtered), so a filtered list can be shared. */
export function blogFilterQuery(f:BlogFilter):string{
 const p=new URLSearchParams();if(f.q.trim())p.set('q',f.q.trim());if(f.tag.trim())p.set('tag',f.tag.trim());
 const s=p.toString();return s?`?${s}`:'';
}
/** What to show when the address changes: the address's filter, or null when it only echoes what is already typed (so trailing spaces survive). */
export function syncFilterFromUrl(url:BlogFilter,current:BlogFilter):BlogFilter|null{
 if(url.q===current.q.trim()&&url.tag===current.tag.trim())return null;
 return {q:url.q,tag:url.tag};
}
/** Filter by title/tag/author/summary words (all words must match) and an exact tag. */
export function filterPosts<T extends PostRef>(posts:T[],f:BlogFilter):T[]{
 const words=norm(f.q).split(/\s+/).filter(Boolean),tag=norm(f.tag);
 return posts.filter(p=>{
  if(tag&&!p.tags.some(t=>norm(String(t))===tag))return false;
  const hay=norm([p.title,p.author||'',p.summary||'',p.vertical,...p.tags.map(String)].join(' '));
  return words.every(w=>hay.includes(w));
 });
}
/** Every tag used, most used first, for the filter chips. */
export function allTags(posts:PostRef[]):string[]{
 const counts=new Map<string,{label:string;n:number}>();
 for(const p of posts)for(const t of p.tags.map(String)){const k=norm(t);if(!k)continue;const c=counts.get(k);if(c)c.n++;else counts.set(k,{label:t.trim(),n:1})}
 return [...counts.values()].sort((a,b)=>b.n-a.n||a.label.localeCompare(b.label)).map(c=>c.label);
}

/** Up to two letters for an avatar. Counts whole characters, so an emoji or other surrogate pair is never cut in half. */
export function initialsOf(name:string):string{return Array.from(name.trim()).slice(0,2).join('').toUpperCase()}
