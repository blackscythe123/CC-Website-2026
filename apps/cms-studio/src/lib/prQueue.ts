/**
 * Which list an open pull request belongs to, from its branch name.
 * - "review": articles (draft/, cms/) and learning tracks (track/), approved on the Reviews screen.
 * - "section": Sections changes (section/), published with the Sections checks (Publish button).
 * - "code": everything else (app code, docs, workflows). Reviewed and merged on GitHub only.
 */
export type PrQueue = "review" | "section" | "code";

export function prQueue(branch: string | undefined | null): PrQueue {
  const ref = branch || "";
  if (/^(?:draft|cms|track)\/[a-z0-9_-]+\//.test(ref)) return "review";
  if (/^section\/[a-z0-9_-]+\//.test(ref)) return "section";
  return "code";
}

export const NOT_REVIEWABLE_HERE: Record<Exclude<PrQueue, "review">, { code: string; error: string }> = {
  section: {
    code: "section_request",
    error: "This is a Sections change. Publish it from the Sections changes list, where its own checks run.",
  },
  code: {
    code: "code_change",
    error: "This is a code change. It is reviewed and merged on GitHub, not in CMS Studio.",
  },
};
