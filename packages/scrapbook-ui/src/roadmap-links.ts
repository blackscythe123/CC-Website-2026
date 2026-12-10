import type {Roadmap,ResourceItem} from '@coding-club/content-schema/sections';
export type JourneyLink={title:string;href:string;external?:boolean};
export type JourneyConnections={stops:{track?:JourneyLink;resources?:JourneyLink}[];guide?:JourneyLink};
/** Only link to published content. References remain CMS-owned, never inferred from titles. */
export function roadmapConnections(roadmap:Roadmap,resources:ResourceItem[],tracks:{slug:string;title:string}[],resourcesEnabled:boolean):JourneyConnections{
 const published=new Set(resources.map(r=>r.slug));
 const guide=resources.find(r=>r.slug===roadmap.guideResource);
 return {guide:guide?{title:guide.title,href:guide.url,external:true}:undefined,stops:roadmap.stops.map(stop=>{
  const track=tracks.find(t=>t.slug===stop.trackSlug);
  const ids=[...new Set(stop.resourceSlugs||[])].filter(id=>published.has(id));
  return {track:track?{title:track.title,href:`/tracks/${encodeURIComponent(track.slug)}`}:undefined,resources:resourcesEnabled&&ids.length?{title:`Explore ${ids.length===1?'resource':'resources'}`,href:`?resources=${encodeURIComponent(ids.join(','))}#section-resources`}:undefined};
 })};
}
export function selectedResourceIds(search:string):string[]{return [...new Set((new URLSearchParams(search).get('resources')||'').split(','))].filter(id=>/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)&&id.length<=60).slice(0,12)}
