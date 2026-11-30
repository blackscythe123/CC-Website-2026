import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");

// Reviews shows every open change, each in the list that can actually act on it.
describe("Reviews page lists", () => {
  it("reviews_shows_sections_changes_and_code_changes_as_their_own_lists", () => {
    const page = read("app/admin/reviews/page.tsx");
    expect(page).toContain("<SectionsChanges />");
    expect(page).toContain("<CodeChanges items={queue.codeChanges} />");
  });

  it("sections_changes_reuse_the_sections_request_list_so_publish_runs_the_sections_checks", () => {
    const src = read("components/reviews/OtherChanges.tsx");
    expect(src).toContain('from "@/components/sections/RequestsList"');
    expect(src).toContain('fetch("/api/sections")');
    expect(src).not.toMatch(/api\/posts\/reviews/);
  });

  it("code_changes_are_read_only_with_only_a_github_link", () => {
    const src = read("components/reviews/OtherChanges.tsx");
    const code = src.slice(src.indexOf("export function CodeChanges"));
    expect(code).toContain("Review on GitHub");
    expect(code).not.toMatch(/Approve|Request changes|Publish|onClick/);
  });
});
