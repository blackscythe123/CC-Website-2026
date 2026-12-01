import type { ClubRoles, UserRoleInfo, UserRoleType } from "@/lib/roles";
import { verticalLabel } from "@/lib/verticals";

export const ROLE_LABEL: Record<UserRoleType, string> = {
  superadmin: "Superadmin",
  vertical_head: "Vertical head",
  deputy: "Deputy",
  member: "Member",
};

/** The actor's role inside one vertical (superadmins act everywhere). */
export function actorRoleIn(roleInfo: UserRoleInfo | null, vertical: string): UserRoleType | null {
  if (!roleInfo) return null;
  if (roleInfo.role === "superadmin") return "superadmin";
  return roleInfo.rolesByVertical?.[vertical] ?? (roleInfo.verticals.includes(vertical) ? roleInfo.role : null);
}

/** Human description of someone's current assignment, or null if they have none. */
export function currentAssignment(roles: ClubRoles | null, login: string): string | null {
  if (!roles) return null;
  const l = login.toLowerCase();
  const has = (list: string[] | undefined) => (list || []).some((u) => u.toLowerCase() === l);
  if (has(roles.superadmins)) return "Superadmin (all verticals)";
  for (const [v, list] of Object.entries(roles.vertical_heads)) if (has(list)) return `Vertical head of ${verticalLabel(v)}`;
  for (const [v, list] of Object.entries(roles.deputies)) if (has(list)) return `Deputy in ${verticalLabel(v)}`;
  for (const [v, list] of Object.entries(roles.members)) if (has(list)) return `Member of ${verticalLabel(v)}`;
  return null;
}

/** True when the person already holds exactly this role (Save role is disabled: it would change nothing). */
export function alreadyHasRole(roles: ClubRoles | null, login: string, role: UserRoleType, vertical: string | undefined): boolean {
  if (!roles || !login) return false;
  const l = login.toLowerCase();
  const has = (list: string[] | undefined) => (list || []).some((u) => u.toLowerCase() === l);
  if (role === "superadmin") return has(roles.superadmins);
  if (!vertical) return false;
  const list = role === "vertical_head" ? roles.vertical_heads?.[vertical] : role === "deputy" ? roles.deputies?.[vertical] : roles.members?.[vertical];
  return has(list);
}

/** The new state of the applications list right after a review, before GitHub's reads catch up. */
export function applyReviewLocally<T extends { id: string; status: string; reviewedBy?: string }>(
  requests: T[],
  id: string,
  action: "approve" | "reject",
  reviewer: string
): T[] {
  return requests.map((r) => (r.id === id ? { ...r, status: action === "approve" ? "approved" : "rejected", reviewedBy: reviewer } : r));
}

/**
 * GitHub reads lag a few seconds behind a write. While they still say "pending" for an application the
 * reviewer already approved or rejected, keep showing the reviewer's decision (it goes away once the read agrees).
 */
export function mergeConfirmedReviews<T extends { id: string; status: string; reviewedBy?: string }>(
  fromServer: T[],
  confirmed: Record<string, { status: string; reviewedBy: string }>
): T[] {
  return fromServer.map((r) => {
    const c = confirmed[r.id];
    return c && r.status === "pending" ? { ...r, status: c.status, reviewedBy: c.reviewedBy } : r;
  });
}

export type RoleFilter = "all" | UserRoleType;

/**
 * The team list narrowed by a search box (login or name, any case) and a role filter. Returns the same shape so the
 * cards render it unchanged; a vertical with no match shows "None yet".
 */
export function filterTeam(roles: ClubRoles, query: string, role: RoleFilter, names: Record<string, string> = {}): ClubRoles {
  const q = query.trim().replace(/^@/, "").toLowerCase();
  const hit = (login: string) => !q || login.toLowerCase().includes(q) || (names[login.toLowerCase()] || "").toLowerCase().includes(q);
  const keepRole = (r: UserRoleType) => role === "all" || role === r;
  const narrow = (m: Record<string, string[]> | undefined, r: UserRoleType) =>
    Object.fromEntries(Object.entries(m || {}).map(([v, list]) => [v, keepRole(r) ? (list || []).filter(hit) : []]));
  return {
    ...roles,
    superadmins: keepRole("superadmin") ? (roles.superadmins || []).filter(hit) : [],
    vertical_heads: narrow(roles.vertical_heads, "vertical_head"),
    deputies: narrow(roles.deputies, "deputy"),
    members: narrow(roles.members, "member"),
  };
}

/** Applications shown by the Pending / All switch (default Pending): resolved ones are tucked away. */
export function visibleApplications<T extends { status: string }>(requests: T[], filter: "pending" | "all"): T[] {
  return filter === "all" ? requests : requests.filter((r) => r.status === "pending");
}

/** What each role can do, in plain words. The role pickers (Apply, Add or change a role) all read this one list. */
export const ROLE_ABOUT: Record<UserRoleType, string> = {
  superadmin: "run every vertical and the whole club",
  vertical_head: "lead the vertical",
  deputy: "also review articles",
  member: "write articles",
};

/** "Member: write articles". */
export const roleOptionText = (role: UserRoleType): string => `${ROLE_LABEL[role]}: ${ROLE_ABOUT[role]}`;

export interface ChipTag {
  label: string;
  tone: "success" | "info" | "warning" | "neutral" | "accent";
}

/** The visible tag on a known-contributor chip, from the status the roles API gives (no status or a plain collaborator = no role). */
export function chipTag(status: string | undefined): ChipTag {
  const s = (status || "").toLowerCase();
  if (s.startsWith("applicant")) return { label: "Applied", tone: "warning" };
  if (s.startsWith("super")) return { label: "Superadmin", tone: "accent" };
  if (s.includes("head")) return { label: "Head", tone: "accent" };
  if (s.startsWith("deputy")) return { label: "Deputy", tone: "info" };
  if (s.startsWith("member")) return { label: "Member", tone: "success" };
  return { label: "No role", tone: "neutral" };
}

/** Known contributors narrowed as the user types: login, real name or tag, any case, "@" ignored. */
export function filterCandidates<T extends { login: string; name?: string; status?: string }>(list: T[], query: string, names: Record<string, string> = {}): T[] {
  const q = query.trim().replace(/^@/, "").toLowerCase();
  if (!q) return list;
  return list.filter(
    (c) =>
      c.login.toLowerCase().includes(q) ||
      (c.name || names[c.login.toLowerCase()] || "").toLowerCase().includes(q) ||
      chipTag(c.status).label.toLowerCase().includes(q)
  );
}
