import { publicPostUrl } from "@/lib/verticals";

export type AuthorRole = "superadmin" | "vertical_head" | "deputy" | "member" | undefined;

export interface SubmissionResult {
  pullNumber: number;
  prUrl: string;
  vertical: string;
  slug: string;
  authorRole: AuthorRole;
}

/** Who must approve this author's post (the governance table in CLAUDE.md section 2), in plain words. */
export function whoReviews(role: AuthorRole, vertical: string): string | null {
  if (role === "superadmin" || role === "vertical_head") return null;
  if (vertical === "club") return "a Superadmin";
  if (role === "deputy") return "the vertical's Head or a Superadmin";
  return "the vertical's Head or 2 Deputies";
}

/** What happens after Submit, in plain words: who reviews it and where it will appear. */
export function nextStepsText(result: Pick<SubmissionResult, "vertical" | "slug" | "authorRole">): { waiting: string; url: string } {
  const who = whoReviews(result.authorRole, result.vertical);
  return {
    waiting: who
      ? `Your post is waiting for review by ${who}.`
      : "Your post is waiting for review. You can approve and publish it yourself from Reviews.",
    url: publicPostUrl(result.vertical, result.slug),
  };
}
