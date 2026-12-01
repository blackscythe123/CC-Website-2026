// Bug (2026-12-01, from 012a137 "margin notes"): the giscus box stayed hidden until giscus reported a height.
// On a page nobody has commented on yet giscus only says "Discussion not found" (and shows the sign-in and
// comment box), so every new post showed "The discussion couldn't load here" and no one could start one.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GISCUS_OPEN_HEIGHT, giscusFrameUpdate } from "../../packages/content-render/src/giscus-messages.ts";

test("a_page_with_no_discussion_yet_still_shows_the_sign_in_and_comment_box", () => {
  // opened tall enough for the whole sign-in and comment form, not cut at the old 180 px
  assert.deepEqual(giscusFrameUpdate({ error: "Discussion not found" }), { ready: true, height: GISCUS_OPEN_HEIGHT });
  assert.ok(GISCUS_OPEN_HEIGHT >= 480);
});

test("a_height_report_shows_the_box_at_that_height", () => {
  assert.deepEqual(giscusFrameUpdate({ resizeHeight: 412.2 }), { ready: true, height: 413 });
  assert.deepEqual(giscusFrameUpdate({ resizeHeight: 99999 }), { ready: true, height: 20000 });
});

test("only_a_real_answer_from_giscus_counts_as_loaded", () => {
  for (const nothing of [{}, { resizeHeight: 0 }, { resizeHeight: "12" }, null, undefined, "x"]) {
    assert.deepEqual(giscusFrameUpdate(nothing), { ready: false });
  }
  // any other giscus error (e.g. bad credentials) still means the widget is there and can show its sign-in
  assert.deepEqual(giscusFrameUpdate({ error: "Bad credentials" }), { ready: true, height: GISCUS_OPEN_HEIGHT });
});

test("the_comments_component_uses_the_shared_message_rule", () => {
  const src = fs.readFileSync(path.resolve(import.meta.dirname, "../../packages/content-render/src/react/Comments.tsx"), "utf8");
  assert.match(src, /giscusFrameUpdate\(/);
});
