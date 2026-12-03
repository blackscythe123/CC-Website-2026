"use client";
import {useRef,useState} from "react";
import {validateJsonSection,type QuestionsConfig} from "@coding-club/content-schema/sections";
import {Button,Field,Textarea} from "@/components/ui";
import {fingerprint} from "@/lib/hooks/useStudioState";
import {useReportDirty} from "./useReportDirty";
import SectionPreview from "./SectionPreview";
import type { PreviewModel } from "./previewModel";

export default function QuestionsEditor({initial,submitting,onSubmit,onCancel,onDirtyChange,preview}:{preview?:(json:unknown)=>PreviewModel;initial:QuestionsConfig|null;submitting:boolean;onSubmit:(data:unknown)=>void;onCancel:()=>void;onDirtyChange?:(dirty:boolean)=>void}){
 const [introduction,setIntroduction]=useState(initial?.introduction||""),[guidance,setGuidance]=useState(initial?.guidance||""),[showErrors,setShowErrors]=useState(false);
 const payload={version:1,introduction:introduction.trim(),...(guidance.trim()?{guidance:guidance.trim()}:{})};
 const baseline=useRef(fingerprint(payload));useReportDirty(fingerprint(payload)!==baseline.current,onDirtyChange);
 const errors=validateJsonSection("q-and-a",payload).errors;
 return <div className="space-y-4">
  <p className="text-sm text-muted">Edit the welcome copy for the dedicated Q&A board. Questions and replies use the existing GitHub Discussions service; moderate them on GitHub. Renaming this section does not change its discussion thread.</p>
  <Field label="Introduction" htmlFor="qa-introduction" hint="Up to 300 characters."><Textarea id="qa-introduction" rows={4} maxLength={300} value={introduction} onChange={e=>setIntroduction(e.target.value)}/></Field>
  <Field label="Guidance (optional)" htmlFor="qa-guidance" hint="Up to 240 characters."><Textarea id="qa-guidance" rows={3} maxLength={240} value={guidance} onChange={e=>setGuidance(e.target.value)}/></Field>
  {showErrors&&errors.length>0&&<ul role="alert" className="text-sm text-danger">{errors.map(error=><li key={error}>{error}</li>)}</ul>}
  {preview?<SectionPreview model={preview(payload)} label="the Q&A board on the site" height={520}/>:null}
  <div className="flex justify-end gap-2"><Button variant="secondary" disabled={submitting} onClick={onCancel}>Cancel</Button><Button loading={submitting} onClick={()=>{setShowErrors(true);if(!errors.length)onSubmit(payload)}}>Save as a request</Button></div>
 </div>;
}
