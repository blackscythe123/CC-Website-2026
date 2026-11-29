// Shared SEO for the vertical portals (metadata, per-post OpenGraph, sitemap, robots), so the 8 portals stay thin and identical.
// The origin of each portal comes from the registry (content/club/portals.json), never from a hardcoded domain.
import type {Metadata,MetadataRoute} from 'next';
import portals from '../../../content/club/portals.json';

type Portal={id:string;domain:string};
// portals.json is the canonical origin of every portal (these are the live hosts today).
// When a vertical team deploys on its final subdomain, update `domain` in content/club/portals.json (CLAUDE.md, Production Migration Rule);
// canonical URLs, sitemaps and robots here follow it automatically.
const registry=portals as Portal[];

/** https origin of a portal from the registry; throws for an unregistered id so a typo fails the build. */
export function portalOrigin(portalId:string):string{
 const p=registry.find(x=>x.id===portalId);
 if(!p)throw new Error(`Portal "${portalId}" is not in content/club/portals.json`);
 return `https://${p.domain}`;
}
/** Absolute URL for a path or an already-absolute link. */
export function absoluteUrl(origin:string,pathOrUrl:string):string{
 if(/^https?:\/\//i.test(pathOrUrl))return pathOrUrl;
 return `${origin}${pathOrUrl.startsWith('/')?'':'/'}${pathOrUrl}`;
}

/** Root-layout metadata: base URL, "%s | <portal>" titles, OpenGraph and Twitter cards. */
export function portalMetadata({portalId,name,description}:{portalId:string;name:string;description:string}):Metadata{
 const title=`${name} | SSN Coding Club`;
 return {
  metadataBase:new URL(portalOrigin(portalId)),
  title:{default:title,template:`%s | ${name}`},
  description,
  openGraph:{siteName:'SSN Coding Club',type:'website',title,description},
  twitter:{card:'summary_large_image',title,description},
 };
}

export type SeoPost={slug:string;title:string;summary?:string;date?:string;author?:string;coverImage?:string;tags?:string[]};
/** Per-post metadata: article OpenGraph with published time, author and cover image. The layout's template adds the portal name. */
export function postMetadata(portalId:string,post:SeoPost):Metadata{
 const origin=portalOrigin(portalId),url=`${origin}/posts/${post.slug}`;
 const images=post.coverImage?[absoluteUrl(origin,post.coverImage)]:undefined;
 return {
  title:post.title,
  description:post.summary,
  alternates:{canonical:url},
  openGraph:{type:'article',url,title:post.title,description:post.summary,...(post.date?{publishedTime:post.date}:{}),...(post.author?{authors:[post.author]}:{}),...(post.tags?.length?{tags:post.tags}:{}),...(images?{images}:{})},
  twitter:{card:images?'summary_large_image':'summary',title:post.title,description:post.summary,...(images?{images}:{})},
 };
}

/** Home, tracks and every post (with its date) and track page. */
export function portalSitemap(portalId:string,posts:{slug:string;date?:string}[],trackSlugs:string[]):MetadataRoute.Sitemap{
 const o=portalOrigin(portalId);
 return [
  {url:`${o}/`},
  ...(trackSlugs.length?[{url:`${o}/tracks`}]:[]),
  ...trackSlugs.map(s=>({url:`${o}/tracks/${s}`})),
  ...posts.map(p=>({url:`${o}/posts/${p.slug}`,...(p.date?{lastModified:p.date}:{})})),
 ];
}
export function portalRobots(portalId:string):MetadataRoute.Robots{
 const o=portalOrigin(portalId);
 return {rules:{userAgent:'*',allow:'/'},sitemap:`${o}/sitemap.xml`};
}

/** The starter template is not a site: it points crawlers away and lists nothing, so it never duplicates the real portal it borrows its id from. */
export function templatePortalRobots():MetadataRoute.Robots{return {rules:{userAgent:'*',disallow:'/'}}}
export function templatePortalSitemap():MetadataRoute.Sitemap{return []}
