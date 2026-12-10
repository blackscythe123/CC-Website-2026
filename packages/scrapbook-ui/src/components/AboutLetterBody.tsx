import React from 'react';
/** Keep the letter's folds and animation targets; published paragraphs replace the default body. */
export default function AboutLetterBody({intro}:{intro?:string}){
 const paragraphs=(intro||'').split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean);
 return (<div className="about-letter-fold"><div className="about-letter-copy">
      {paragraphs.length ? paragraphs.map((paragraph, index) => <section key={index} className="about-copy-section"><span className="about-copy-index">{String(index+1).padStart(2,'0')} / {index===0?'WHO WE ARE':index===1?'WHAT WE DO':'ABOUT US'}</span><div>{index<2&&<h3>{index===0?'Different interests. Shared curiosity.':'Ideas deserve a place to begin.'}</h3>}<p>{paragraph}</p></div></section>) : <>
      <section className="about-copy-section"><span className="about-copy-index">01 / WHO WE ARE</span><div><h3>Different interests. Shared curiosity.</h3><p>We’re SSN Coding Club—a community of learners and builders exploring technology together. Some of us are writing our first lines of code. Others are experimenting with new tools or bringing their next project to life. There’s room for both, and everything in between.</p></div></section>
      <section className="about-copy-section"><span className="about-copy-index">02 / WHAT WE DO</span><div><h3>Ideas deserve a place to begin.</h3><p>Through workshops, projects, events and conversations, we make space to try things out. Our verticals let you follow your interests—from building applications and exploring AI to design, cybersecurity, open source and more.</p></div></section>
      </>}
      <div className="about-letter-values"><div><b>Learn.</b><span>Ask questions.<br/>Share what you discover.</span></div><div><b>Build.</b><span>Experiment with an idea.<br/>Make it real, together.</span></div><div><b>Belong.</b><span>Find collaborators.<br/>Grow at your own pace.</span></div></div>
      {!paragraphs.length&&<section className="about-copy-section about-copy-invitation"><span className="about-copy-index">03 / YOUR PLACE HERE</span><div><h3>You don’t have to arrive as an expert.</h3><p>Bring a question, a half-formed idea, or simply a willingness to explore. Find a vertical that catches your eye, join a conversation, and take your next step with us.</p></div></section>}
      <footer><span>For your next idea,<br/>and the people you’ll meet along the way.</span><strong>See you around,<br/>SSN Coding Club ♡</strong></footer>
     </div></div>);
}
