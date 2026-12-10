import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRoadmap} from '../../packages/content-schema/src/sections.mjs';
const stop={title:'Foundations',summary:'Learn the basics',practice:'Try an example',prerequisites:'None'};
const roadmap={version:1,mode:'sea',name:'Learning path',stops:Array.from({length:5},()=>({...stop}))};
test('legacy roadmaps remain valid and optional connections survive CMS save/publish validation',()=>{
 assert.equal(validateRoadmap(roadmap).ok,true);
 const value={...roadmap,guideResource:'guide',stops:roadmap.stops.map(s=>({...s,trackSlug:'foundations',resourceSlugs:['maths','models']}))};
 const result=validateRoadmap(value);assert.equal(result.ok,true);assert.deepEqual(result.roadmap,value);
});
test('roadmap connection references cannot be URLs, traversal paths or oversized collections',()=>{
 for(const bad of ['../private','https://example.org','Bad Slug','a'.repeat(61)]){
  assert.equal(validateRoadmap({...roadmap,guideResource:bad}).ok,false);
  assert.equal(validateRoadmap({...roadmap,stops:roadmap.stops.map(s=>({...s,trackSlug:bad}))}).ok,false);
  assert.equal(validateRoadmap({...roadmap,stops:roadmap.stops.map(s=>({...s,resourceSlugs:[bad]}))}).ok,false);
 }
 assert.equal(validateRoadmap({...roadmap,stops:roadmap.stops.map(s=>({...s,resourceSlugs:Array(13).fill('maths')}))}).ok,false);
});
