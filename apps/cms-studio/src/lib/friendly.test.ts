import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { friendlyDate, friendlyDateRange, friendlyRequestTitle, friendlyTime, humanizeSlug, relativeTime, siteName } from "./friendly";
import { itemSubtitle } from "@/components/sections/sectionForms";

const src = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

// Owner decision 2026-12-01: editors never have to decode machine values (ISO dates, slugs, commit-style
// titles, vertical codes) anywhere in the CMS. EGM UX sweep findings, fixed with these guards.
describe("readable values", () => {
  it("dates_and_times_read_like_a_person_wrote_them", () => {
    expect(friendlyDate("2026-03-14")).toBe("Sat, 14 Mar 2026");
    expect(friendlyDate("2026-02-31")).toBe("2026-02-31");
    expect(friendlyDateRange("2026-03-14", "2026-03-16")).toBe("Sat, 14 Mar 2026 to Mon, 16 Mar 2026");
    expect(friendlyDateRange("2026-03-14", "2026-03-14")).toBe("Sat, 14 Mar 2026");
    expect(friendlyTime("17:30")).toBe("5:30 PM");
    expect(friendlyTime("09:05")).toBe("9:05 AM");
    expect(relativeTime("2026-12-01T10:00:00Z", Date.parse("2026-12-01T13:00:00Z"))).toBe("3 hours ago");
  });

  it("slugs_and_commit_titles_become_plain_text", () => {
    expect(humanizeSlug("hack-night-2026")).toBe("Hack night 2026");
    expect(humanizeSlug("asha.md")).toBe("Asha");
    expect(friendlyRequestTitle("feat(ar-vr-game-dev): track Unity basics (#12)")).toBe("Track Unity basics");
    expect(friendlyRequestTitle("chore(open-source): unpublish x")).toBe("Unpublish x");
    expect(friendlyRequestTitle("Plain title")).toBe("Plain title");
    expect(siteName("https://www.collabicx.app/join?x=1")).toBe("collabicx.app");
  });

  it("every_sections_list_row_has_a_readable_second_line_never_a_slug_or_iso_date", () => {
    expect(itemSubtitle("events", { date: "2026-03-14", time: "17:30", venue: "Main hall" })).toBe("Sat, 14 Mar 2026 · 5:30 PM · Main hall");
    expect(itemSubtitle("hackathon-calendar", { date: "2026-03-14", endDate: "2026-03-15", organiser: "MLH" })).toBe("Sat, 14 Mar 2026 to Sun, 15 Mar 2026 · MLH");
    expect(itemSubtitle("senior-tapes", { source: "YouTube", type: "video" })).toBe("YouTube · Video");
    expect(itemSubtitle("find-people", { buttonLabel: "Find teammates", url: "https://collabicx.vercel.app/" })).toBe("Find teammates · collabicx.vercel.app");
    expect(itemSubtitle("people", { github: "asha-k" })).toBe("GitHub: @asha-k");
    const page = src("app/admin/sections/page.tsx");
    expect(page).not.toContain("row.subtitle || row.slug");
  });

  it("article_and_review_lists_show_names_not_codes", () => {
    expect(src("components/articles/ArticleRow.tsx")).not.toMatch(/>\/\{post\.slug\}</);
    expect(src("app/admin/posts/page.tsx")).not.toMatch(/\{p\.vertical\} · \/\{p\.slug\}/);
    expect(src("components/reviews/ReviewCard.tsx")).toContain("friendlyRequestTitle(pr.title)");
    // People on review cards and code changes show their real name through the shared PersonName.
    expect(src("components/reviews/ReviewCard.tsx")).toContain("<PersonName login={pr.author}");
    expect(src("components/reviews/ReviewCard.tsx")).toContain("<PersonName login={a}");
    expect(src("components/reviews/ReviewCard.tsx")).not.toMatch(/@\{pr\.author\}|@\{a\}/);
    expect(src("components/reviews/OtherChanges.tsx")).toContain("<PersonName login={c.author}");
    expect(src("app/admin/tracks/page.tsx")).not.toContain("/tracks/{t.slug} ·");
    expect(src("components/editor/EditorDialogs.tsx")).not.toContain("font-semibold capitalize");
  });
});
