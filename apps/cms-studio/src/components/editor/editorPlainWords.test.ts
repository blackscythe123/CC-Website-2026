import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";
import { uiTexts } from "@/components/uiCopyLint";
import { getSubmitChecklist } from "@/lib/submitChecklist";
import { saveStatusText } from "@/lib/saveStatus";
import { ChecklistRow } from "./PublishDrawer";
import { NoTracksNotice } from "./PlacementPicker";
import EditorToolbar, { NOT_SENT_NOTE } from "./EditorToolbar";
import { SubmissionSuccessActions, SubmissionSuccessBody } from "./EditorDialogs";

const root = path.resolve(__dirname, "..", "..");
const files = [
  ...fs.readdirSync(__dirname).filter((f) => /\.tsx$/.test(f)).map((f) => path.join(__dirname, f)),
  path.join(root, "app", "admin", "page.tsx"),
  path.join(root, "lib", "saveStatus.ts"),
];
const FORBIDDEN: [RegExp, string][] = [
  [/Sync to GitHub|Synced|Syncing|syncing|\bsync\b/i, 'say "save online", not "sync"'],
  [/Open from GitHub/, 'say "Saved drafts"'],
  [/\bpush(ed|ing)?\b/i, 'say "send", not "push"'],
  [/request #|\bPR\b/, 'say "your request", not "request #12" or "PR"'],
  [/[–—]/, "no em or en dashes in UI copy"],
];

describe("editor copy uses plain words", () => {
  for (const file of files) {
    it(`no_git_words_or_dashes_in_${path.basename(file).replace(/\W+/g, "_")}`, () => {
      const hits = uiTexts(fs.readFileSync(file, "utf8")).filter((t) => !t.includes(String.fromCharCode(10))).flatMap((t) => FORBIDDEN.filter(([re]) => re.test(t)).map(([, why]) => `"${t.trim().slice(0, 70)}": ${why}`));
      expect(hits).toEqual([]);
    });
  }
  it("the_save_chip_says_saved_online", () => {
    expect(saveStatusText({ kind: "synced", at: new Date() })).toMatch(/^Saved online/);
  });
});

describe("the editor toolbar", () => {
  const toolbar = (extra: object) =>
    renderToStaticMarkup(
      createElement(EditorToolbar, {
        viewMode: "write", onViewModeChange: () => {}, isUnassignedMember: false, availableVerticals: [], selectedVertical: "full-stack", onVerticalChange: () => {},
        saveState: { kind: "idle" }, syncing: false, onSync: () => {}, revisionPrNumber: null, onOpenPublish: () => {}, onNewPost: () => {}, onOpenFromGitHub: () => {}, onStopRevising: () => {},
        ...extra,
      })
    );
  it("says_not_sent_for_review_yet_next_to_the_save_draft_button_while_there_is_a_post", () => {
    expect(NOT_SENT_NOTE).toBe("Not sent for review yet.");
    expect(toolbar({ notSentForReview: true })).toContain("Not sent for review yet.");
    expect(toolbar({ notSentForReview: false })).not.toContain("Not sent for review yet.");
    expect(toolbar({})).toContain("Save draft online");
  });
  it("revising_a_request_offers_send_your_changes_not_a_request_number", () => {
    const html = toolbar({ revisionPrNumber: 12 });
    expect(html).toContain("Send your changes");
    expect(html).not.toContain("#12");
  });
});

describe("the publish panel checklist", () => {
  const cover = (coverImage: string) => getSubmitChecklist({ title: "Title ok", content: "x", summary: "", coverImage, selectedVertical: "ai-ml", allowedVerticals: ["ai-ml"] }).items.find((i) => i.id === "cover")!;
  it("the_cover_row_shows_a_thumbnail_of_the_chosen_image", () => {
    const html = renderToStaticMarkup(createElement(ChecklistRow, { item: cover("/uploads/a.png"), verticalName: "AI / ML", coverImage: "/uploads/a.png" }));
    expect(html).toContain('src="/uploads/a.png"');
  });
  it("the_cover_row_has_no_thumbnail_when_there_is_no_cover", () => {
    expect(renderToStaticMarkup(createElement(ChecklistRow, { item: cover(""), verticalName: "AI / ML", coverImage: "" }))).not.toContain("<img");
  });
});

describe("no learning tracks yet", () => {
  it("offers_a_refresh_button_instead_of_telling_the_author_to_reopen_the_panel", () => {
    const html = renderToStaticMarkup(createElement(NoTracksNotice, { canManageTracks: true, onRefresh: () => {} }));
    expect(html).toContain("Refresh");
    expect(html).toContain("Create a track");
    expect(html).not.toContain("reopen");
  });
  it("a_member_is_told_to_ask_the_head_to_create_a_track", () => {
    const html = renderToStaticMarkup(createElement(NoTracksNotice, { canManageTracks: false, onRefresh: () => {} }));
    expect(html).toContain("Ask your vertical&#x27;s Head to create a track.");
    expect(html).toContain("Refresh");
    expect(html).not.toContain("Create a track");
  });
});

describe("after submitting", () => {
  it("the_success_dialog_says_who_reviews_where_it_will_appear_and_hides_request_numbers", () => {
    const html = renderToStaticMarkup(
      createElement("div", null,
        createElement(SubmissionSuccessBody, { result: { pullNumber: 42, prUrl: "https://github.com/x/y/pull/42", vertical: "full-stack", slug: "my-post", authorRole: "member" } }),
        createElement(SubmissionSuccessActions, { onClose: () => {} })
      )
    );
    expect(html).toContain("waiting for review by the vertical");
    expect(html).toContain("https://cc-full-stack-portal.vercel.app/posts/my-post");
    expect(html).toContain("See it in Reviews");
    expect(html).toContain("/admin/reviews?tab=mine");
    expect(html).toContain("Write another");
    expect(html).toContain("View on GitHub");
    expect(html).not.toContain("#42");
    expect(html).not.toMatch(/request #|pull request/i);
  });
});
