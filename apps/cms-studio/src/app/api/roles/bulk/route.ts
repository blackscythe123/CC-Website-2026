import { NextRequest, NextResponse } from "next/server";
import { Octokit } from "@octokit/rest";
import { PEOPLE_TEAMS } from "@coding-club/content-schema/sections";
import {
  ALL_VERTICAL_SLUGS,
  GITHUB_USERNAME_REGEX,
  applyBulkRoles,
  getLiveClubRolesForWrite,
  writeRolesAndSyncCodeowners,
  type BulkRoleOutcome,
  type BulkRoleRow,
  type ClubRoles,
} from "@/lib/roles";
import { OWNER as REPO_OWNER, REPO as REPO_NAME } from "@/lib/repo";
import { errorStatus, sessionUser } from "@/lib/sections-api";
import { sectionEditorRole } from "@/lib/sections-auth";
import { MAX_BATCH_CHANGES, itemFromText, submitSectionChange, type BatchChange } from "@/lib/sections-pipeline";
import { itemFingerprint } from "@/lib/itemFingerprint";
import { displayDesignation, personOrder } from "@/components/people/bulkParse";

const MAX_ROWS = 60;

interface InRow {
  name?: unknown;
  login?: unknown;
  vertical?: unknown;
  team?: unknown;
  designation?: unknown;
  role?: unknown;
  replaces?: unknown;
}

type Invite = "invited" | "already_collaborator" | "failed" | "not_needed";

export interface BulkRowResult {
  login: string;
  /** What happened to the person's role. */
  role: "applied" | "noop" | "skipped" | "none";
  message: string;
  invite?: Invite;
  /** What happened to their People page entry. */
  people?: "requested" | "skipped" | "not_requested";
  /** "update": the entry exists, so only its title (and a blank name) changes; the bio and other fields are kept. */
  peopleMode?: "new" | "update";
  /** Why the People page entry was skipped. */
  peopleNote?: string;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * POST /api/roles/bulk { rows: [{ name, login, vertical, team, designation, role, replaces?: { [vertical]: loginOfTheHeadSeenInThePreview } }], includePeople? }
 * Adds many people in ONE roles commit (every roles change redeploys the main site), then invites each new login
 * to the repository and, when asked, opens ONE section request for their People page entries (content never goes
 * straight to main). Every row is checked again here; results are reported per row.
 */
export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let body: { rows?: InRow[]; includePeople?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!Array.isArray(body.rows) || body.rows.length === 0) return NextResponse.json({ error: "Nothing to add." }, { status: 400 });
  if (body.rows.length > MAX_ROWS) return NextResponse.json({ error: `Add at most ${MAX_ROWS} people at a time.` }, { status: 400 });

