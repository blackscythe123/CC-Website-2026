// Bug 2026-12-03 (Voxa on ssncc.in): every tech on a project card got a random icon picked by its position.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {techLogo} from '../src/tech-logos';

test('the_tech_stack_shows_real_logos_or_a_neutral_mark_never_a_random_icon', () => {
  const rust=techLogo('Rust'),kotlin=techLogo('kotlin'),ga=techLogo('GitHub Actions');
  for(const l of [rust,kotlin,ga]){assert.ok(l,'known tech has a logo');assert.match(l!.path,/^M[\d.\s,MLHVCSQTAZmlhvcsqtaz-]+$/);assert.match(l!.hex,/^[0-9A-F]{6}$/i);}
  assert.notEqual(rust!.path,kotlin!.path);
  assert.equal(techLogo('Some in-house tool'),null,'unknown tech gets no logo (the card shows a neutral mark)');
  const card=fs.readFileSync('src/components/Projects.tsx','utf8');
  assert.ok(!/\[i%4\]/.test(card),'icons must never be picked by position');
});
