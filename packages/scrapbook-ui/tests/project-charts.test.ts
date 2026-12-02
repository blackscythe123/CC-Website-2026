import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {isProjectReturnGesture,projectPaperSize} from '../src/components/project-chart-gestures';
import {projectContentCSS} from '../src/components/projectsStandaloneCSS';
test('chart return requires a deliberate left drag and respects page scrolling and cancellation',()=>{
 assert.equal(isProjectReturnGesture(-120,10),true);
 for(const [dx,dy,cancelled] of [[-70,0,false],[120,0,false],[-100,200,false],[-120,0,true]] as const)assert.equal(isProjectReturnGesture(dx,dy,cancelled),false);
});
test('short and detailed projects use appropriately sized previews',()=>{
 assert.equal(projectPaperSize({features:['One','Two'],desc:'A small tool.'}),'compact');
 assert.equal(projectPaperSize({features:Array(7).fill('Feature'),desc:'A tool.'}),'full');
 assert.equal(projectPaperSize({features:['One'],desc:'x'.repeat(220)}),'full');
});
test('paper grows with content and keeps stack and controls below it',()=>{
 assert.match(projectContentCSS,/height:auto!important;min-height:0;max-height:none/);
 assert.match(projectContentCSS,/\.stack-area\{position:static/);
 assert.match(projectContentCSS,/\.paper \.roll-back\{position:relative/);
 const code=fs.readFileSync(new URL('../src/components/Projects.tsx',import.meta.url),'utf8');
 assert.match(code,/selectedRef\.current=null;setSelected\(null\)/);
 assert.match(code,/gsap\.set\(returned,\{visibility:'visible'\}\)/);
 assert.doesNotMatch(code,/Pocket Notes|short-content-demo/);
});
