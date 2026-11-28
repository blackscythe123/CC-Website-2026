import type { InboxItem } from "@/lib/hooks/useReviewQueue";

/** Where an inbox entry goes: the exact request, on the tab it lives in (changes requested opens the editor). */
export function inboxHref(item: Pick<InboxItem, "type" | "number">): string {
  switch (item.type) {
    case "changes_requested":
      return `/admin?revise=${item.number}`;
    case "needs_approval":
      return `/admin/reviews?tab=needs&pr=${item.number}`;
    default:
      return `/admin/reviews?tab=mine&pr=${item.number}`;
  }
}

/** Navigating to the page you are already on does not remount it, so it must reload to read the new ?pr=. */
export function needsFullLoad(currentPath: string, href: string): boolean {
  return new URL(href, "http://x").pathname === currentPath;
}
