import {ArticleReadingLink as Link} from './ArticleBackLink';
import type {ReactNode} from 'react';
import {ArticleBody,CopyLinkButton} from './ArticleClient';
import {tagHref as defaultTagHref,initialsOf} from '../article';

export type ArticleData={title:string;date:string;author:string;authorUsername?:string;authorAvatar?:string;summary?:string;coverImage?:string;tags:string[];readMinutes:number;contentHtml:string};
export type ArticleLink={title:string;href:string};

/**
 * The one article layout used by the main site and every vertical portal, so a post reads the same everywhere.
 * Each site keeps its own chrome: it passes `before` (breadcrumb / back link) and `children` (comments).
 */
export default function Article({post,kicker,before,previous,next,related=[],tagHref=defaultTagHref,children}:{post:ArticleData;kicker?:ReactNode;before?:ReactNode;previous?:ArticleLink|null;next?:ArticleLink|null;related?:ArticleLink[];tagHref?:(tag:string)=>string;children?:ReactNode}){
 const initials=initialsOf(post.author);
 return <article className="ccp-article">
  <div className="ccp-backlinks">{before}</div>
  <div className="ccp-masthead"><span>THE SSN CHRONICLE</span></div>
  <header className="ccp-header">
   {kicker&&<div className="ccp-kicker">{kicker}</div>}
   <h1>{post.title}</h1>
   {post.summary&&<p className="ccp-summary">{post.summary}</p>}
   <div className="ccp-byline">
    {post.authorAvatar?<img className="ccp-avatar" src={post.authorAvatar} alt="" width={40} height={40} loading="lazy" decoding="async"/>:<span className="ccp-avatar ccp-avatar-initials" aria-hidden="true">{initials}</span>}
    <p>
     <span>By <strong>{post.author}</strong>{post.authorUsername&&<> (<a href={`https://github.com/${post.authorUsername}`} target="_blank" rel="noopener noreferrer">@{post.authorUsername}</a>)</>}</span>
     <span aria-hidden="true"> · </span>{post.date&&<><time dateTime={post.date}>{post.date}</time><span aria-hidden="true"> · </span></>}
     <span>{post.readMinutes} min read</span>
    </p>
    <CopyLinkButton/>
   </div>
  </header>
  {post.coverImage&&<img className="ccp-cover" src={post.coverImage} alt="" width={1200} height={630} loading="eager" fetchPriority="high" decoding="async"/>}
  <ArticleBody html={post.contentHtml}/>
  <footer className="ccp-footer">
   {post.tags.length>0&&<ul className="ccp-tags" aria-label="Tags">{post.tags.map(t=><li key={t}><a href={tagHref(String(t))}>#{String(t)}</a></li>)}</ul>}
   {(previous||next)&&<nav className="ccp-prevnext" aria-label="More from this vertical">
    {previous?<Link href={previous.href} rel="prev"><small>Previous</small><span>{previous.title}</span></Link>:<span/>}
    {next?<Link href={next.href} rel="next"><small>Next</small><span>{next.title}</span></Link>:<span/>}
   </nav>}
   {related.length>0&&<section className="ccp-related" aria-label="Related posts"><h2>Keep reading</h2><ul>{related.map(r=><li key={r.href}><Link href={r.href}>{r.title}</Link></li>)}</ul></section>}
  </footer>
  {children}
 </article>;
}
