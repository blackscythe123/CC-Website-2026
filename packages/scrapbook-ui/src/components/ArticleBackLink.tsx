"use client";
import {useEffect,useState,type ReactNode} from 'react';
import {safeBlogReturn,articleHrefWithReturn} from '../article-return';
export default function ArticleBackLink({children,className,href='/#section-blogs'}:{children?:ReactNode;className?:string;href?:string}){
 const [back,setBack]=useState(href);
 useEffect(()=>{const requested=new URL(location.href).searchParams.get('returnTo');setBack(safeBlogReturn(requested,location.origin)||href)},[href]);
 return <a href={back} className={className}>{children||'← Back to blogs'}</a>;
}
export function ArticleReadingLink({href,children,...props}:{href:string;children:ReactNode;rel?:string;className?:string}){
 const [target,setTarget]=useState(href);
 useEffect(()=>{setTarget(articleHrefWithReturn(href,location.href))},[href]);
 return <a href={target} {...props}>{children}</a>;
}
