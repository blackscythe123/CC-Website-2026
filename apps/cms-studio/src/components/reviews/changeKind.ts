import { publicPostUrl } from "@/lib/verticals";

export interface ChangeKind {
  label: string;
  tone: "info" | "warning" | "danger";
  /** Public page of the live article (edits and removals of articles). */
  liveUrl: string | null;
}

export interface ChangeKindInput {
  /** From the preview response. */
  kind?: "publish" | "unpublish" | "track";
  isEdit?: boolean;
  deleting?: boolean;
  slug?: string;
  vertical: string;
  /** Draft copy name, used as a hint before the preview has loaded. */
  branch?: string;
}

/** What a request does to the website. Null when it cannot be told yet (open the preview). */
export function changeKind(i: ChangeKindInput): ChangeKind | null {
  let kind = i.kind;
  if (!kind && i.branch) {
    if (/\/unpublish-/.test(i.branch)) kind = "unpublish";
    else if (/^track\//.test(i.branch)) {
      return { label: "Learning track", tone: "info", liveUrl: null };
    }
  }
  const live = i.slug ? publicPostUrl(i.vertical, i.slug) : null;
  if (kind === "unpublish") return { label: "Removes this article from the website", tone: "danger", liveUrl: live };
  if (kind === "track") {
    if (i.deleting) return { label: "Deletes this learning track", tone: "danger", liveUrl: null };
    return { label: i.isEdit ? "Edit of a learning track" : "New learning track", tone: "info", liveUrl: null };
  }
  if (kind === "publish") {
    return i.isEdit ? { label: "Edit of a live article", tone: "warning", liveUrl: live } : { label: "New article", tone: "info", liveUrl: null };
  }
  return null;
}
