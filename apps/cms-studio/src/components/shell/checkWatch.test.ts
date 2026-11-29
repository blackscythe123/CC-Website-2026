import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MIN_REFETCH_MS, POLL_MS, chipHref, chipText, itemHref, newlyReady, readyMessage, shouldPoll, shouldRefetchOnFocus, snapshot, waitingItems, type WatchItem } from "./checkWatch";

const item = (n: number, o: Partial<WatchItem> = {}): WatchItem => ({ key: `article:${n}`, pullNumber: n, kind: "article", vertical: "ai-ml", title: `Post ${n}`, mine: false, ci: "waiting", ...o });

describe("site checks watcher decisions", () => {
  it("polls_about_every_minute_and_only_while_the_tab_is_visible", () => {
    expect(POLL_MS).toBe(60_000);
    expect(shouldPoll("visible")).toBe(true);
    expect(shouldPoll("hidden")).toBe(false);
  });

  it("coming_back_to_the_tab_reads_at_once_unless_it_was_just_read", () => {
    expect(shouldRefetchOnFocus(null, 1000)).toBe(true);
    expect(shouldRefetchOnFocus(1000, 1000 + MIN_REFETCH_MS - 1)).toBe(false);
    expect(shouldRefetchOnFocus(1000, 1000 + MIN_REFETCH_MS)).toBe(true);
  });

  it("the_chip_counts_only_waiting_requests_with_plain_words", () => {
    const items = [item(1), item(2, { ci: "ready" }), item(3, { ci: "failed" }), item(4)];
    expect(waitingItems(items).map((i) => i.pullNumber)).toEqual([1, 4]);
    expect(chipText(1)).toBe("1 request waiting for site checks");
    expect(chipText(3)).toBe("3 requests waiting for site checks");
  });

  it("the_chip_links_to_the_screen_where_the_waiting_requests_are", () => {
    expect(chipHref([item(1, { mine: true })])).toBe("/admin/reviews?tab=mine");
    expect(chipHref([item(1)])).toBe("/admin/reviews?tab=needs");
    expect(chipHref([item(1, { kind: "track", key: "track:1" })])).toBe("/admin/tracks");
    expect(chipHref([item(1, { kind: "section", key: "section:1" })])).toBe("/admin/sections");
    expect(chipHref([item(1, { kind: "section", key: "section:1" }), item(2)])).toBe("/admin/reviews?tab=needs");
    expect(itemHref(item(5, { mine: true }))).toBe("/admin/reviews?tab=mine&pr=5");
  });

  it("a_toast_is_for_requests_that_were_waiting_and_are_now_ready_never_on_the_first_read", () => {
    expect(newlyReady(null, [item(1, { ci: "ready" })])).toEqual([]);
    const before = snapshot([item(1), item(2), item(3, { ci: "ready" })]);
    const after = [item(1, { ci: "ready" }), item(2, { ci: "failed" }), item(3, { ci: "ready" }), item(4, { ci: "ready" })];
    expect(newlyReady(before, after).map((i) => i.pullNumber)).toEqual([1]);
    expect(readyMessage([item(1, { ci: "ready" })])).toContain("Post 1");
    expect(readyMessage([item(1), item(2)])).toBe("2 requests passed the site checks and are ready to publish.");
  });

  it("the_shell_shows_the_chip_and_the_chip_reads_the_light_checks_endpoint", () => {
    expect(readFileSync("src/components/shell/StudioShell.tsx", "utf8")).toContain("<ChecksChip />");
    const chip = readFileSync("src/components/shell/ChecksChip.tsx", "utf8");
    expect(chip).toContain("/api/posts/checks");
    expect(chip).toContain("visibilitychange");
  });
});

describe("a 401 stops the polling", () => {
  it("a_signed_out_answer_stops_timer_reads_until_the_tab_is_focused_again", async () => {
    const { isSignedOutStatus, shouldTick } = await import("./checkWatch");
    expect(isSignedOutStatus(401)).toBe(true);
    expect(isSignedOutStatus(502)).toBe(false);
    expect(shouldTick("visible", false)).toBe(true);
    expect(shouldTick("visible", true)).toBe(false);
    expect(shouldTick("hidden", false)).toBe(false);
  });
  it("the_chip_marks_itself_signed_out_on_a_401_and_only_the_timer_honours_it", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/components/shell/ChecksChip.tsx", "utf8");
    expect(src).toContain("isSignedOutStatus(res.status)");
    expect(src).toContain("shouldTick(document.visibilityState, signedOut.current)");
  });
});
