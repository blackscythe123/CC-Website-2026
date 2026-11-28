import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { COPY_SCOPES, forbiddenCopyIn } from "./uiCopyLint";

const ROOT = resolve(__dirname, "../..");

function sourceFiles(rel: string): string[] {
  const abs = join(ROOT, rel);
  if (statSync(abs).isFile()) return [abs];
  return readdirSync(abs, { recursive: true, withFileTypes: false })
    .map((f) => join(abs, String(f)))
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && statSync(f).isFile());
}

describe("forbiddenCopyIn (the lint itself)", () => {
  it("finds_developer_words_in_jsx_text_and_strings_but_not_in_comments_or_identifiers", () => {
    expect(forbiddenCopyIn('<p>Opens a pull request on a draft branch</p>').length).toBeGreaterThan(0);
    expect(forbiddenCopyIn('toast.info("Revising PR #12 now")').length).toBeGreaterThan(0);
    expect(forbiddenCopyIn("const t = `Saved ${data.branch} to roles.json`;").length).toBeGreaterThan(0);
    expect(forbiddenCopyIn("// a pull request here\n/* PR #3 branch */ const existingBranch = revision?.branch;").length).toBe(0);
    expect(forbiddenCopyIn('fetch("/api/posts/drafts/remote?branch=" + b)').length).toBe(0);
    expect(forbiddenCopyIn("<p>Sent request #12 for review</p>").length).toBe(0);
  });
});

describe("UI copy uses plain words", () => {
  for (const scope of COPY_SCOPES) {
    it(`no_pull_request_pr_number_branch_or_internal_file_names_in_${scope.replace(/[^a-z]+/gi, "_")}`, () => {
      const problems: string[] = [];
      for (const file of sourceFiles(scope)) {
        for (const hit of forbiddenCopyIn(readFileSync(file, "utf8"))) problems.push(`${file.replace(ROOT, "")}: "${hit.text}" (${hit.why})`);
      }
      expect(problems).toEqual([]);
    });
  }
});
