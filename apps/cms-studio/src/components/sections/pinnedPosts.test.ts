import { describe, expect, it } from "vitest";
import { addPin, movePin, removePin } from "./pinnedPosts";
import { configChanged } from "./ManagePanels";

// Owner decision 2026-12-03: the main page's blog order is set in the CMS (Sections, Coding Club).
describe("pinned blogs on the main page", () => {
  it("the_club_can_pin_reorder_and_unpin_blogs", () => {
    let pins = addPin([], "full-stack/a");
    pins = addPin(pins, "club/b");
    expect(addPin(pins, "club/b")).toBe(pins);
    expect(movePin(pins, 1, -1)).toEqual(["club/b", "full-stack/a"]);
    expect(removePin(pins, "full-stack/a")).toEqual(["club/b"]);
    expect(addPin(["a/1", "a/2", "a/3", "a/4", "a/5", "a/6"], "a/7")).toHaveLength(6);
  });
  it("changing_only_the_pins_offers_a_save_and_keeps_the_sections", () => {
    const saved = { sections: [{ type: "events" as const }], pinnedPosts: ["full-stack/a"] };
    expect(configChanged(saved, { sections: [{ type: "events" }], pinnedPosts: ["full-stack/a"] }, "club")).toBe(false);
    expect(configChanged(saved, { sections: [{ type: "events" }], pinnedPosts: ["club/b", "full-stack/a"] }, "club")).toBe(true);
    expect(configChanged(saved, { sections: [{ type: "events" }] }, "club")).toBe(true);
  });
});
