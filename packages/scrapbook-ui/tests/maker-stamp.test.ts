import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const component=fs.readFileSync(new URL('../src/components/MakerStamp.tsx',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../styles/maker-stamp.css',import.meta.url),'utf8');
test('maker credit uses live elements with an accessible credit and an ornamental press tool',()=>{
 assert.match(component,/aria-label="Website credits"/);
 assert.match(component,/FULL STACK TEAM/);
 assert.match(component,/maker-stamp-tool" aria-hidden="true"/);
 assert.doesNotMatch(component,/<img|<canvas|href=/);
});
test('stamp replays on entry and respects reduced motion',()=>{
 assert.match(component,/setPressed\(entry.isIntersecting\)/);
 assert.match(component,/observer.disconnect\(\)/);
 assert.match(css,/@keyframes maker-tool-press/);
 assert.match(css,/@keyframes maker-ink-print/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
