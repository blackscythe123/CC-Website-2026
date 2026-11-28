import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, type World } from "./harness";

// Regression (EGM scan 2026-11-28): the track editor counted at most 300 placed blogs per vertical and
// silently ignored the rest, so a Head could delete a topic that still had blogs in it.
let w: World;
const TRACK = "content/verticals/ai-ml/tracks/ml-basics.json";
const trackJson = JSON.stringify({ title: "ML Basics", summary: "s", vertical: "ai-ml", topics: [{ id: "basics", title: "Basics" }] });
const post = (i: number) =>
  `---\ntitle: "Post ${i}"\ndate: "2026-10-01"\nauthor: "h1"\nvertical: ai-ml\nplacement:\n  track: ml-basics\n  topic: basics\n---\nBody.\n`;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  w = makeWorld();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("placed blog counts", () => {
  it("counts every placed blog, even beyond 300", async () => {
    const files: Record<string, string> = { [TRACK]: trackJson };
    for (let i = 0; i < 320; i++) files[`content/verticals/ai-ml/posts/zz-post-${i}.md`] = post(i);
    w.fake.push("main", files, { message: "feat(ai-ml): many posts", author: "h1" });
    const r = await w.call("h1", "GET", "/api/tracks?vertical=ai-ml&slug=ml-basics");
    expect(r.status).toBe(200);
    expect(r.json.placedCounts.basics).toBe(320);
  });
});
