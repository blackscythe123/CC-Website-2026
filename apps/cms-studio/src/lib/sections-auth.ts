// Who may change which portal section (docs/designs/vertical-sections.md §3 + v1.1). Pure functions over a
// roles snapshot; callers must pass roles read from main at the time of the action (never from a PR branch).
import { CLUB_SECTION_TYPES, PEOPLE_TEAMS, SECTION_TYPES, VERTICAL_SECTION_TYPES, type SectionType } from "@coding-club/content-schema/sections";
import type { ClubRoles } from "./roles";

export type SectionEditorRole = "superadmin" | "office_bearer" | "vertical_head" | "pr_head" | "editor";
export type SectionTarget = { scope: string; type: SectionType; team?: string };

const has = (list: unknown, login: string) => Array.isArray(list) && list.some((u) => typeof u === "string" && u.toLowerCase() === login.toLowerCase());
const own = (o: object | undefined, k: string) => !!o && Object.hasOwn(o, k);
const isSuper = (r: ClubRoles, l: string) => has(r.superadmins, l);
const isHead = (r: ClubRoles, l: string, v: string) => own(r.vertical_heads, v) && has(r.vertical_heads[v], l);
/**
 * Section types a Head can give their Members and Deputies access to: the vertical's own sections, plus
 * "people" (that vertical's team on the club People page). Must match packages/content-schema/src/roles.mjs.
 */
export const GRANTABLE_SECTION_TYPES = [...VERTICAL_SECTION_TYPES, "people"] as const;
export type GrantableSectionType = (typeof GRANTABLE_SECTION_TYPES)[number];

/** Club sections a Superadmin can grant one by one (everything but People). Must match packages/content-schema/src/roles.mjs. */
export const CLUB_GRANTABLE_SECTION_TYPES = CLUB_SECTION_TYPES.filter((t) => t !== "people") as SectionType[];

const inVertical = (r: ClubRoles, l: string, v: string) => (own(r.deputies, v) && has(r.deputies[v], l)) || (own(r.members, v) && has(r.members[v], l));

/**
 * The role under which `login` may edit this section, or null.
 *  - Superadmin: everything.
 *  - Vertical: the vertical's Head, or a current Member/Deputy of that vertical granted that section type.
 *  - Club sections other than People (owner decision 2026-12-01): Superadmins, Office Bearers, and anyone a
 *    Superadmin granted that one section (no vertical membership needed).
 *  - People: Superadmin, a PR Head (all teams), a vertical's Head (their own vertical's team), or a Member/Deputy
 *    of that vertical whom the Head granted "people" access (their own vertical's team only).
 */
export function sectionEditorRole(roles: ClubRoles, login: string, t: SectionTarget): SectionEditorRole | null {
  const def = SECTION_TYPES[t.type];
  if (!def || !login) return null;
  // The target itself must be real before anyone (Superadmins included) gets a role for it.
  if (t.scope === "club") {
    if (!def.scopes.includes("club")) return null;
    if (t.type === "people" && (!t.team || !PEOPLE_TEAMS.includes(t.team))) return null;
  } else if (!def.scopes.includes("vertical") || !own(roles.vertical_heads, t.scope)) {
    return null;
  }
  if (isSuper(roles, login)) return "superadmin";
  if (t.scope === "club") {
    if (t.type !== "people") {
      if (has(roles.office_bearers, login)) return "office_bearer";
      const granted = own(roles.club_section_editors, t.type) ? roles.club_section_editors![t.type] : undefined;
      return has(granted, login) ? "editor" : null;
    }
    if (has(roles.pr_heads, login)) return "pr_head";
    if (t.team && isHead(roles, login, t.team)) return "vertical_head";
    const teamGrants = t.team && own(roles.section_editors, t.team) ? roles.section_editors![t.team] : undefined;
    if (t.team && inVertical(roles, login, t.team) && own(teamGrants, "people") && has(teamGrants!["people"], login)) return "editor";
    return null;
  }
  if (!def.scopes.includes("vertical") || !roles.vertical_heads || !(t.scope in roles.vertical_heads)) return null;
  if (isHead(roles, login, t.scope)) return "vertical_head";
  const grants = own(roles.section_editors, t.scope) ? roles.section_editors![t.scope] : undefined;
  if (inVertical(roles, login, t.scope) && own(grants, t.type) && has(grants![t.type], login)) return "editor";
  return null;
}

/**
 * Turning sections on/off and ordering them: the vertical's Head or a Superadmin; for the Club, a Superadmin or an
 * Office Bearer. Granting editors is separate: club grants are Superadmin-only (see canGrantClubSections).
 */
export function canManageSections(roles: ClubRoles, login: string, vertical: string): boolean {
  if (vertical === "club") return isSuper(roles, login) || has(roles.office_bearers, login);
  return isSuper(roles, login) || isHead(roles, login, vertical);
}

/** Appointing Office Bearers and granting club sections: Superadmins only. */
export function canGrantClubSections(roles: ClubRoles, login: string): boolean {
  return isSuper(roles, login);
}

/** A grant is only valid for a current Member or Deputy of that vertical (Heads already have full access). */
export function grantProblem(roles: ClubRoles, vertical: string, type: string, login: string): string | null {
  if (!(GRANTABLE_SECTION_TYPES as readonly string[]).includes(type)) return `"${type}" is not a section type.`;
  if (!inVertical(roles, login, vertical)) return `@${login} must be a Member or Deputy of this vertical to be given access.`;
  return null;
}

/** Everything this user can edit, for the CMS Sections screen. */
export function editableTargets(roles: ClubRoles, login: string, verticals: string[]): { scope: string; types: SectionType[]; manage: boolean }[] {
  const out: { scope: string; types: SectionType[]; manage: boolean }[] = [];
  for (const v of verticals) {
    const types = (VERTICAL_SECTION_TYPES as SectionType[]).filter((type) => sectionEditorRole(roles, login, { scope: v, type }));
    if (types.length) out.push({ scope: v, types, manage: canManageSections(roles, login, v) });
  }
  const club: SectionType[] = [];
  for (const type of CLUB_GRANTABLE_SECTION_TYPES) if (sectionEditorRole(roles, login, { scope: "club", type })) club.push(type);
  if (PEOPLE_TEAMS.some((team) => sectionEditorRole(roles, login, { scope: "club", type: "people", team }))) club.push("people");
  if (club.length) out.push({ scope: "club", types: club, manage: canManageSections(roles, login, "club") });
  return out;
}
