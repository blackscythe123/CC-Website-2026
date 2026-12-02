// Bug 2026-12-03: every vertical portal showed initials ("SI", "FL") instead of the author's GitHub picture,
// because the portals' post loader dropped authorUsername / authorAvatar that the main site keeps.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { authorPicture } from "../../packages/content-schema/src/author.mjs";

const root = path.resolve(import.meta.dirname, "../..");

test("a_vertical_post_shows_its_authors_github_picture", () => {
  assert.deepEqual(authorPicture({ authorUsername: "blackscythe123", authorAvatar: "https://github.com/blackscythe123.png" }),
    { authorUsername: "blackscythe123", authorAvatar: "https://github.com/blackscythe123.png" });
  // No picture saved: fall back to the username's GitHub picture, like the main site.
  assert.deepEqual(authorPicture({ authorUsername: "Itz-mehanth" }), { authorUsername: "Itz-mehanth", authorAvatar: "https://github.com/Itz-mehanth.png" });
  // Nothing usable: no picture, so the initials stay.
  assert.deepEqual(authorPicture({}), {});
  // Never an unsafe picture link or a made-up username.
  assert.deepEqual(authorPicture({ authorAvatar: "javascript:alert(1)" }), {});
  assert.deepEqual(authorPicture({ authorUsername: "a/../b", authorAvatar: "http://x.example/a.png" }), {});
});

test("every_vertical_portal_and_the_template_pass_the_author_picture_to_the_article", () => {
  const loaders = fs.readdirSync(path.join(root, "apps"))
    .map((app) => path.join(root, "apps", app, "src/lib/posts.ts"))
    .filter((f) => fs.existsSync(f) && !f.includes(`${path.sep}main-portal${path.sep}`));
  assert.ok(loaders.length >= 9, `expected the 8 portals and the template, found ${loaders.length}`);
  for (const f of loaders) {
    const src = fs.readFileSync(f, "utf8");
    const uses = src.match(/\.\.\.authorPicture\(data\)/g) || [];
    assert.equal(uses.length, 2, `${path.relative(root, f)}: the post list and the post page must both spread authorPicture(data)`);
  }
});
