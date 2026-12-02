import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const css=fs.readFileSync(new URL('../../packages/scrapbook-ui/src/components/RoyalHall.css',import.meta.url),'utf8');
test('phone hall headings wrap and empty portraits fill the centered frame',()=>{
 assert.match(css,/\.royal-hall \[data-section-typewriter\]>span\[aria-hidden="true"\]\{white-space:normal!important/);
 assert.match(css,/\.royal-hall \.royal-gallery\{min-width:0;max-width:440px;margin-inline:auto\}/);
 assert.match(css,/\.royal-hall \.royal-photo-empty\{position:absolute;inset:0;width:100%/);
});
