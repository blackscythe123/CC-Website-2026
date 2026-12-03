import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {isPortalHomeRoute} from '../src/sections-view';
const read=(rel:string)=>fs.readFileSync(new URL(rel,import.meta.url),'utf8');

test('aria-current is only set on the portal home route, not on /posts/*',()=>{
 assert.equal(isPortalHomeRoute('/'),true);assert.equal(isPortalHomeRoute('/verticals/ai-ml'),true);
 assert.equal(isPortalHomeRoute('/posts/hello'),false);assert.equal(isPortalHomeRoute('/tracks'),false);
 const nav=read('../src/components/VerticalNavbar.tsx');
 assert.match(nav,/aria-current=\{isPortalHomeRoute\(path\)&&active===id/);
 assert.match(nav,/is-active/);
 assert.match(read('../styles/vertical-portal.css'),/a\.is-active/);
});

test('the sticky-note arrival is read after mount, never during the first render',()=>{
 const home=read('../src/components/VerticalPortalHome.tsx');
 assert.doesNotMatch(home,/useState\(\(\)=>[^)]*isStickyArrival/);
 // quiet = a preview or a single-section preview (CMS Studio): neither plays the arrival.
 assert.match(home,/const quiet=preview\|\|!!only;/);
 assert.match(home,/useLayoutEffect\(\(\)=>\{const a=!quiet&&isStickyArrival\(slug\)/);
});

test('resizing only resets the resource page when phone/capacity change',()=>{
 const extras=read('../src/components/CommunityExtras.tsx');
 assert.doesNotMatch(extras,/setPhoneCapacity\([^;]*\);setResourcePage\(0\)\}/);
 assert.match(extras,/layout\.current\.phone!==media\.matches\|\|layout\.current\.capacity!==capacity/);
});
