import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, type World } from "./harness";
import { prQueue } from "@/lib/prQueue";

// Reviews lists only what it can approve (articles and tracks). Sections changes keep their own Publish
// checks; code changes are shown read-only and merged on GitHub.
// Bug (PR #57): Reviews listed a Sections request (and the cc-ui code PR as "general") with Approve buttons,
// and Approve failed with "Cannot review this PR: PR modifies files outside article content".
let w: World;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  w = makeWorld();
});
afterEach(() => {
  expect(w.fake.unhandled).toEqual([]);
  vi.restoreAllMocks();
});

async function openSectionRequest() {
  const r = await w.call("h1", "POST", "/api/sections", {
    change: { target: { scope: "ai-ml", type: "sections" }, mode: "config", data: { version: 1, sections: [{ type: "events" }] } },
  });
  expect(r.status).toBe(200);
  return r.json as { pullNumber: number; headSha: string };
}

function openCodePr() {
  w.fake.createBranch("cc-ui");
  w.fake.push("cc-ui", { "packages/scrapbook-ui/src/x.ts": "export const x = 1;\n" }, { author: "d1" });
  return w.fake.openPull({ author: "d1", head: "cc-ui", title: "feat: redesign portal sections" });
}

describe("each kind of pull request goes to its own list", () => {
  it("branch_names_decide_the_list", () => {
    expect(prQueue("draft/ai-ml/post-123")).toBe("review");
    expect(prQueue("cms/full-stack/unpublish-x")).toBe("review");
    expect(prQueue("track/open-source/git-basics-1")).toBe("review");
    expect(prQueue("section/open-source/resources-batch-881043")).toBe("section");
    expect(prQueue("cc-ui")).toBe("code");
    expect(prQueue("fix/reviews-section-requests")).toBe("code");
    expect(prQueue("draft/")).toBe("code");
    expect(prQueue(undefined)).toBe("code");
  });

  it("reviews_lists_only_articles_and_tracks_and_shows_code_changes_read_only_to_everyone", async () => {
    const section = await openSectionRequest();
    const code = openCodePr();
    const post = await w.submit("m1", { title: "Normal Post", cover: false });
    for (const login of ["sa1", "h1", "h2", "m1"]) {
      const list = await w.call(login, "GET", "/api/posts/reviews");
      expect(list.status).toBe(200);
      const numbers = (list.json.prs as { number: number }[]).map((p) => p.number);
      expect(numbers).not.toContain(section.pullNumber);
      expect(numbers).not.toContain(code.number);
      const codeChanges = list.json.codeChanges as { number: number; htmlUrl: string }[];
      expect(codeChanges.map((c) => c.number)).toEqual([code.number]);
      expect(codeChanges[0].htmlUrl).toMatch(/^https:\/\/github\.com\//);
    }
    const sa = await w.call("sa1", "GET", "/api/posts/reviews");
    expect((sa.json.prs as { number: number }[]).map((p) => p.number)).toContain(post.pull);
  });

  it("approving_or_rejecting_a_sections_change_or_a_code_change_from_reviews_is_refused_with_a_clear_message", async () => {
    const section = await openSectionRequest();
    const code = openCodePr();
    for (const action of ["approve", "reject"] as const) {
      const s = await w.call("sa1", "POST", "/api/posts/reviews", { pullNumber: section.pullNumber, action, expectedHeadSha: section.headSha, reason: "x" });
      expect(s.status).toBe(409);
      expect(s.json.code).toBe("section_request");
      expect(s.json.error).toMatch(/Sections changes list/);
      const c = await w.call("sa1", "POST", "/api/posts/reviews", { pullNumber: code.number, action, expectedHeadSha: w.fake.headSha(code.number), reason: "x" });
      expect(c.status).toBe(409);
      expect(c.json.code).toBe("code_change");
      expect(c.json.error).toMatch(/GitHub/);
    }
    expect(w.fake.pull(section.pullNumber).merged).toBe(false);
    expect(w.fake.pull(code.number).merged).toBe(false);
  });

  it("the_sections_change_can_still_be_published_by_its_own_publish_checks", async () => {
    const section = await openSectionRequest();
    w.fake.ciStatus.set(section.headSha, "success");
    const r = await w.call("h1", "POST", "/api/sections/publish", { pullNumber: section.pullNumber, expectedHeadSha: section.headSha });
    expect(r.status).toBe(200);
    expect(w.fake.pull(section.pullNumber).merged).toBe(true);
  });
});
