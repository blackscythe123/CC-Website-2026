import type {AboutConfig} from '@coding-club/content-schema/sections';
import SectionHeadingText from './SectionHeadingText';
import '../../styles/about-section.css';

/** A vertical's (or the Club's) introduction, written in CMS Studio → Sections → About. Every word comes from
 * about.json; with no file yet it shows an empty state, never sample text. */
export default function AboutSection({id='about',title,about}:{id?:string;title?:string;about:AboutConfig|null}){
 const paragraphs=(about?.intro||'').split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean);
 return <section id={`section-${id}`} className="about-section ssn-scroll-panel" aria-labelledby={`${id}-title`}>
  <header className="about-section__heading">
   <p className="about-section__command">ssn@codingclub:~$ <b>about_</b></p>
   <h2 id={`${id}-title`}><em>//</em> <SectionHeadingText text={(title||'ABOUT US').toUpperCase()}/></h2>
  </header>
  <article className="about-section__paper">
   {about?.heading?<p className="about-section__lead">{about.heading}</p>:null}
   {paragraphs.length?paragraphs.map((p,i)=><p key={i} className="about-section__text">{p}</p>):<p className="about-section__empty">The introduction hasn&apos;t been written yet.</p>}
  </article>
 </section>;
}
