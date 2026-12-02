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

// Bug (2026-12-03): giscus finds a page's discussion through GitHub search. Search lagged, so a discussion
// created by a reader's first reaction (#90) kept showing "0 reactions" and the next click created a
// duplicate (#91). The box now finds it in the repository's discussion list, which is not search-backed.
import { MAX_DISCUSSION_PAGES, discussionListUrl, findDiscussionNumber, pickDiscussionNumber } from "../../packages/content-render/src/discussion-lookup.ts";

const CAT = "DIC_kwDOVDzCD84DLRpk";
const cfg = { enabled: true, repo: "owner/repo", repoId: "R_x", category: "Announcements", categoryId: CAT, disabledVerticals: [] };
const d = (number, title, cat = CAT) => ({ number, title, category: { node_id: cat } });
const page = (items, status = 200) => ({ ok: status === 200, status, json: async () => items });

test("a_new_discussion_is_found_by_exact_title_without_github_search", () => {
  const list = [d(40, "post:ai-ml/x"), d(92, "post:cybersecurity/ctf"), d(90, "post:cybersecurity/ctf"), d(7, "post:cybersecurity/ctf", "OTHER"), d(5, "post:cybersecurity/ctf-2")];
  // the oldest match in our category wins, so duplicates always resolve to the same thread
  assert.equal(pickDiscussionNumber(list, cfg, "post:cybersecurity/ctf"), 90);
  assert.equal(pickDiscussionNumber(list, cfg, "post:cybersecurity/none"), null);
  assert.equal(pickDiscussionNumber([{ title: "post:a/b", category: { node_id: CAT }, number: "9" }, null], cfg, "post:a/b"), null);
});

test("the_discussion_list_is_read_page_by_page_and_any_failure_falls_back_to_search", async () => {
  const urls = [];
  const full = Array.from({ length: 100 }, (_, i) => d(i + 100, `post:a/${i}`));
  const two = async (url) => { urls.push(url); return url.endsWith("page=1") ? page(full) : page([d(300, "post:a/late")]); };
  assert.equal(await findDiscussionNumber(cfg, "post:a/late", two), 300);
  assert.deepEqual(urls, [discussionListUrl("owner/repo", 1), discussionListUrl("owner/repo", 2)]);

  let calls = 0;
  const endless = async () => { calls++; return page(full); };
  assert.equal(await findDiscussionNumber(cfg, "post:a/missing", endless), null);
  assert.equal(calls, MAX_DISCUSSION_PAGES);

  assert.equal(await findDiscussionNumber(cfg, "post:a/1", async () => page([], 403)), null);
  assert.equal(await findDiscussionNumber(cfg, "post:a/1", async () => { throw new Error("offline"); }), null);
  assert.equal(await findDiscussionNumber({ ...cfg, repo: "not a repo" }, "post:a/1", async () => page(full)), null);
});

test("the_comments_box_opens_a_found_discussion_by_number_and_rechecks_after_a_reaction", () => {
  const src = fs.readFileSync(path.resolve(import.meta.dirname, "../../packages/content-render/src/react/Comments.tsx"), "utf8");
  assert.match(src, /findDiscussionNumber\(/);
  assert.match(src, /setConfig: \{ number: found \}/);
});

// Bug (2026-12-03): giscus only reports to the page once its frame is visible on screen, and the box kept the frame
// hidden until giscus reported, so readers were left with "The discussion couldn't load here" over a working widget.
test("the_comments_frame_is_never_hidden_while_it_loads", () => {
  const src = fs.readFileSync(path.resolve(import.meta.dirname, "../../packages/content-render/src/react/Comments.tsx"), "utf8");
  const css = fs.readFileSync(path.resolve(import.meta.dirname, "../../packages/content-render/styles/comments.css"), "utf8");
  assert.doesNotMatch(src, /visibility\s*:/, "the giscus frame must stay visible so giscus can report");
  assert.doesNotMatch(src, /opacity\s*:\s*0/);
  assert.match(src, /\{unavailable&&!ready&&<div className="cc-comments__embed-status"/, "the GitHub fallback only shows after giscus stayed silent");
  assert.doesNotMatch(css, /\.cc-comments__embed-status\{[^}]*position:absolute/, "the fallback line must not cover the frame");
});
