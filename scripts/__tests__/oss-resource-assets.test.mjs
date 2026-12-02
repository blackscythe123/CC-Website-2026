import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../..');
test('OSS ships both responsive resource cabinet decorations',()=>{
 for(const name of ['cabinet-study-decor-v1.webp','cabinet-study-decor-v1-small.webp']){
  const file=fs.readFileSync(path.join(root,'apps/oss-portal/public/images/community',name));
  assert.equal(file.toString('ascii',0,4),'RIFF');
  assert.equal(file.toString('ascii',8,12),'WEBP');
 }
});
