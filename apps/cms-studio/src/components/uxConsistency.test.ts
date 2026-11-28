import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Decisions about how screens behave, kept as checks over the source because the unit tests run without a DOM.
const read = (rel: string) => readFileSync(resolve(__dirname, "../..", rel), "utf8");

describe("confirmations can't be missed", () => {
  it("confirm_dialogs_are_alert_dialogs_and_focus_waits_for_the_portal", () => {
    expect(read("src/components/ui/ConfirmDialog.tsx")).toContain('role="alertdialog"');
    const overlay = read("src/components/ui/Overlay.tsx");
    expect(overlay).toContain("role={role}");
    expect(overlay.match(/useFocusTrap\(panelRef, open && ready\)/g)).toHaveLength(2);
  });
  it("confirm_only_forms_show_a_hint_while_the_dialog_is_open", () => {
    expect(read("src/components/people/AssignRoleCard.tsx")).toContain("Confirm in the dialog to save");
    expect(read("src/app/admin/roles/page.tsx")).toContain("Confirm in the dialog to remove");
    expect(read("src/app/admin/posts/page.tsx")).toContain("Confirm in the dialog to send the request");
  });
  it("discarding_a_recovered_draft_asks_first_like_start_new_post", () => {
    const strip = read("src/components/editor/StatusStrip.tsx");
    expect(strip).toContain("ConfirmDialog");
    expect(strip).not.toMatch(/onClick=\{state\.onDiscard\}/);
  });
});

describe("screens keep their place and read errors clearly", () => {
  it("tab_filter_and_view_state_live_in_the_address", () => {
    expect(read("src/app/admin/reviews/page.tsx")).toMatch(/useQueryState\("tab"/);
    expect(read("src/app/admin/reviews/page.tsx")).toMatch(/useQueryState\("pr"/);
    expect(read("src/app/admin/roles/page.tsx")).toMatch(/useQueryState\("tab"/);
    expect(read("src/app/admin/posts/page.tsx")).toMatch(/useQueryState\("q"/);
    expect(read("src/app/admin/posts/page.tsx")).toMatch(/useQueryState\("vertical"/);
    expect(read("src/app/admin/page.tsx")).toMatch(/useQueryState\("view"/);
  });
  it("no_bare_res_json_in_these_screens_so_gateway_errors_read_clearly", () => {
    for (const f of ["src/app/admin/posts/page.tsx", "src/app/admin/roles/page.tsx", "src/lib/hooks/useReviewQueue.ts"]) {
      expect(read(f), f).not.toMatch(/\bres\.json\(\)|\br\.json\(\)/);
    }
  });
  it("a_read_error_in_reviews_shows_retry_not_all_caught_up", () => {
    const page = read("src/app/admin/reviews/page.tsx");
    expect(page.indexOf("queue.error")).toBeGreaterThan(-1);
    expect(page.indexOf("queue.error && queue.prs.length === 0")).toBeLessThan(page.indexOf(") : current.length === 0 ? ("));
  });
});

describe("mobile has the same actions as desktop", () => {
  it("withdraw_and_load_and_revise_exist_in_the_mobile_card_and_the_preview", () => {
    const card = read("src/components/reviews/ReviewCard.tsx");
    const mobile = card.slice(card.indexOf("sm:hidden"), card.indexOf("hidden flex-wrap items-center justify-between"));
    expect(mobile).toContain("Withdraw");
    expect(mobile).toContain("Load &amp; revise");
    expect(read("src/components/reviews/ReviewPreviewDrawer.tsx")).toContain("Withdraw");
  });
});
