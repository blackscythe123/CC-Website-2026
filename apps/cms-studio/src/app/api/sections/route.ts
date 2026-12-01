import { NextRequest, NextResponse } from "next/server";
import { ALL_VERTICAL_SLUGS, getLiveClubRoles } from "@/lib/roles";
import { PEOPLE_TEAMS } from "@coding-club/content-schema/sections";
import { canManageSections, editableTargets, sectionEditorRole } from "@/lib/sections-auth";
import { listSectionRequests, MAX_BATCH_CHANGES, submitSectionChange, type BatchChange, type SectionChange, type SectionImage } from "@/lib/sections-pipeline";
import { errorStatus, sessionUser } from "@/lib/sections-api";
import { clubPickerPeople } from "@/components/people/pickerPeople";

/**
 * GET /api/sections → what the user can edit, the access lists they manage, and open section requests.
 * Roles are read fresh from main.
 */
export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized. Please log in with GitHub." }, { status: 401 });
  try {
    const roles = await getLiveClubRoles(true, { token: user.token });
    const targets = editableTargets(roles, user.login, ALL_VERTICAL_SLUGS);
    const superadmin = roles.superadmins.some((s) => s.toLowerCase() === user.login.toLowerCase());
    const managed = ALL_VERTICAL_SLUGS.filter((v) => canManageSections(roles, user.login, v)).map((v) => ({
      vertical: v,
      editors: roles.section_editors?.[v] || {},
      people: [
        ...(roles.deputies?.[v] || []).map((l) => ({ login: l, role: "Deputy" })),
        ...(roles.members?.[v] || []).map((l) => ({ login: l, role: "Member" })),
      ],
    }));
    const requests = await listSectionRequests(user.token, user.login, roles);
    const peopleTeams = PEOPLE_TEAMS.filter((team) => sectionEditorRole(roles, user.login, { scope: "club", type: "people", team }));
    return NextResponse.json({ login: user.login, superadmin, targets, managed, peopleTeams, prHeads: superadmin ? roles.pr_heads || [] : undefined, officeBearers: superadmin ? roles.office_bearers || [] : undefined, clubGrants: superadmin ? roles.club_section_editors || {} : undefined, clubPeople: superadmin ? clubPickerPeople(roles, roles.office_bearers || []) : undefined, requests });
  } catch (e) {
    console.error("Sections overview error:", e);
    return NextResponse.json({ error: "Couldn't load sections from GitHub." }, { status: 502 });
  }
}

/**
 * POST /api/sections { change, images? } or { changes: [...] } → { pullNumber, prUrl, branch, headSha }
 * Opens ONE section request (a batch of item changes is one commit and one request). Permission and content are checked on the server before anything is written.
 */
export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized. Please log in with GitHub." }, { status: 401 });
  let body: { change?: SectionChange; changes?: BatchChange[]; images?: SectionImage[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (body.changes !== undefined) {
    if (body.change !== undefined || body.images !== undefined) return NextResponse.json({ error: "Send either one change or a list of changes." }, { status: 400 });
    if (!Array.isArray(body.changes) || body.changes.length === 0) return NextResponse.json({ error: "Nothing changed." }, { status: 400 });
    if (body.changes.length > MAX_BATCH_CHANGES) {
      return NextResponse.json({ error: `A request may carry at most ${MAX_BATCH_CHANGES} changes.` }, { status: 400 });
    }
  } else if (!body.change || typeof body.change !== "object" || !body.change.target) {
    return NextResponse.json({ error: "Missing change." }, { status: 400 });
  }
  if (body.images !== undefined && (!Array.isArray(body.images) || body.images.length > 8)) {
    return NextResponse.json({ error: "Too many images." }, { status: 400 });
  }
  try {
    const result = await submitSectionChange({ token: user.token, login: user.login, displayName: user.name, change: body.change, changes: body.changes, images: body.images });
    return NextResponse.json(result);
  } catch (e) {
    const status = errorStatus(e);
    if (status >= 500) console.error("Section submit error:", e);
    return NextResponse.json({ error: status >= 500 ? "Couldn't save this change to GitHub." : (e as Error).message }, { status });
  }
}
