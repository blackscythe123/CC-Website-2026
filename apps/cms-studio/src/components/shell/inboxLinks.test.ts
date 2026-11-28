import { describe, expect, it } from "vitest";
import { inboxHref, needsFullLoad } from "./inboxLinks";

describe("inbox links go to the exact request", () => {
  it("each_inbox_entry_links_to_its_own_request_on_the_right_tab", () => {
    expect(inboxHref({ type: "needs_approval", number: 7 })).toBe("/admin/reviews?tab=needs&pr=7");
    expect(inboxHref({ type: "submitted", number: 8 })).toBe("/admin/reviews?tab=mine&pr=8");
    expect(inboxHref({ type: "changes_requested", number: 9 })).toBe("/admin?revise=9");
  });
  it("a_link_to_the_page_you_are_on_reloads_so_the_request_opens", () => {
    expect(needsFullLoad("/admin/reviews", "/admin/reviews?tab=mine&pr=8")).toBe(true);
    expect(needsFullLoad("/admin/posts", "/admin/reviews?tab=mine&pr=8")).toBe(false);
  });
});
