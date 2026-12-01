// Owner request (2026-12-01): the learning track page is redesigned (overview with progress and a "Continue"
// jump, a syllabus of topics, topic cards, clearer resource rows). These guard the numbers it shows.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { trackStats, nextUndone } from "../../packages/content-render/src/track-stats.ts";

const track = {
  title: "T",
  topics: [
    { id: "a", title: "Foundations", items: [{ id: "a1", type: "link", title: "Read", url: "https://x.example/1", difficulty: "easy" }, { id: "a2", type: "video", title: "Watch", url: "https://youtu.be/x" }] },
    { id: "b", title: "Arrays", subtopics: [{ id: "b1", title: "Hash maps", items: [{ id: "b1x", type: "link", title: "Two Sum", url: "https://x.example/2", difficulty: "medium" }] }] },
    { id: "c", title: "Empty topic" },
  ],
};
const placed = { "b:b1": [{ slug: "my-post", title: "My post", href: "/posts/my-post" }] };

test("the_overview_counts_topics_resources_videos_and_difficulty_from_the_track_itself", () => {
  const s = trackStats(track, placed);
  assert.equal(s.topics, 3);
  assert.equal(s.resources, 4, "3 items + 1 placed article");
  assert.equal(s.videos, 1);
  assert.deepEqual(s.difficulty, { easy: 1, medium: 1, hard: 0 });
});

test("continue_jumps_to_the_first_unticked_item_in_reading_order_and_is_gone_when_all_are_done", () => {
  const order = [
    { id: "a1", title: "Read", anchor: "t-a" },
    { id: "a2", title: "Watch", anchor: "t-a" },
    { id: "b1x", title: "Two Sum", anchor: "t-b1" },
  ];
  assert.deepEqual(nextUndone(order, new Set()), order[0]);
  assert.deepEqual(nextUndone(order, new Set(["a1", "a2"])), order[2]);
  assert.equal(nextUndone(order, new Set(["a1", "a2", "b1x"])), null);
});

test("the_track_page_keeps_ticks_discussions_videos_and_labels_and_shows_no_sample_content", () => {
  const view = fs.readFileSync(path.resolve(import.meta.dirname, "../../packages/content-render/src/react/TrackView.tsx"), "utf8");
  for (const must of ['type="checkbox"', "aria-label={`Done: ${plainTitle}`}", "<Comments", "youTubeEmbedSrc", "nextUndone(", "trackStats(", "aria-current"]) {
    assert.ok(view.includes(must), `TrackView must keep ${must}`);
  }
  assert.doesNotMatch(view, /lorem|sample|placeholder track/i);
});
