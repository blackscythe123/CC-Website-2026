import test from 'node:test';
import assert from 'node:assert/strict';
import registry from '../../../content/club/portals.json';
import {articleHrefWithReturn,safeBlogReturn} from '../src/article-return';
const main='https://'+registry.find(p=>p.isDefault)!.domain;
const vertical=registry.find(p=>'vertical' in p&&p.vertical==='ai-ml')!;
const ai='https://'+vertical.domain;
test('a cross-domain article returns to its originating home blog section, including through related posts',()=>{
 const first=articleHrefWithReturn(ai+'/posts/story',main+'/#section-blogs');
 assert.equal(safeBlogReturn(new URL(first).searchParams.get('returnTo'),ai),main+'/#section-blogs');
 const next=articleHrefWithReturn('/posts/next',first);
 assert.equal(new URL(next).searchParams.get('returnTo'),main+'/#section-blogs');
});
test('each portal and local vertical preview return to their own blogs',()=>{
 for(const p of registry.filter(p=>!p.isDefault)){
  const origin='https://'+p.domain;
  assert.equal(new URL(articleHrefWithReturn('/posts/story',origin+'/#section-blogs')).searchParams.get('returnTo'),origin+'/#section-blogs');
 }
 assert.equal(new URL(articleHrefWithReturn('/posts/story','http://localhost:3012/verticals/ai-ml#section-blogs')).searchParams.get('returnTo'),'http://localhost:3012/verticals/ai-ml#section-blogs');
});
test('unsafe return links cannot redirect to other websites, management pages or non-blog anchors',()=>{
 for(const raw of ['https://evil.example/#section-blogs',main+'/admin#section-blogs',main+'/#section-verticals','javascript:alert(1)',main+'/?x=1#section-blogs',main+'/verticals/not-a-vertical#section-blogs'])assert.equal(safeBlogReturn(raw,ai),null);
 assert.equal(safeBlogReturn(null,ai),null);
});
