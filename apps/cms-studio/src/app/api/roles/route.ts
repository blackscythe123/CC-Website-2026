import { NextRequest, NextResponse } from "next/server";
import { Octokit } from "@octokit/rest";
import {
  readRoles,
  getLiveClubRoles,
  getLiveUserRoleInfo,
  writeRolesAndSyncCodeowners,
  getUserRoleInfo,
  assignRole,
  removeRole,
  checkRoleChangeAllowed,
  getLiveClubRolesForWrite,
  moveRole,
  ALL_VERTICAL_SLUGS,
  GITHUB_USERNAME_REGEX,
} from "@/lib/roles";
import type { UserRoleType } from "@/lib/roles";
import { getSessionToken } from "@/lib/session";
import { OWNER as REPO_OWNER, REPO as REPO_NAME } from "@/lib/repo";


export async function GET(request: NextRequest) {
  const token = getSessionToken(request);

  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": "coding-club-cms-studio",
      },
    });

    if (!userRes.ok) {
      return NextResponse.json({ error: "Invalid GitHub token" }, { status: 401 });
    }

    const userData = await userRes.json();
    const roleInfo = await getLiveUserRoleInfo(userData.login, false, token);

    if (
      roleInfo.role !== "superadmin" &&
      roleInfo.role !== "vertical_head" &&
      roleInfo.role !== "deputy"
    ) {
      return NextResponse.json(
        { error: "Access Denied. You do not have permission to view roles." },
        { status: 403 }
      );
    }

    const roles = await getLiveClubRoles(false, { token });

    // Collect all candidate users
    const candidateMap = new Map<string, { login: string; name?: string; avatar_url?: string; status?: string }>();

    // 1. Superadmins
    roles.superadmins.forEach((u) => {
      candidateMap.set(u.toLowerCase(), { login: u, status: "Super Admin" });
    });

    // 2. Heads, deputies, members
    Object.values(roles.vertical_heads).flat().forEach((u) => {
      if (!candidateMap.has(u.toLowerCase())) candidateMap.set(u.toLowerCase(), { login: u, status: "Vertical Head" });
    });
    Object.values(roles.deputies).flat().forEach((u) => {
      if (!candidateMap.has(u.toLowerCase())) candidateMap.set(u.toLowerCase(), { login: u, status: "Deputy" });
    });
    Object.values(roles.members).flat().forEach((u) => {
      if (!candidateMap.has(u.toLowerCase())) candidateMap.set(u.toLowerCase(), { login: u, status: "Member" });
    });

    // 3. Pending requests
    (roles.pending_requests || []).forEach((req) => {
      candidateMap.set(req.username.toLowerCase(), {
        login: req.username,
        name: req.displayName || req.username,
        avatar_url: req.avatarUrl,
        status: `Applicant (${req.requestedRole})`,
      });
    });

    // 4. GitHub Collaborators & Invitations
    try {
      const ghOctokit = new Octokit({ auth: token || process.env.GITHUB_PAT || process.env.GITHUB_TOKEN });
      const [collabsRes, invsRes] = await Promise.allSettled([
        ghOctokit.repos.listCollaborators({ owner: REPO_OWNER, repo: REPO_NAME }),
        ghOctokit.repos.listInvitations({ owner: REPO_OWNER, repo: REPO_NAME }),
      ]);

      if (collabsRes.status === "fulfilled" && collabsRes.value.data) {
        collabsRes.value.data.forEach((c) => {
          if (!candidateMap.has(c.login.toLowerCase())) {
            candidateMap.set(c.login.toLowerCase(), {
              login: c.login,
              avatar_url: c.avatar_url,
              status: "Collaborator",
            });
          }
        });
      }

      if (invsRes.status === "fulfilled" && invsRes.value.data) {
        invsRes.value.data.forEach((inv) => {
          if (inv.invitee && !candidateMap.has(inv.invitee.login.toLowerCase())) {
            candidateMap.set(inv.invitee.login.toLowerCase(), {
              login: inv.invitee.login,
              avatar_url: inv.invitee.avatar_url,
              status: "Invited Contributor",
            });
          }
        });
      }
    } catch {
      // Non-critical fallback
    }

    const candidates = Array.from(candidateMap.values());

    return NextResponse.json({ roles, currentRole: roleInfo, candidates });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to load roles";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const token = getSessionToken(request);

  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": "coding-club-cms-studio",
      },
    });

    if (!userRes.ok) {
      return NextResponse.json({ error: "Invalid GitHub token" }, { status: 401 });
    }

    const userData = await userRes.json();
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }
    const { action, targetUsername, role, vertical, fromVertical } = body as {
      action?: "assign" | "remove" | "move";
      fromVertical?: string;
      targetUsername?: string;
      role?: UserRoleType;
      vertical?: string;
    };

    if (!action || !["assign", "remove", "move"].includes(action)) {
      return NextResponse.json(
        { error: "action must be 'assign', 'remove' or 'move'." },
        { status: 400 }
      );
    }

    if (!targetUsername || !role) {
      return NextResponse.json(
        { error: "targetUsername and role are required." },
        { status: 400 }
      );
    }

    const cleanUsername = String(targetUsername).trim().replace(/^@/, "");
    if (!GITHUB_USERNAME_REGEX.test(cleanUsername)) {
      return NextResponse.json(
        { error: "Invalid GitHub username. Traversal or special characters are strictly forbidden." },
        { status: 400 }
      );
    }

    const validRoles = ["superadmin", "vertical_head", "deputy", "member"];
    if (!validRoles.includes(role)) {
      return NextResponse.json(
        { error: `Invalid role '${role}'. Must be one of: ${validRoles.join(", ")}` },
        { status: 400 }
      );
    }

    if (role !== "superadmin") {
      if (!vertical || !ALL_VERTICAL_SLUGS.includes(vertical)) {
        return NextResponse.json(
          { error: `A valid technical vertical is required for role '${role}'. Allowed verticals: ${ALL_VERTICAL_SLUGS.join(", ")}` },
          { status: 400 }
        );
      }
    }

    // Role Allocation Governance Check (per-vertical authority + target rank), on the LIVE file only.
    const { roles: liveRoles, sha: rolesSha } = await getLiveClubRolesForWrite(token);

    if (action === "move") {
      // Remove from one vertical and assign in another: ONE commit, checked on both sides.
      const moved = moveRole(liveRoles, userData.login, cleanUsername, role, String(fromVertical || ""), String(vertical || ""));
      if ("error" in moved) return NextResponse.json({ error: moved.error }, { status: moved.status });
      await writeRolesAndSyncCodeowners(
        moved.roles,
        token,
        {
          name: userData.name || userData.login,
          email: `${userData.login}@users.noreply.github.com`,
          message: `chore(governance): @${userData.login} moved @${cleanUsername} from ${fromVertical} to ${vertical} as ${role}`,
        },
        rolesSha
      );
      return NextResponse.json({ success: true, message: `Moved @${cleanUsername} to ${vertical}.`, roles: moved.roles, inviteDispatched: false });
    }
    const governanceError = checkRoleChangeAllowed(liveRoles, userData.login, cleanUsername, action, role, vertical);
    if (governanceError) {
      return NextResponse.json({ error: governanceError }, { status: 403 });
    }

    const isTargetSuperadmin = liveRoles.superadmins.some((u) => u.toLowerCase() === cleanUsername.toLowerCase());
    if (action === "assign" && role !== "superadmin" && isTargetSuperadmin) {
      return NextResponse.json(
        { error: `@${cleanUsername} is a Superadmin, which already covers every vertical. Remove the Superadmin role first if you want to give them a vertical role instead.` },
        { status: 400 }
      );
    }

    const roles =
      action === "assign"
        ? assignRole(liveRoles, cleanUsername, role, vertical)
        : removeRole(liveRoles, cleanUsername, role, vertical);
    const changed = JSON.stringify(roles) !== JSON.stringify(liveRoles);
    if (!changed) {
      return NextResponse.json({
        success: true,
        message: action === "assign" ? `@${cleanUsername} already has that role.` : `@${cleanUsername} didn't have that role.`,
        roles: liveRoles,
        // Nothing was written: the screen shows this as information, not as "saved".
        noop: true,
        inviteDispatched: false,
      });
    }

    const reviewerDisplayName = userData.name || userData.login;
    const reviewerEmail = `${userData.login}@users.noreply.github.com`;
    const commitMessage = `chore(governance): @${userData.login} ${
      action === "assign"
        ? `assigned @${cleanUsername} as ${role}${vertical ? ` (${vertical})` : ""}`
        : `removed @${cleanUsername} from ${role}${vertical ? ` (${vertical})` : ""}`
    }`;

    // Serverless-safe commit with GitHub Token to main
    await writeRolesAndSyncCodeowners(
      roles,
      token,
      { name: reviewerDisplayName, email: reviewerEmail, message: commitMessage },
      rolesSha
    );

    // Automatically manage repository collaborator access
    const activeAdminToken = process.env.GITHUB_ADMIN_TOKEN || token;
    let inviteDispatched = false;

    const isRepoOwner = cleanUsername.toLowerCase() === REPO_OWNER.toLowerCase();
    if (action === "assign" && !isRepoOwner) {
      try {
        const adminOctokit = new Octokit({ auth: activeAdminToken });
        await adminOctokit.repos.addCollaborator({
          owner: REPO_OWNER,
          repo: REPO_NAME,
          username: cleanUsername,
          permission: "push",
        });
        inviteDispatched = true;
      } catch (invErr) {
        console.warn("Could not dispatch repo collaborator invite:", invErr);
      }
    } else if (action === "remove" && !isRepoOwner) {
      // Only revoke repo access when this removal actually took away the user's last club role.
      const hadRole = getUserRoleInfo(cleanUsername, liveRoles).verticals.length > 0 || isTargetSuperadmin;
      const remainingInfo = getUserRoleInfo(cleanUsername, roles);
      const stillSuperadmin = roles.superadmins.some((u) => u.toLowerCase() === cleanUsername.toLowerCase());
      if (hadRole && !stillSuperadmin && remainingInfo.verticals.length === 0) {
        try {
          const adminOctokit = new Octokit({ auth: activeAdminToken });
          await adminOctokit.repos.removeCollaborator({
            owner: REPO_OWNER,
            repo: REPO_NAME,
            username: cleanUsername,
          });
        } catch (remErr) {
          console.warn("Could not remove repo collaborator:", remErr);
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: `${action === "assign" ? "Assigned" : "Removed"} ${role} successfully.${
        inviteDispatched
          ? " Repository collaborator invitation dispatched automatically."
          : action === "assign" && !isRepoOwner
            ? " The GitHub repository invite could not be sent; ask the repo owner to invite this user."
            : ""
      }`,
      roles,
      inviteDispatched,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to update roles";
    const status = (err as { status?: number }).status;
    return NextResponse.json({ error: errorMsg }, { status: status === 409 || status === 503 ? status : 500 });
  }
}
