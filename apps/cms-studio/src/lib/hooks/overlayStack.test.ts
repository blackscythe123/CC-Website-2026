import { describe, expect, it } from "vitest";
import { createOverlayStack } from "./overlayStack";
import { focusIsLost, pickFocusTarget } from "./focusTarget";

function stack() {
  const log: string[] = [];
  return { log, s: createOverlayStack(() => (log.push("lock"), () => log.push("unlock"))) };
}

describe("stacked overlays", () => {
  it("only_the_topmost_overlay_handles_escape", () => {
    const { s } = stack();
    const drawer = s.open();
    const confirm = s.open();
    expect(s.isTop(confirm)).toBe(true);
    expect(s.isTop(drawer)).toBe(false);
    s.close(confirm);
    expect(s.isTop(drawer)).toBe(true);
  });
  it("page_scroll_unlocks_only_when_the_last_overlay_closes_in_any_order", () => {
    const { s, log } = stack();
    const a = s.open();
    const b = s.open();
    s.close(a); // the lower one closes first
    expect(log).toEqual(["lock"]);
    s.close(b);
    expect(log).toEqual(["lock", "unlock"]);
    expect(s.size).toBe(0);
    s.close(b); // closing twice is harmless
    expect(log).toEqual(["lock", "unlock"]);
  });
});

describe("focus inside a dialog", () => {
  type El = { name: string; disabled?: boolean };
  const usable = (el: El) => !el.disabled;
  const panel: El = { name: "panel" };
  it("focus_target_skips_a_disabled_autofocus_and_falls_back_to_the_first_enabled_item_then_the_panel", () => {
    const cancel = { name: "cancel", disabled: true };
    const confirm = { name: "confirm" };
    expect(pickFocusTarget<El>({ autofocus: cancel, focusables: [cancel, confirm], panel, usable })).toBe(confirm);
    expect(pickFocusTarget<El>({ autofocus: { name: "ok" }, focusables: [], panel, usable }).name).toBe("ok");
    expect(pickFocusTarget<El>({ autofocus: cancel, focusables: [cancel], panel, usable })).toBe(panel);
    expect(pickFocusTarget<El>({ autofocus: null, focusables: [], panel, usable })).toBe(panel);
  });
  it("focus_counts_as_lost_on_body_nothing_or_outside_the_panel", () => {
    const body = {};
    expect(focusIsLost(body, body, false)).toBe(true);
    expect(focusIsLost(null, body, false)).toBe(true);
    expect(focusIsLost({}, body, false)).toBe(true);
    expect(focusIsLost({}, body, true)).toBe(false);
  });
});
