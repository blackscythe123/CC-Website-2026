// Owner decision 2026-12-03: the main site's blog order is set in the CMS (pinned posts first, then newest).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { orderPinned, validateSectionsConfig } from "../../packages/content-schema/src/sections.mjs";

const posts = [
  { vertical: "club", slug: "newest" },
  { vertical: "ai-ml", slug: "middle" },
  { vertical: "full-stack", slug: "oldest" },
];

test("pinned_posts_lead_the_main_page_in_their_order_then_the_rest_newest_first", () => {
  const out = orderPinned(posts, ["full-stack/oldest", "club/gone", "ai-ml/middle"]).map((p) => p.slug);
  assert.deepEqual(out, ["oldest", "middle", "newest"], "a pin to a deleted post is skipped");
  assert.deepEqual(orderPinned(posts, undefined).map((p) => p.slug), ["newest", "middle", "oldest"], "no pins: newest first, as before");
});

test("only_the_club_config_can_pin_posts", () => {
  const cfg = (pinnedPosts) => ({ version: 1, sections: [], pinnedPosts });
  assert.ok(validateSectionsConfig(cfg(["full-stack/oldest"]), "club").ok);
  assert.ok(!validateSectionsConfig(cfg(["full-stack/oldest", "full-stack/oldest"]), "club").ok, "a post is pinned once");
  assert.ok(!validateSectionsConfig(cfg(["../etc/passwd"]), "club").ok, "only <scope>/<slug>");
  assert.ok(!validateSectionsConfig(cfg(Array.from({ length: 7 }, (_, i) => `club/p-${i}`)), "club").ok, "at most six");
  assert.ok(!validateSectionsConfig(cfg(["full-stack/oldest"]), "full-stack").ok, "a vertical's config has no pins");
});

test("the_main_page_and_the_cms_use_the_pins", () => {
  const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  assert.match(read("apps/main-portal/src/app/page.tsx"), /orderPinned\(/, "the main page orders its blogs by the pins");
  assert.match(read("apps/cms-studio/src/components/sections/ManagePanels.tsx"), /pinnedPosts/, "the CMS edits the pins");
});
