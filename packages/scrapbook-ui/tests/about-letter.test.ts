import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import AboutLetterBody from '../src/components/AboutLetterBody';
const render=(intro?:string)=>renderToStaticMarkup(React.createElement(AboutLetterBody,{intro}));
test('published About paragraphs replace the old body, exactly once, inside the unfolding letter',()=>{
 const about={intro:'A student community for curious builders.\n\nWorkshops and projects help us learn together.'};
 const paragraphs=about.intro.split(/\n\s*\n/);
 const html=render(about.intro);
 for(const paragraph of paragraphs)assert.equal(html.split(paragraph).length-1,1);
 assert.doesNotMatch(html,/Some of us are writing our first lines|Through workshops, projects, events and conversations|Bring a question, a half-formed idea/);
 assert.match(html,/about-letter-fold/);assert.match(html,/about-letter-copy/);
 assert.equal((html.match(/class="about-copy-section"/g)||[]).length,paragraphs.length);
});
test('the default letter remains available when no introduction is published',()=>{
 for(const value of [undefined,'','   ']){
  const html=render(value);assert.match(html,/Some of us are writing our first lines/);assert.match(html,/about-copy-invitation/);
 }
});
test('custom About text supports any paragraph count and stays plain text',()=>{
 const html=render('First paragraph.\n\nSecond paragraph.\n\n<script>not markup</script>');
 assert.equal((html.match(/class="about-copy-section"/g)||[]).length,3);
 assert.match(html,/&lt;script&gt;not markup&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>/);
});
