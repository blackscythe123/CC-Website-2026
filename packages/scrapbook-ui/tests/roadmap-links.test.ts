import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {roadmapConnections,selectedResourceIds} from '../src/roadmap-links';
import JourneyLinks from '../src/components/JourneyLinks';
import type {Roadmap,ResourceItem} from '@coding-club/content-schema/sections';
const resource={slug:'maths',title:'Visual maths',url:'https://example.org/maths',description:'Learn visually',type:'video',source:'Guide',level:'beginner'} as ResourceItem;
const roadmap={version:1,mode:'sea',name:'Journey',guideResource:'maths',stops:[{title:'Start',summary:'Learn',practice:'Try',prerequisites:'None',trackSlug:'foundations',resourceSlugs:['maths','missing','maths']}]} as Roadmap;
test('station links resolve published content only and preserve relative portal routes',()=>{
 const connections=roadmapConnections(roadmap,[resource],[{slug:'foundations',title:'Foundations'}],true);
 assert.equal(connections.stops[0].track?.href,'/tracks/foundations');
 assert.equal(connections.stops[0].resources?.href,'?resources=maths#section-resources');
 assert.equal(connections.guide?.href,resource.url);
 const html=renderToStaticMarkup(React.createElement(JourneyLinks,{connections,index:0}));
 assert.match(html,/Explore track: Foundations/);assert.match(html,/Resource Room/);assert.match(html,/noopener noreferrer/);
});
test('unpublished references and disabled Resource Room never produce dead links',()=>{
 const connections=roadmapConnections(roadmap,[],[],true);
 assert.deepEqual(connections.stops,[{track:undefined,resources:undefined}]);assert.equal(connections.guide,undefined);
 assert.equal(renderToStaticMarkup(React.createElement(JourneyLinks,{connections,index:0})), '');
 assert.equal(roadmapConnections(roadmap,[resource],[],false).stops[0].resources,undefined);
});
test('old roadmaps still work without optional connections',()=>{
 assert.equal(renderToStaticMarkup(React.createElement(JourneyLinks,{index:0})), '');
 assert.deepEqual(roadmapConnections({...roadmap,guideResource:undefined,stops:[{...roadmap.stops[0],trackSlug:undefined,resourceSlugs:undefined}]},[resource],[],true).stops,[{track:undefined,resources:undefined}]);
});
test('resource deep links accept bounded identifiers, ignore unsafe input, and deduplicate',()=>{
 assert.deepEqual(selectedResourceIds('?resources=maths,missing,maths,../bad,https://bad'),['maths','missing']);
 assert.deepEqual(selectedResourceIds(''),[]);
 assert.equal(selectedResourceIds('?resources='+Array.from({length:30},(_,i)=>'r'+i).join(',')).length,12);
});
