import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=new URL('../../',import.meta.url);
test('homepage explicitly supplies the official logo for social link previews',()=>{
 const source=fs.readFileSync(new URL('apps/main-portal/src/app/layout.tsx',root),'utf8');
 assert.match(source,/openGraph:[\s\S]*?images: \[\{ url: '\/branding\/ssn-coding-club\.png'/);
 assert.match(source,/twitter:.*images: \['\/branding\/ssn-coding-club\.png'\]/);
 assert.match(source,/openGraph: \{ url: siteUrl\(\)/);
 assert.match(source,/metadataBase: new URL\(siteUrl\(\)\)/);
 assert.ok(fs.statSync(new URL('apps/main-portal/public/branding/ssn-coding-club.png',root)).size>0);
});
