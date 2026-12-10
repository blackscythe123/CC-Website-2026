import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {safeSourceHref} from '../src/broadcast-source';
test('broadcast sources retain HTTPS article links and reject active or credential-bearing URLs',()=>{
 assert.equal(safeSourceHref('https://example.org/article'),'https://example.org/article');
 for(const value of ['javascript:alert(1)','data:text/html,test','//evil.example','https://user:secret@example.org/'])assert.equal(safeSourceHref(value),null);
 const code=fs.readFileSync(new URL('../src/components/broadcast-runtime.js',import.meta.url),'utf8');
 assert.match(code,/a.className='broadcast-source-link'/);
 assert.match(code,/a.rel='noopener noreferrer'/);
});