  try {
    const { roles: liveRoles, sha: rolesSha } = await getLiveClubRolesForWrite(user.token);
    const isSuper = liveRoles.superadmins.some((u) => u.toLowerCase() === user.login.toLowerCase());

    // Normalise every row; anything unreadable is skipped with a reason, never guessed.
    interface Row {
      name: string;
      login: string;
      vertical: string | null;
      team: string | null;
      designation: string;
      role: BulkRoleRow["role"] | null;
      replaces: string | undefined;
    }
    const results: BulkRowResult[] = [];
    const rows: (Row | null)[] = body.rows.map((r) => {
      const login = str(r?.login).trim().replace(/^@/, "");
      const fail = (message: string) => {
        results.push({ login: login || "(missing)", role: "skipped", message, people: "not_requested" });
        return null;
      };
      if (!GITHUB_USERNAME_REGEX.test(login)) return fail("Not a valid GitHub username.");
      const vertical = r.vertical == null || r.vertical === "" ? null : str(r.vertical);
      if (vertical && !ALL_VERTICAL_SLUGS.includes(vertical)) return fail("Unknown vertical.");
      const role = r.role == null || r.role === "" ? null : str(r.role);
      if (role && !["vertical_head", "deputy", "member"].includes(role)) return fail("Unknown role.");
      if (role && !vertical) return fail("A role needs a vertical.");
      const team = r.team == null || r.team === "" ? vertical : str(r.team);
      if (team && !PEOPLE_TEAMS.includes(team)) return fail("Unknown team.");
      const repMap = r.replaces && typeof r.replaces === "object" && !Array.isArray(r.replaces) ? (r.replaces as Record<string, unknown>) : null;
      const replaces = vertical && repMap && typeof repMap[vertical] === "string" ? (repMap[vertical] as string).trim().replace(/^@/, "") : undefined;
      return {
        name: str(r.name).trim(),
        login,
        vertical,
        team: team || null,
        designation: str(r.designation).trim(),
        role: role as Row["role"],
        replaces,
      };
    });

    // Does the GitHub user exist? Only for rows that would change something.
    const exists = new Map<string, boolean | null>();
    const logins = [...new Set(rows.filter((r): r is Row => !!r).map((r) => r.login.toLowerCase()))];
    await Promise.all(
      logins.map(async (l) => {
        try {
          const res = await fetch(`https://api.github.com/users/${encodeURIComponent(l)}`, {
            headers: { Authorization: `Bearer ${user.token}`, "User-Agent": "coding-club-cms-studio" },
          });
          exists.set(l, res.status === 404 ? false : res.ok ? true : null);
        } catch {
          exists.set(l, null);
        }
      })
    );

    const roleRows: BulkRoleRow[] = [];
    const accepted: Row[] = [];
    const listed = new Set<string>();
    for (const r of rows) {
      if (!r) continue;
      // The first row for a person (in a vertical and team) is the one that counts; a repeat is reported and dropped
      // before anything is applied, so it can never overwrite the first row's outcome or its People entry.
      const listedKey = `${r.login.toLowerCase()}|${r.vertical ?? ""}|${r.team ?? ""}`;
      if (listed.has(listedKey)) {
        results.push({ login: r.login, role: "skipped", message: "Listed twice. Only the first row was used.", people: "not_requested" });
        continue;
      }
      listed.add(listedKey);
      const e = exists.get(r.login.toLowerCase());
      if (e === false) {
        results.push({ login: r.login, role: "skipped", message: "No GitHub user with that name.", people: "not_requested" });
        continue;
      }
      if (e === null) {
        results.push({ login: r.login, role: "skipped", message: "Couldn't check this username on GitHub. Try again shortly.", people: "not_requested" });
        continue;
      }
      accepted.push(r);
      if (r.role && r.vertical) roleRows.push({ login: r.login, vertical: r.vertical, role: r.role, replaces: r.replaces });
    }

    const { roles: nextRoles, outcomes } = applyBulkRoles(liveRoles, user.login, roleRows);
    const outcomeFor = new Map<string, BulkRoleOutcome>();
    for (const o of outcomes) {
      const k = `${o.login.toLowerCase()}|${o.vertical}`;
      if (!outcomeFor.has(k)) outcomeFor.set(k, o); // the first outcome for a seat is the real one
    }
    const anyRefusedForPermission = outcomes.some((o) => o.result === "skipped" && o.denied === true);
    const applied = outcomes.filter((o) => o.result === "applied");
    if (roleRows.length > 0 && applied.length === 0 && outcomes.every((o) => o.result === "skipped") && anyRefusedForPermission && !isSuper) {
      return NextResponse.json({ error: outcomes[0].message, results: outcomes }, { status: 403 });
    }

    // ONE commit for every role change.
    let committed = false;
    if (applied.length > 0) {
      await writeRolesAndSyncCodeowners(
        nextRoles,
        user.token,
        {
          name: user.name,
          email: `${user.login}@users.noreply.github.com`,
          message: `chore(governance): @${user.login} added ${applied.length} ${applied.length === 1 ? "person" : "people"} to verticals in bulk`,
        },
        rolesSha
      );
      committed = true;
    }

    // Repository invites, once per new login (admin token like the single-role route).
    const inviteBy = new Map<string, Invite>();
    const adminToken = process.env.GITHUB_ADMIN_TOKEN || user.token;
    const invitees = [...new Set(applied.map((o) => o.login.toLowerCase()))];
    for (const l of invitees) {
      if (l === REPO_OWNER.toLowerCase()) {
        inviteBy.set(l, "not_needed");
        continue;
      }
      try {
        const res = await new Octokit({ auth: adminToken }).repos.addCollaborator({ owner: REPO_OWNER, repo: REPO_NAME, username: l, permission: "push" });
        inviteBy.set(l, (res.status as number) === 204 ? "already_collaborator" : "invited");
      } catch (err) {
        console.warn("Could not dispatch repo collaborator invite:", err);
        inviteBy.set(l, "failed");
      }
    }

    // People page entries: ONE section request for all of them.
    const wantPeople = body.includePeople !== false;
    // A row whose role was refused gets no People entry either: nothing about that person goes in.
    const refused = (r: Row) => !!r.role && !!r.vertical && outcomeFor.get(`${r.login.toLowerCase()}|${r.vertical}`)?.result === "skipped";
    const peopleRows = wantPeople ? accepted.filter((r) => r.team && r.name && !refused(r)) : [];
    let peopleRequest: { pullNumber: number; prUrl: string } | null = null;
    let peopleError: string | null = null;
    const peopleRequested = new Set<string>();
    const peopleSkipped = new Map<string, string>();
    const peopleUpdate = new Set<string>();
    if (peopleRows.length > 0) {
      const octokit = new Octokit({ auth: user.token });
      const changes: BatchChange[] = [];
      const seenPath = new Set<string>();
      for (const r of peopleRows) {
        const rowKey = `${r.login.toLowerCase()}|${r.team}`;
        if (!sectionEditorRole(nextRoles, user.login, { scope: "club", type: "people", team: r.team! })) {
          peopleSkipped.set(rowKey, "You can't edit the People page for this team.");
          continue;
        }
        if (changes.length >= MAX_BATCH_CHANGES) {
          peopleSkipped.set(rowKey, `A request carries at most ${MAX_BATCH_CHANGES} people. Add the rest again afterwards.`);
          continue;
        }
        const slug = r.login.toLowerCase();
        const path = `content/club/people/${r.team}/${slug}.md`;
        if (seenPath.has(path)) continue;
        seenPath.add(path);
        let existing: { frontmatter: Record<string, unknown>; body: string } | null = null;
        try {
          const { data } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path, ref: "main" });
          const content = !Array.isArray(data) && "content" in data ? (data as { content?: string }).content : undefined;
          if (typeof content !== "string") throw Object.assign(new Error("unreadable"), { status: 500 });
          existing = itemFromText(Buffer.from(content, "base64").toString("utf8"));
        } catch (err) {
          if ((err as { status?: number }).status !== 404) {
            peopleSkipped.set(rowKey, "Couldn't check the People page for this person.");
            continue;
          }
        }
        const role = displayDesignation(r.designation || (r.role === "vertical_head" ? "Lead" : r.role === "deputy" ? "Deputy" : "Member")) || "Member";
        if (existing) {
          // An entry that exists is merged, never rewritten: keep every field and the bio, change only the title
          // (and the name when it is blank). The fingerprint makes a concurrent edit refuse this change.
          const hasName = typeof existing.frontmatter.name === "string" && existing.frontmatter.name.trim() !== "";
          const frontmatter = { ...existing.frontmatter, role, ...(hasName ? {} : { name: r.name.slice(0, 60) }) };
          if (JSON.stringify(frontmatter) === JSON.stringify(existing.frontmatter)) {
            peopleSkipped.set(rowKey, "Already on the People page with this title.");
            continue;
          }
          changes.push({
            target: { scope: "club", type: "people", team: r.team! },
            mode: "save",
            slug,
            create: false,
            base: itemFingerprint(existing.frontmatter, existing.body),
            frontmatter,
            body: existing.body,
          } as BatchChange);
          peopleUpdate.add(rowKey);
        } else {
          changes.push({
            target: { scope: "club", type: "people", team: r.team! },
            mode: "save",
            slug,
            create: true,
            frontmatter: {
              name: r.name.slice(0, 60),
              role,
              github: r.login,
              photo: `https://github.com/${r.login}.png`,
              order: personOrder({ role: r.role, designation: r.designation, team: r.team }),
            },
          } as BatchChange);
        }
        peopleRequested.add(rowKey);
      }
      if (changes.length > 0) {
        try {
          const made = await submitSectionChange({ token: user.token, login: user.login, displayName: user.name, changes, roles: nextRoles as ClubRoles });
          peopleRequest = { pullNumber: made.pullNumber, prUrl: made.prUrl };
        } catch (err) {
          peopleError = err instanceof Error ? err.message : "Couldn't open the People page request.";
          peopleRequested.clear();
          peopleUpdate.clear();
        }
      }
    }

    // Per-row report, in the order the rows were sent.
    for (const r of accepted) {
      const o = r.role && r.vertical ? outcomeFor.get(`${r.login.toLowerCase()}|${r.vertical}`) : undefined;
      const rowKey = `${r.login.toLowerCase()}|${r.team}`;
      const people: BulkRowResult["people"] = !wantPeople || !r.team || !r.name ? "not_requested" : peopleRequested.has(rowKey) ? "requested" : "skipped";
      results.push({
        login: r.login,
        role: o ? o.result : "none",
        message: o ? o.message : "No Studio role for this title.",
        invite: o && o.result === "applied" ? inviteBy.get(r.login.toLowerCase()) : undefined,
        people,
        ...(people === "requested" ? { peopleMode: peopleUpdate.has(rowKey) ? ("update" as const) : ("new" as const) } : {}),
        ...(people === "skipped" && peopleSkipped.has(rowKey) ? { peopleNote: peopleSkipped.get(rowKey) } : {}),
      });
    }

    return NextResponse.json({
      success: true,
      committed,
      noop: !committed && !peopleRequest,
      appliedCount: applied.length,
      results,
      peopleRequest,
      peopleError,
      peopleSkipped: Object.fromEntries(peopleSkipped),
      roles: nextRoles,
    });
  } catch (err: unknown) {
    const status = errorStatus(err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Couldn't add these people." }, { status: status === 409 || status === 503 ? status : 500 });
  }
}
