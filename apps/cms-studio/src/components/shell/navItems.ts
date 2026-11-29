import { FileText, LayoutGrid, ListTree, SquareCheck, SquarePen, UserPlus, Users, type LucideIcon } from "lucide-react";
import type { UserRoleType } from "@/lib/roles";

export interface NavItem {
  id: "write" | "reviews" | "articles" | "tracks" | "sections" | "people" | "join";
  href: string;
  label: string;
  icon: LucideIcon;
}

const WRITE: NavItem = { id: "write", href: "/admin", label: "Write", icon: SquarePen };
const REVIEWS: NavItem = { id: "reviews", href: "/admin/reviews", label: "Reviews", icon: SquareCheck };
const ARTICLES: NavItem = { id: "articles", href: "/admin/posts", label: "Articles", icon: FileText };
const TRACKS: NavItem = { id: "tracks", href: "/admin/tracks", label: "Tracks", icon: ListTree };
const SECTIONS: NavItem = { id: "sections", href: "/admin/sections", label: "Sections", icon: LayoutGrid };
const PEOPLE: NavItem = { id: "people", href: "/admin/roles", label: "Team & roles", icon: Users };
const JOIN: NavItem = { id: "join", href: "/admin/roles", label: "Join a vertical", icon: UserPlus };

/** Sections a role can open (same permissions the old top bar used). */
export function navItemsFor(role: UserRoleType | null, _verticals: string[]): NavItem[] {
  if (!role) return [];
  if (role === "superadmin" || role === "vertical_head") return [WRITE, REVIEWS, ARTICLES, TRACKS, SECTIONS, PEOPLE];
  if (role === "deputy") return [WRITE, REVIEWS, ARTICLES, SECTIONS, PEOPLE];
  // Members with a vertical can propose edits to published articles from the Articles page.
  return _verticals.length ? [WRITE, REVIEWS, ARTICLES, SECTIONS, JOIN] : [WRITE, REVIEWS, SECTIONS, JOIN];
}

export function isActive(item: NavItem, pathname: string | null): boolean {
  if (!pathname) return false;
  if (item.href === "/admin") return pathname === "/admin";
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
