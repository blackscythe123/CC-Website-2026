import type { UserRoleType } from "@/lib/roles";

/**
 * What clicking Approve will do, from the same rules the server uses (evaluateReviewerAuthority and the
 * deputy count in approveAndMergePR; CLAUDE.md section 2). The server still decides; this only tells the
 * reviewer in advance so a vote is never mistaken for a publish.
 */
export interface ApproveInput {
  viewerRole: UserRoleType | null;
  /** Role of the request's author in its vertical. */
  authorRole: UserRoleType | null;
  /** Role of the live article's author when this is an edit (the higher of the two counts). */
  liveAuthorRole?: UserRoleType | null;
  approvers: string[];
  deputies: string[];
  viewer: string;
  author: string;
  isMine: boolean;
}

export interface ApproveOutcome {
  allowed: boolean;
  publishesNow: boolean;
  label: string;
  /** Short sentence next to the button. */
  detail: string;
  /** Deputy approvals after this click (only when it records a vote). */
  deputyVotes?: number;
}

const RANK: Record<UserRoleType, number> = { member: 0, deputy: 1, vertical_head: 2, superadmin: 3 };

export function approveOutcome(i: ApproveInput): ApproveOutcome {
  const none = (detail: string): ApproveOutcome => ({ allowed: false, publishesNow: false, label: "Approve", detail });
  if (!i.viewerRole) return none("You can't approve here.");
  if (i.viewerRole === "superadmin" || i.viewerRole === "vertical_head") {
    return {
      allowed: true,
      publishesNow: true,
      label: i.isMine ? "Publish" : "Approve and publish",
      detail: "This puts it on the website once the site checks pass.",
    };
  }
  if (i.viewerRole !== "deputy") return none("You can't approve here.");
  let author: UserRoleType = i.authorRole ?? "member";
  if (i.liveAuthorRole && RANK[i.liveAuthorRole] > RANK[author]) author = i.liveAuthorRole;
  if (author !== "member") return none("Only a head or a superadmin can approve this one.");
  const me = i.viewer.toLowerCase();
  const skip = new Set([me, i.author.toLowerCase()]);
  const deputies = new Set(i.deputies.map((d) => d.toLowerCase()));
  const others = new Set(i.approvers.map((a) => a.toLowerCase()).filter((a) => deputies.has(a) && !skip.has(a)));
  const after = others.size + 1;
  if (after >= 2) {
    return { allowed: true, publishesNow: true, label: "Approve and publish", detail: "Your approval is the second one, so this publishes now." };
  }
  return {
    allowed: true,
    publishesNow: false,
    label: `Approve (${after} of 2 deputy approvals)`,
    detail: "This only records your approval. It needs one more deputy, a head or a superadmin to publish.",
    deputyVotes: after,
  };
}

/** The toast after Approve, from what the server really did. */
export function approvedToast(o: { merged: boolean; title: string; outcome?: ApproveOutcome }): string {
  if (o.merged) return `Published. "${o.title}" is now on the website.`;
  const n = o.outcome?.deputyVotes ?? 1;
  return `Approval recorded. ${n} of 2 deputy approvals so far. One more deputy, a head or a superadmin publishes it.`;
}

/** The line above the bulk Approve confirm button. */
export function bulkApproveConfirm(outcomes: ApproveOutcome[]): string {
  const total = outcomes.length;
  const now = outcomes.filter((o) => o.publishesNow).length;
  const head = `${total} ${total === 1 ? "request" : "requests"} selected.`;
  if (now === total) return total === 1 ? `${head} It will publish now.` : `${head} All will publish now.`;
  if (now === 0) return total === 1 ? `${head} It will only record your approval.` : `${head} None will publish now. Each only records your approval.`;
  return `${head} ${now} will publish now. ${total - now} will only record your approval.`;
}
