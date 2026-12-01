import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWorld, type World } from "./harness";
import { OWNER } from "../lib/repo";

// Bug (EGM review, 2026-12-01): since all code paths (including apps/main-portal/public/uploads/) are owned
// by the repository owner alone, a merge made with a Head's or Deputy's own GitHub account is refused by
// GitHub's code-owner rule whenever the article carries an image. After every Studio check has passed,
// the Studio must merge with the publish token, while the approval itself is still recorded by the reviewer.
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

const merges = () => w.fake.requests((r) => r.method === "PUT" && /\/pulls\/\d+\/merge$/.test(r.path));
const approve = async (login: string, pull: number) => {
  const list = (await w.call(login, "GET", "/api/posts/reviews")).json.prs as { number: number; headSha: string }[];
  const pr = list.find((p) => p.number === pull)!;
  return w.call(login, "POST", "/api/posts/reviews", { pullNumber: pull, action: "approve", expectedHeadSha: pr.headSha });
};

describe("approved articles are merged with the publish token", () => {
  it("a_head_approving_a_members_article_with_an_image_merges_it_with_the_publish_token", async () => {
    const post = await w.submit("m1", { title: "Post With Image", cover: true });
    expect(post.status).toBe(200);
    const r = await approve("h1", post.pull);
    expect(r.status).toBe(200);
    expect(w.fake.pull(post.pull).merged).toBe(true);
    expect(merges().map((m) => m.user)).toEqual([OWNER]);
    expect(w.fake.reviewsOf(post.pull).some((rv) => rv.user.login === "h1" && rv.state === "APPROVED")).toBe(true);
  });

  it("the_second_deputy_approval_merges_with_the_publish_token_too", async () => {
    const post = await w.submit("m1", { title: "Deputies Post", cover: true });
    expect((await approve("d1", post.pull)).status).toBe(200);
    expect(merges()).toHaveLength(0);
    expect((await approve("d2", post.pull)).status).toBe(200);
    expect(w.fake.pull(post.pull).merged).toBe(true);
    expect(merges().map((m) => m.user)).toEqual([OWNER]);
  });
});
