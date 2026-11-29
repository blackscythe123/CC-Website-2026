import { describe, expect, it } from "vitest";
import { canPublishRequest, publishSelected, pruneSelection, summarizeBatch, toggleAll, toggleSelected, type BatchCandidate, type PublishReply } from "./publishBatch";

const req = (n: number, over: Partial<BatchCandidate> = {}): BatchCandidate => ({
  pullNumber: n,
  headSha: `sha${n}`,
  ci: "ready",
  check: { ok: true },
  createdAt: `2026-11-0${n}T00:00:00Z`,
  label: `Request ${n}`,
  ...over,
});
const ok: PublishReply = { ok: true, status: 200, data: { message: "Published." } };

describe("publish selected: who can join", () => {
  it("only_requests_whose_site_checks_passed_and_that_are_valid_can_be_selected", () => {
    expect(canPublishRequest(req(1))).toBe(true);
    expect(canPublishRequest(req(1, { ci: "waiting" }))).toBe(false);
    expect(canPublishRequest(req(1, { ci: "failed" }))).toBe(false);
    expect(canPublishRequest(req(1, { check: { ok: false } }))).toBe(false);
    expect(toggleSelected([], req(1, { ci: "waiting" }), true)).toEqual([]);
    expect(toggleSelected([], req(1), true)).toEqual([1]);
    expect(toggleSelected([1, 2], req(1), false)).toEqual([2]);
  });
  it("select_all_picks_only_the_ready_ones_and_a_second_press_clears_them", () => {
    const list = [req(1), req(2, { ci: "waiting" }), req(3)];
    expect(toggleAll([], list)).toEqual([1, 3]);
    expect(toggleAll([1, 3], list)).toEqual([]);
    expect(toggleAll([], [req(2, { ci: "waiting" })])).toEqual([]);
  });
  it("a_request_that_stops_being_ready_or_disappears_leaves_the_selection", () => {
    expect(pruneSelection([1, 2, 3], [req(1), req(2, { ci: "waiting" })])).toEqual([1]);
  });
});

describe("publish selected: running the batch", () => {
  it("publishes_one_after_another_oldest_first_never_two_at_once", async () => {
    let running = 0;
    let maxRunning = 0;
    const order: number[] = [];
    const results = await publishSelected([req(3), req(1), req(2)], [3, 1, 2], async (r) => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((res) => setTimeout(res, 2));
      order.push(r.pullNumber);
      running--;
      return ok;
    });
    expect(order).toEqual([1, 2, 3]);
    expect(maxRunning).toBe(1);
    expect(results.map((r) => r.outcome)).toEqual(["published", "published", "published"]);
  });
  it("sends_each_request_with_its_own_head_version_so_the_server_checks_apply_per_request", async () => {
    const sent: string[] = [];
    await publishSelected([req(1), req(2)], [1, 2], async (r) => {
      sent.push(`${r.pullNumber}:${r.headSha}`);
      return ok;
    });
    expect(sent).toEqual(["1:sha1", "2:sha2"]);
  });
  it("one_failure_does_not_stop_the_others_and_each_result_has_its_own_message", async () => {
    const replies: Record<number, PublishReply> = {
      1: ok,
      2: { ok: false, status: 409, data: { error: "Waiting for the site checks.", code: "ci-waiting" } },
      3: { ok: false, status: 403, data: { error: "You don't have access." } },
      4: ok,
    };
    const results = await publishSelected([req(1), req(2), req(3), req(4)], [1, 2, 3, 4], async (r) => replies[r.pullNumber]);
    expect(results.map((r) => [r.pullNumber, r.outcome])).toEqual([
      [1, "published"],
      [2, "waiting"],
      [3, "failed"],
      [4, "published"],
    ]);
    expect(results[2].message).toBe("You don't have access.");
    expect(summarizeBatch(results)).toBe("2 published, 1 waiting for site checks, 1 failed");
  });
  it("a_thrown_network_error_becomes_a_failed_result_and_the_batch_goes_on", async () => {
    const results = await publishSelected([req(1), req(2)], [1, 2], async (r) => {
      if (r.pullNumber === 1) throw new Error("Network down");
      return ok;
    });
    expect(results).toMatchObject([{ outcome: "failed", message: "Network down" }, { outcome: "published" }]);
  });
  it("a_signed_out_session_stops_the_batch_instead_of_failing_every_request", async () => {
    let calls = 0;
    const results = await publishSelected([req(1), req(2), req(3)], [1, 2, 3], async () => {
      calls++;
      return { ok: false, status: 401, data: { error: "Unauthorized." } };
    });
    expect(calls).toBe(1);
    expect(results.map((r) => r.outcome)).toEqual(["failed", "skipped", "skipped"]);
  });
  it("a_request_that_is_not_ready_is_never_sent_even_if_it_was_selected", async () => {
    let calls = 0;
    const results = await publishSelected([req(1, { ci: "waiting" })], [1], async () => {
      calls++;
      return ok;
    });
    expect(calls).toBe(0);
    expect(results[0]).toMatchObject({ outcome: "skipped" });
  });
  it("only_selected_requests_are_published_and_each_result_is_reported_as_it_happens", async () => {
    const seen: number[] = [];
    const reported: number[] = [];
    await publishSelected([req(1), req(2), req(3)], [2], async (r) => {
      seen.push(r.pullNumber);
      return ok;
    }, (res) => reported.push(res.pullNumber));
    expect(seen).toEqual([2]);
    expect(reported).toEqual([2]);
    expect(summarizeBatch([])).toBe("Nothing was published");
  });
});
