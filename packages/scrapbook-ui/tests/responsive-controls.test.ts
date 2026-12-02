import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=(file:string)=>fs.readFileSync(new URL(file,import.meta.url),'utf8');
test('narrow laptop artwork uses centered flow rather than a top-pinned absolute SVG',()=>{
 const css=read('../styles/responsive.css');
 const laptop=css.slice(css.indexOf('@media(max-width:1099px)'),css.indexOf('@media(max-width:700px)'));
 assert.match(laptop,/\.screen-illustration\{[^}]*display:flex;align-items:center;justify-content:center/);
 assert.match(laptop,/\.screen-illustration svg\{[^}]*position:static;inset:auto;[^}]*height:auto/);
});
test('broadcast category and paging controls have clear phone-sized targets and no removed tagline',()=>{
 const css=read('../src/components/ClubBroadcast.css').split('/* Keep category choices')[1];
 assert.ok(css);
 assert.match(css,/\.filters button\{[^}]*min-height:54px/);
 const phone=css.slice(css.indexOf('@media(max-width:700px)'));
 assert.match(phone,/\.filters button\{[^}]*min-height:48px/);
 assert.match(phone,/\.controls button\{width:44px;height:44px/);
 assert.doesNotMatch(read('../src/components/broadcast-markup.ts'),/No sound\. Just good news\./);
});
