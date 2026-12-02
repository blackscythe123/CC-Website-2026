"use client";
import {useMemo,useRef,useState} from "react";
import SectionPreview from "./SectionPreview";
import {aboutPreview} from "./previewModel";
import {validateJsonSection,type AboutConfig} from "@coding-club/content-schema/sections";
import {Button,Field,Input,Textarea} from "@/components/ui";
import {fingerprint} from "@/lib/hooks/useStudioState";
import {useReportDirty} from "./useReportDirty";

const clean=(s:string)=>s.replace(/\r\n/g,"\n").trim();
/** The About file (about.json): the short tagline, plus an optional heading and intro, in plain text. Empty fields are left out. */
export function aboutPayload({tagline="",heading="",intro=""}:{tagline?:string;heading?:string;intro?:string}){
 const t=clean(tagline).split("\n").map(l=>l.trim()).filter(Boolean).join("\n");
 return {version:1,...(t?{tagline:t}:{}),...(clean(heading)?{heading:clean(heading)}:{}),...(clean(intro)?{intro:clean(intro)}:{})};
}

export default function AboutEditor({initial,submitting,onSubmit,onCancel,onDirtyChange,scope,sections}:{initial:AboutConfig|null;submitting:boolean;onSubmit:(data:unknown)=>void;onCancel:()=>void;onDirtyChange?:(dirty:boolean)=>void;scope?:string;sections?:{type:string;title?:string}[]}){
 const [tagline,setTagline]=useState(initial?.tagline||""),[heading,setHeading]=useState(initial?.heading||""),[intro,setIntro]=useState(initial?.intro||""),[showErrors,setShowErrors]=useState(false);
 const payload=aboutPayload({tagline,heading,intro});
 const preview=useMemo(()=>scope?aboutPreview(scope,{version:1,...(tagline.trim()?{tagline}:{}),...(heading.trim()?{heading}:{}),...(intro.trim()?{intro}:{})} as AboutConfig,sections):null,[scope,sections,tagline,heading,intro]);
 const baseline=useRef(fingerprint(payload));useReportDirty(fingerprint(payload)!==baseline.current,onDirtyChange);
 const errors=validateJsonSection("about",payload).errors;
 const lines=tagline.split("\n").filter(l=>l.trim()).length;
 return <div className="space-y-4">
  <fieldset className="space-y-2 rounded-lg border border-border p-4"><legend className="px-1 text-sm font-bold">Card tagline (always shown)</legend>
  <p className="text-sm text-muted">The short line on your sticky note on the main site, on the card that opens your site and on the People page. It always shows, whatever is switched on. Plain text only.</p>
  <Field label="Tagline" htmlFor="about-tagline" hint={`${lines}/4 lines, ${clean(tagline).length}/120 characters. Each line is one row on the sticky note.`}><Textarea id="about-tagline" rows={4} maxLength={120} placeholder={"Think sharper.\nSolve smarter."} value={tagline} onChange={e=>setTagline(e.target.value)}/></Field>
  </fieldset>
  <fieldset className="space-y-2 rounded-lg border border-border p-4"><legend className="px-1 text-sm font-bold">About block on your site (only when switched on)</legend>
  <p className="text-sm text-muted">A heading and a few paragraphs shown as an About section on your own site, only while “About block” is ticked in “Shown on the portal”. Plain text only.</p>
  <Field label="Heading (optional)" htmlFor="about-heading" hint={`${heading.trim().length}/80 characters.`}><Input id="about-heading" maxLength={80} value={heading} onChange={e=>setHeading(e.target.value)}/></Field>
  <Field label="Introduction (optional)" htmlFor="about-intro" hint={`${intro.trim().length}/1500 characters. Leave an empty line between paragraphs.`}><Textarea id="about-intro" rows={10} maxLength={1500} value={intro} onChange={e=>setIntro(e.target.value)}/></Field>
  </fieldset>
  {preview&&<SectionPreview model={preview} label={scope==="club"?"the main site's About":"your card and About block"} height={scope==="club"?460:900}/>}
  {showErrors&&errors.length>0&&<ul role="alert" className="text-sm text-danger">{errors.map(error=><li key={error}>{error}</li>)}</ul>}
  <div className="flex justify-end gap-2"><Button variant="secondary" disabled={submitting} onClick={onCancel}>Cancel</Button><Button loading={submitting} onClick={()=>{setShowErrors(true);if(!errors.length)onSubmit(payload)}}>Save as a request</Button></div>
 </div>;
}
