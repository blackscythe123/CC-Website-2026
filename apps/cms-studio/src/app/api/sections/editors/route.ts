import { NextRequest, NextResponse } from "next/server";
import {
  ALL_VERTICAL_SLUGS,
  GITHUB_USERNAME_REGEX,
  RolesConflictError,
  cloneRoles,
  getLiveClubRolesForWrite,
  normalizeSectionEditors,
  writeRolesAndSyncCodeowners,
} from "@/lib/roles";
import { VERTICAL_SECTION_TYPES } from "@coding-club/content-schema/sections";
import { GRANTABLE_SECTION_TYPES } from "@/lib/sections-auth";
import { canManageSections, grantProblem } from "@/lib/sections-auth";
import { sessionUser } from "@/lib/sections-api";

/**
 * POST /api/sections/editors
 *   { vertical, type, login, action: "grant" | "revoke" }  → Head of that vertical or a Superadmin
 *   { prHead: login, action: "grant" | "revoke" }           → Superadmin only
 *   { prHeads: [logins], action: "set" }                    → Superadmin only, the whole list at once
 * Writes roles.json like the People screen: one conflict-checked commit on main naming who did it.
 */
export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized. Please log in with GitHub." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (action !== "grant" && action !== "revoke" && action !== "set") return NextResponse.json({ error: "Bad request." }, { status: 400 });
  try {
    const { roles: live, sha } = await getLiveClubRolesForWrite(user.token);
    const roles = cloneRoles(live);
    const isSuper = roles.superadmins.some((s) => s.toLowerCase() === user.login.toLowerCase());
    let message: string;
    if (action === "set" && Array.isArray(body?.prHeads)) {
      // Save the whole PR Heads list at once (the Sections screen's "Save PR Heads" button). Superadmin only.
      if (!isSuper) return NextResponse.json({ error: "Only a Superadmin can appoint PR Heads." }, { status: 403 });
      const wanted: string[] = [];
      if (body.prHeads.length > 50) return NextResponse.json({ error: "Bad request." }, { status: 400 });
      for (const login of body.prHeads) {
        if (typeof login !== "string" || !GITHUB_USERNAME_REGEX.test(login)) return NextResponse.json({ error: "Not a GitHub username." }, { status: 400 });
        if (!wanted.some((x) => x.toLowerCase() === login.toLowerCase())) wanted.push(login);
      }
      const current = live.pr_heads || [];
      const same = wanted.length === current.length && wanted.every((x) => current.some((c) => c.toLowerCase() === x.toLowerCase()));
      if (!same) roles.pr_heads = wanted;
      message = `chore(governance): update pr heads by @${user.login}`;
    } else if (action === "set") {
      // Save all of one vertical's section access at once (the Sections screen's "Save access" button).
      const { vertical, editors } = body || {};
      if (typeof vertical !== "string" || !ALL_VERTICAL_SLUGS.includes(vertical) || !editors || typeof editors !== "object" || Array.isArray(editors)) {
        return NextResponse.json({ error: "Bad request." }, { status: 400 });
      }
      if (!canManageSections(roles, user.login, vertical)) {
        return NextResponse.json({ error: "Only this vertical's Head or a Superadmin can give section access." }, { status: 403 });
      }
      const next: Record<string, string[]> = {};
      const lower = (x: string) => x.toLowerCase();
      for (const [type, logins] of Object.entries(editors as Record<string, unknown>)) {
        if (!(GRANTABLE_SECTION_TYPES as readonly string[]).includes(type)) return NextResponse.json({ error: `"${type}" is not a section type.` }, { status: 400 });
        if (!Array.isArray(logins) || logins.length > 50) return NextResponse.json({ error: "Bad request." }, { status: 400 });
        for (const login of logins) {
          if (typeof login !== "string" || !GITHUB_USERNAME_REGEX.test(login)) return NextResponse.json({ error: "Not a GitHub username." }, { status: 400 });
          const problem = grantProblem(roles, vertical, type, login);
          if (!problem) continue;
          // Someone who already had this access but has since left the vertical is dropped quietly (it would be
          // pruned anyway); only a NEW grant to an ineligible person is refused, by name.
          const had = (roles.section_editors?.[vertical]?.[type] || []).some((x) => lower(x) === lower(login));
          if (!had) return NextResponse.json({ error: problem }, { status: 400 });
        }
        next[type] = (logins as string[]).filter((login) => !grantProblem(roles, vertical, type, login));
      }
      roles.section_editors = normalizeSectionEditors({ ...(roles.section_editors || {}), [vertical]: next });
      message = `chore(governance): update section access in ${vertical} by @${user.login}`;
    } else if (typeof body?.prHead === "string") {
      const login = body.prHead;
      if (!GITHUB_USERNAME_REGEX.test(login)) return NextResponse.json({ error: "Not a GitHub username." }, { status: 400 });
      if (!isSuper) return NextResponse.json({ error: "Only a Superadmin can appoint PR Heads." }, { status: 403 });
      const rest = (roles.pr_heads || []).filter((u) => u.toLowerCase() !== login.toLowerCase());
      roles.pr_heads = action === "grant" ? [...rest, login] : rest;
      message = `chore(governance): ${action === "grant" ? "appoint" : "remove"} @${login} as pr head by @${user.login}`;
    } else {
      const { vertical, type, login } = body || {};
      if (typeof vertical !== "string" || !ALL_VERTICAL_SLUGS.includes(vertical) || typeof type !== "string" || typeof login !== "string" || !GITHUB_USERNAME_REGEX.test(login)) {
        return NextResponse.json({ error: "Bad request." }, { status: 400 });
      }
      if (!canManageSections(roles, user.login, vertical)) {
        return NextResponse.json({ error: "Only this vertical's Head or a Superadmin can give section access." }, { status: 403 });
      }
      if (!(GRANTABLE_SECTION_TYPES as readonly string[]).includes(type)) {
        return NextResponse.json({ error: `"${type}" is not a section type.` }, { status: 400 });
      }
      if (action === "grant") {
        const problem = grantProblem(roles, vertical, type, login);
        if (problem) return NextResponse.json({ error: problem }, { status: 400 });
      }
      const editors = { ...(roles.section_editors || {}) };
      const byType = { ...(editors[vertical] || {}) };
      const rest = (byType[type] || []).filter((u) => u.toLowerCase() !== login.toLowerCase());
      byType[type] = action === "grant" ? [...rest, login] : rest;
      editors[vertical] = byType;
      roles.section_editors = normalizeSectionEditors(editors);
      message = `chore(governance): ${action} @${login} ${type} access in ${vertical} by @${user.login}`;
    }
    // Nothing to commit (revoking access that was never granted, appointing someone already appointed): don't write an identical roles.json.
    if (JSON.stringify(roles) === JSON.stringify(live)) {
      return NextResponse.json({ message: "No change.", sectionEditors: live.section_editors, prHeads: isSuper ? live.pr_heads : undefined });
    }
    await writeRolesAndSyncCodeowners(roles, user.token, { name: user.name, email: `${user.login}@users.noreply.github.com`, message }, sha);
    return NextResponse.json({ message: "Saved.", sectionEditors: roles.section_editors, prHeads: isSuper ? roles.pr_heads : undefined });
  } catch (e) {
    if (e instanceof RolesConflictError) return NextResponse.json({ error: e.message }, { status: 409 });
    console.error("Section editors error:", e);
    return NextResponse.json({ error: "Couldn't save access changes to GitHub." }, { status: 502 });
  }
}
