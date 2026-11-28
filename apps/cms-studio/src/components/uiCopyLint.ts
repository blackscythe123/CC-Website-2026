/**
 * Plain words for students (owner rule): the Studio says "request", never "pull request", "PR #12", "branch",
 * "CODEOWNERS" or "roles.json". This finds those in UI text (JSX text and human-readable string literals),
 * ignoring code identifiers and comments.
 */
export const FORBIDDEN_COPY: { re: RegExp; why: string }[] = [
  { re: /pull[ -]?request/i, why: 'say "request", not "pull request"' },
  { re: /\bPR\s?#/, why: 'say "request #12", not "PR #12"' },
  { re: /\bbranch(es)?\b/i, why: 'say "draft" or "copy", not "branch"' },
  { re: /CODEOWNERS/, why: "internal file name" },
  { re: /roles\.json/, why: "internal file name" },
];

/** UI text of a source file. Strings need a space to count as human text (so "?branch=" in a URL is fine). */
export function uiTexts(source: string): string[] {
  const noBlock = source.replace(/\/\*[\s\S]*?\*\//g, " ");
  const noLine = noBlock.replace(/(^|[\s;,(){}])\/\/.*$/gm, "$1");
  const out: string[] = [];
  for (const m of noLine.matchAll(/"([^"\n]*)"/g)) out.push(m[1]);
  for (const m of noLine.matchAll(/`([^`]*)`/g)) out.push(m[1].replace(/\$\{[^}]*\}/g, " "));
  for (const m of noLine.matchAll(/>([^<>{}=;]*[A-Za-z][^<>{}]*)</g)) out.push(m[1]);
  return out.filter((t) => /\s/.test(t.trim()));
}

export function forbiddenCopyIn(source: string): { text: string; why: string }[] {
  const hits: { text: string; why: string }[] = [];
  for (const text of uiTexts(source)) {
    for (const { re, why } of FORBIDDEN_COPY) if (re.test(text)) hits.push({ text: text.trim().slice(0, 80), why });
  }
  return hits;
}

/** Folders / files whose UI text is checked. Add the Sections and Tracks files here once they are cleaned up. */
export const COPY_SCOPES = [
  "src/app/admin/page.tsx",
  "src/app/admin/reviews",
  "src/app/admin/posts",
  "src/app/admin/roles",
  "src/components/editor",
  "src/components/reviews",
  "src/components/articles",
  "src/components/people",
  "src/components/shell",
  "src/components/ui",
  "src/app/admin/sections",
  "src/app/admin/tracks",
  "src/components/sections",
  "src/components/tracks",
];
/** Every Studio screen is covered now (Sections and Tracks were added on 2026-11-29). */
export const COPY_SCOPES_PENDING: string[] = [];
