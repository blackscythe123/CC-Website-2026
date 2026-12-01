// Owner rule 2026-12-01: a club post lives on the main site, a vertical's post lives on THAT vertical's portal.
import test from 'node:test';
import assert from 'node:assert/strict';
import portals from '../../../content/club/portals.json';
import {postUrl,portalUrl,portalTagHref,mainPortalUrl} from '../src/portals';

const verticals=(portals as {vertical:string;domain:string;isDefault?:boolean}[]).filter(p=>!p.isDefault);

test('a_club_post_lives_on_the_main_site',()=>{
 assert.equal(postUrl('club','hello'),'/blog/club/hello');
});
test('a_vertical_post_links_to_its_own_portal_never_the_main_site',()=>{
 assert.ok(verticals.length===8);
 for(const p of verticals){
  assert.equal(postUrl(p.vertical,'x-y'),`https://${p.domain}/posts/x-y`);
  assert.equal(portalUrl(p.vertical),`https://${p.domain}`);
 }
 assert.equal(postUrl('cybersecurity','getting-started-with-ctfs'),'https://cc-cybersecurity-portal.vercel.app/posts/getting-started-with-ctfs');
});
test('an_unknown_vertical_never_gets_a_made_up_main_site_post_address',()=>{
 assert.equal(postUrl('nope','x'),'/blog');
 assert.equal(portalUrl('nope'),null);
 assert.equal(portalUrl('club'),mainPortalUrl);
});
test('portal_tag_chips_open_the_portals_own_blogs_section',()=>{
 assert.equal(portalTagHref('rag'),'/#section-blogs');
});
