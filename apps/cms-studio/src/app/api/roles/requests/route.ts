import { NextRequest, NextResponse } from "next/server";
import { Octokit } from "@octokit/rest";
import {
  readRoles,
  getLiveClubRoles,
  getLiveUserRoleInfo,
  writeRolesAndSyncCodeowners,
  getLiveClubRolesForWrite,
  cloneRoles,
  getUserRoleInfo,
  canApproveRoleRequest,
  assignRole,
  higherRoleHeldMessage,
  RoleRequest,
  ALL_VERTICAL_SLUGS,
} from "@/lib/roles";
import { getSessionToken } from "@/lib/session";
import { OWNER as REPO_OWNER, REPO as REPO_NAME } from "@/lib/repo";

const LABEL_ROLE_APPLICATION = "role-application";

interface GitHubIssueItem {
  number: number;
  title: string;
  body?: string | null;
  state: string;
  state_reason?: string | null;
  created_at: string;
  user?: {
    login?: string;
    avatar_url?: string;
  } | null;
  closed_by?: {
    login?: string;
  } | null;
}

function parseRoleRequestIssue(issue: GitHubIssueItem): RoleRequest {
  const body = issue.body || "";
  let metadata: {
    username?: string;
    displayName?: string;
    avatarUrl?: string;
    requestedRole?: "member" | "deputy" | "vertical_head";
    vertical?: string;
    note?: string;
  } = {};

  // The Studio writes its own block last (after the free-text note), so the last block is the Studio's.
  const jsonMatch = [...body.matchAll(/```json:metadata\s*([\s\S]*?)\s*```/g)].pop();
  if (jsonMatch) {
    try {
      metadata = JSON.parse(jsonMatch[1]);
    } catch {
      // ignore json parse error
    }
  }

  // Fallback to title parsing: [Role Application] @username for vertical (role)
  const titleMatch = issue.title.match(/\[Role Application\]\s*@?([^\s]+)\s+for\s+([^\s]+)\s*\(([^)]+)\)/i);
  // SECURITY FIX: Strictly bind applicant username to authenticated GitHub issue author
  // Never trust user-mutable JSON metadata in the issue body for identity
  const username = issue.user?.login || (titleMatch ? titleMatch[1] : "unknown");
  const rawVertical = metadata.vertical || (titleMatch ? titleMatch[2] : "ai-ml");
  const vertical = ALL_VERTICAL_SLUGS.includes(rawVertical) ? rawVertical : "ai-ml";
  const rawRole = metadata.requestedRole || (titleMatch ? titleMatch[3].toLowerCase() : "member");
  const requestedRole: "member" | "deputy" | "vertical_head" =
    rawRole === "vertical_head" ? "vertical_head" : rawRole === "deputy" ? "deputy" : "member";

  let status: "pending" | "approved" | "rejected" = "pending";
  if (issue.state === "closed") {
    status = issue.state_reason === "not_planned" ? "rejected" : "approved";
  }

  return {
    id: issue.number.toString(),
    username,
    displayName: metadata.displayName || username,
    avatarUrl: metadata.avatarUrl || issue.user?.avatar_url || "",
    requestedRole,
    vertical,
    note: metadata.note || "",
    createdAt: issue.created_at,
    status,
    reviewedBy: issue.closed_by?.login,
  };
}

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
    const activeToken = process.env.GITHUB_ADMIN_TOKEN || token;
    const octokit = new Octokit({ auth: activeToken });

    let issueRequests: RoleRequest[] = [];
    try {
      // Query recent issues and match either by label or by [Role Application] title prefix
      // (Handles GitHub stripping labels when non-collaborator applicants submit issues)
      const { data: issues } = await octokit.issues.listForRepo({
        owner: REPO_OWNER,
        repo: REPO_NAME,
        state: "all",
        sort: "created",
        direction: "desc",
        per_page: 50,
      });

      const roleIssues = issues.filter((iss) => {
        const hasLabel = iss.labels?.some(
          (lbl) =>
            (typeof lbl === "string" ? lbl : lbl.name)?.toLowerCase() ===
            LABEL_ROLE_APPLICATION.toLowerCase()
        );
        const hasTitlePrefix = iss.title.trim().toLowerCase().startsWith("[role application]");
        return Boolean(hasLabel || hasTitlePrefix);
      });

      issueRequests = roleIssues.map(parseRoleRequestIssue);
    } catch (issueErr) {
      console.warn("Failed to fetch issues for role applications:", issueErr);
    }

    // Also include any legacy requests from roles.json
    const roles = await getLiveClubRoles(false, { token });
    const legacyRequests: RoleRequest[] = roles.pending_requests || [];
    const allRequests: RoleRequest[] = [
      ...issueRequests,
      ...legacyRequests.filter((r) => !issueRequests.some((ir) => ir.id === r.id)),
    ];

    // Filter requests according to review authority:
    const visibleRequests = allRequests.filter((req) => {
      if (roleInfo.role === "superadmin") return true;
      if (req.username.toLowerCase() === userData.login.toLowerCase()) return true;

      const userRoleInVert = roleInfo.rolesByVertical?.[req.vertical];
      if (userRoleInVert === "superadmin") return true;
      if (userRoleInVert === "vertical_head") {
        return req.requestedRole === "member" || req.requestedRole === "deputy";
      }
      if (userRoleInVert === "deputy") {
        return req.requestedRole === "member";
      }
      return false;
    });

    return NextResponse.json({
      requests: visibleRequests,
      roleInfo,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to load requests";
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
    let body: Record<string, any>;
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      body = parsed;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }
    const { vertical, requestedRole, note } = body;
    if (typeof vertical !== "string" || typeof requestedRole !== "string" || (note !== undefined && note !== null && typeof note !== "string")) {
      return NextResponse.json({ error: "vertical, requestedRole and note must be text." }, { status: 400 });
    }

    if (!vertical || !requestedRole) {
      return NextResponse.json(
        { error: "Vertical and requestedRole are required." },
        { status: 400 }
      );
    }

    if (requestedRole === "superadmin") {
      return NextResponse.json(
        { error: "Superadmin role cannot be requested. It is allocated directly by Superadmins." },
        { status: 403 }
      );
    }

    const validRoles = ["member", "deputy", "vertical_head"];
    if (!validRoles.includes(requestedRole)) {
      return NextResponse.json(
        { error: `Invalid requestedRole '${requestedRole}'. Allowed roles: ${validRoles.join(", ")}` },
        { status: 400 }
      );
    }

    if (!ALL_VERTICAL_SLUGS.includes(vertical)) {
      return NextResponse.json(
        { error: `Invalid vertical '${vertical}'. Allowed verticals: ${ALL_VERTICAL_SLUGS.join(", ")}` },
        { status: 400 }
      );
    }

    const activeToken = process.env.GITHUB_ADMIN_TOKEN || token;
    const octokit = new Octokit({ auth: token });
    const adminOctokit = new Octokit({ auth: activeToken });

    // Check if duplicate open issue already exists
    let existingDuplicate = false;
    try {
      const { data: existingIssues } = await adminOctokit.issues.listForRepo({
        owner: REPO_OWNER,
        repo: REPO_NAME,
        state: "open",
        creator: userData.login,
      });

      existingDuplicate = existingIssues.some((iss) => {
        const hasLabel = iss.labels?.some(
          (lbl) =>
            (typeof lbl === "string" ? lbl : lbl.name)?.toLowerCase() ===
            LABEL_ROLE_APPLICATION.toLowerCase()
        );
        const hasTitlePrefix = iss.title.trim().toLowerCase().startsWith("[role application]");
        if (!hasLabel && !hasTitlePrefix) return false;

        const parsed = parseRoleRequestIssue(iss);
        return (
          parsed.username.toLowerCase() === userData.login.toLowerCase() &&
          parsed.vertical === vertical &&
          parsed.requestedRole === requestedRole
        );
      });
    } catch {
      // continue if list fails
    }

    if (existingDuplicate) {
      return NextResponse.json(
        { error: "You already have a pending application for this role and vertical." },
        { status: 400 }
      );
    }

    // A fence in the note could open a second metadata block (or cut the real one short): defuse it.
    const safeNote = typeof note === "string" ? note.replace(/`{3,}/g, "'''").replace(/\s+/g, " ").trim() : "";
    const title = `[Role Application] @${userData.login} for ${vertical} (${requestedRole})`;
    const issueBody = `### SSN Coding Club CMS Role Application

- **Applicant:** @${userData.login}
- **Display Name:** ${userData.name || userData.login}
- **Requested Role:** \`${requestedRole}\`
- **Vertical:** \`${vertical}\`
- **Note:** ${note ? note.replace(/`{3,}/g, "'''").replace(/[\r\n]+/g, " ") : "None provided."}

\`\`\`json:metadata
${JSON.stringify(
  {
    username: userData.login,
    displayName: userData.name || userData.login,
    avatarUrl: userData.avatar_url,
    requestedRole,
    vertical,
    note: safeNote,
  },
  null,
  2
)}
\`\`\`
`;

    const { data: createdIssue } = await octokit.issues.create({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      title,
      labels: [LABEL_ROLE_APPLICATION],
      body: issueBody,
    });

    // Ensure the label is attached using the privileged admin token
    // (since GitHub API silently drops labels if applicant is not yet a repo collaborator)
    if (process.env.GITHUB_ADMIN_TOKEN) {
      try {
        await adminOctokit.issues.addLabels({
          owner: REPO_OWNER,
          repo: REPO_NAME,
          issue_number: createdIssue.number,
          labels: [LABEL_ROLE_APPLICATION],
        });
      } catch (labelErr) {
        console.warn("Could not attach label with admin token:", labelErr);
      }
    }

    const parsedRequest = parseRoleRequestIssue(createdIssue);

    return NextResponse.json({
      success: true,
      message: `Your request to join ${vertical} as ${requestedRole} has been submitted as Application #${createdIssue.number}!`,
      request: parsedRequest,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to submit request";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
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
    const reviewerRoleInfo = await getLiveUserRoleInfo(userData.login, true, token);
    let body: Record<string, any>;
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      body = parsed;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }
    if (Array.isArray(body.decisions)) {
      return await reviewMany({ token, userData, reviewerRole: reviewerRoleInfo.role, decisions: body.decisions });
    }
    const { requestId, action, assignedRole, expectedRole, expectedVertical } = body;
    if (typeof requestId !== "string" && typeof requestId !== "number") {
      return NextResponse.json({ error: "requestId and valid action ('approve' | 'reject') are required." }, { status: 400 });
    }

    if (!requestId || !action || !["approve", "reject"].includes(action)) {
      return NextResponse.json(
        { error: "requestId and valid action ('approve' | 'reject') are required." },
        { status: 400 }
      );
    }

    const octokit = new Octokit({ auth: token });
    const issueNumber = parseInt(String(requestId), 10);
    let targetReq: RoleRequest | null = null;

    if (!isNaN(issueNumber)) {
      try {
        const { data: issue } = await octokit.issues.get({
          owner: REPO_OWNER,
          repo: REPO_NAME,
          issue_number: issueNumber,
        });
        // Only genuine role-application issues can be evaluated here (never PRs or unrelated issues)
        if (issue.pull_request || !/^\[Role Application\]/i.test(issue.title || "")) {
          return NextResponse.json({ error: "This issue is not a role application." }, { status: 400 });
        }
        targetReq = parseRoleRequestIssue(issue);
        // TOCTOU guard: the applicant can edit the issue after the reviewer opened it.
        // The reviewer must confirm the exact role and vertical they saw.
        if (targetReq && (targetReq.requestedRole !== expectedRole || targetReq.vertical !== expectedVertical)) {
          return NextResponse.json(
            { error: "This application changed since you opened it. Refresh and review it again." },
            { status: 409 }
          );
        }
      } catch (err) {
        console.warn("Could not fetch issue:", err);
      }
    }

    const { roles: liveRolesForWrite, sha: rolesSha } = await getLiveClubRolesForWrite(token);
    let roles = cloneRoles(liveRolesForWrite);
    if (!targetReq) {
      targetReq = roles.pending_requests?.find((r) => r.id === requestId) || null;
    }

    if (!targetReq) {
      return NextResponse.json({ error: "Request not found." }, { status: 404 });
    }

    if (targetReq.status !== "pending") {
      return NextResponse.json(
        { error: `Request has already been evaluated (current status: ${targetReq.status}).` },
        { status: 400 }
      );
    }

    // Strictly enforce anti-self-approval: Applicants cannot approve or reject their own role requests
    if (userData.login.toLowerCase() === targetReq.username.toLowerCase()) {
      return NextResponse.json(
        {
          error:
            "Access Denied: Self-approval is strictly forbidden. Applicants cannot evaluate their own role application.",
        },
        { status: 403 }
      );
    }

    // Ensure vertical is valid
    if (!ALL_VERTICAL_SLUGS.includes(targetReq.vertical)) {
      return NextResponse.json(
        { error: `Invalid vertical '${targetReq.vertical}' specified in request.` },
        { status: 400 }
      );
    }

    // Step 1: Reviewer MUST have clearance to evaluate this requested role in this vertical
    const canEvaluate = canApproveRoleRequest(
      userData.login,
      targetReq.requestedRole,
      targetReq.vertical,
      roles
    );

    if (!canEvaluate) {
      return NextResponse.json(
        {
          error: `Access Denied: You do not possess the required hierarchy level to evaluate a '${targetReq.requestedRole}' application in '${targetReq.vertical}'.`,
        },
        { status: 403 }
      );
    }

    const ALLOWED_ASSIGNABLE_ROLES: ("member" | "deputy" | "vertical_head")[] = [
      "member",
      "deputy",
      "vertical_head",
    ];

    if (assignedRole && !ALLOWED_ASSIGNABLE_ROLES.includes(assignedRole)) {
      return NextResponse.json(
        {
          error: `Invalid assignedRole '${assignedRole}'. Allowed roles: ${ALLOWED_ASSIGNABLE_ROLES.join(", ")}`,
        },
        { status: 400 }
      );
    }

    const effectiveRole: "member" | "deputy" | "vertical_head" =
      action === "approve" && assignedRole
        ? assignedRole
        : targetReq.requestedRole;

    // Step 2: If approving, reviewer MUST ALSO have clearance to grant the effective role
    if (action === "approve") {
      const canAssign = canApproveRoleRequest(
        userData.login,
        effectiveRole,
        targetReq.vertical,
        roles
      );

      if (!canAssign) {
        return NextResponse.json(
          {
            error: `Access Denied: You do not possess the required hierarchy level to assign '${effectiveRole}' in '${targetReq.vertical}'.`,
          },
          { status: 403 }
        );
      }
    }

    if (action === "approve") {
      const lowers = higherRoleHeldMessage(roles, targetReq.username, effectiveRole, targetReq.vertical);
      if (lowers) return NextResponse.json({ error: lowers }, { status: 409 });
    }

    let inviteDispatched = false;
    if (action === "approve") {
      roles = assignRole(roles, targetReq.username, effectiveRole, targetReq.vertical);
      if (roles.pending_requests) {
        roles.pending_requests = roles.pending_requests.filter((r) => r.id !== targetReq.id);
      }

      const isRoleAdjusted = effectiveRole !== targetReq.requestedRole;
      const reviewerDisplayName = userData.name || userData.login;
      const reviewerEmail = `${userData.login}@users.noreply.github.com`;
      const commitMessage = `chore(governance): @${userData.login} approved @${targetReq.username} as ${effectiveRole} (${targetReq.vertical})${isRoleAdjusted ? ` [adjusted from ${targetReq.requestedRole}]` : ""}`;

      // Layer 1: Cryptographic Git author attestation with fallback to GITHUB_ADMIN_TOKEN
      await writeRolesAndSyncCodeowners(
        roles,
        token,
        { name: reviewerDisplayName, email: reviewerEmail, message: commitMessage },
        rolesSha
      );

      // Dispatch repository collaborator invitation if admin token is available
      inviteDispatched = false;
      const adminToken = process.env.GITHUB_ADMIN_TOKEN || token;
      try {
        const adminOctokit = new Octokit({ auth: adminToken });
        await adminOctokit.repos.addCollaborator({
          owner: REPO_OWNER,
          repo: REPO_NAME,
          username: targetReq.username,
          permission: "push",
        });
        inviteDispatched = true;
      } catch (invErr) {
        console.warn("Could not dispatch repo collaborator invite:", invErr);
      }

      // Layer 2: Public GitHub Issue Audit Comment
      if (!isNaN(issueNumber)) {
        try {
          const nowIso = new Date().toISOString();
          const auditComment = [
            `🔒 **Official Governance Audit Log**`,
            `• **Applicant:** @${targetReq.username}`,
            `• **Requested Role:** \`${targetReq.requestedRole}\``,
            `• **Assigned Role:** \`${effectiveRole}\`${isRoleAdjusted ? ` *(adjusted from \`${targetReq.requestedRole}\` by reviewer)*` : ""}`,
            `• **Vertical:** \`${targetReq.vertical}\``,
            `• **Approved By:** @${userData.login} (Role: \`${reviewerRoleInfo.role}\`)`,
            `• **Action:** ${
              inviteDispatched
                ? "Repository collaborator invite dispatched automatically via GitHub API."
                : "Role assigned in roles.json hierarchy. The GitHub repository invite could not be sent; the repo owner must invite this user."
            }`,
            `• **Audit Timestamp:** \`${nowIso}\``,
          ].join("\n");

          await octokit.issues.createComment({
            owner: REPO_OWNER,
            repo: REPO_NAME,
            issue_number: issueNumber,
            body: auditComment,
          });
          await octokit.issues.update({
            owner: REPO_OWNER,
            repo: REPO_NAME,
            issue_number: issueNumber,
            state: "closed",
          });
        } catch (closeErr) {
          console.warn("Failed to close issue:", closeErr);
        }
      }
    } else {
      // Reject
      if (roles.pending_requests) {
        const r = roles.pending_requests.find((r) => r.id === targetReq.id);
        if (r) {
          r.status = "rejected";
          r.reviewedBy = userData.login;
          await writeRolesAndSyncCodeowners(roles, token, undefined, rolesSha);
        }
      }

      if (!isNaN(issueNumber)) {
        try {
          const nowIso = new Date().toISOString();
          const rejectComment = [
            `⛔ **Application Rejected**`,
            `• **Applicant:** @${targetReq.username}`,
            `• **Rejected By:** @${userData.login} (Role: \`${reviewerRoleInfo.role}\`)`,
            `• **Timestamp:** \`${nowIso}\``,
          ].join("\n");

          await octokit.issues.createComment({
            owner: REPO_OWNER,
            repo: REPO_NAME,
            issue_number: issueNumber,
            body: rejectComment,
          });
          await octokit.issues.update({
            owner: REPO_OWNER,
            repo: REPO_NAME,
            issue_number: issueNumber,
            state: "closed",
            state_reason: "not_planned",
          });
        } catch (closeErr) {
          console.warn("Failed to close issue:", closeErr);
        }
      }
    }

    return NextResponse.json({
      success: true,
      message:
        action === "approve" && !inviteDispatched
          ? "Request approved and the role is recorded, but the GitHub repository invite could not be sent. Ask the repo owner to invite this user."
          : `Request ${action}d successfully.`,
      roles,
      inviteDispatched,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to review request";
    const status = (err as { status?: number }).status;
    return NextResponse.json({ error: errorMsg }, { status: status === 409 || status === 503 ? status : 500 });
  }
}

type Decision = {
  requestId?: unknown;
  action?: unknown;
  assignedRole?: unknown;
  expectedRole?: unknown;
  expectedVertical?: unknown;
};
export interface DecisionResult {
  requestId: string;
  ok: boolean;
  /** What happened, in plain words. */
  message: string;
  action?: "approve" | "reject";
  invite?: "invited" | "already_collaborator" | "failed";
}
const MAX_DECISIONS = 40;

/**
 * PATCH { decisions: [{ requestId, action, assignedRole?, expectedRole, expectedVertical }] }: review many
 * applications at once. Every decision is checked exactly like a single review; all the approvals go into ONE
 * roles commit (every roles change redeploys the main site). Results are reported per application.
 */
async function reviewMany(p: { token: string; userData: { login: string; name?: string }; reviewerRole: string; decisions: Decision[] }) {
  const { token, userData, decisions } = p;
  if (decisions.length === 0) return NextResponse.json({ error: "Nothing selected." }, { status: 400 });
  if (decisions.length > MAX_DECISIONS) return NextResponse.json({ error: `Review at most ${MAX_DECISIONS} applications at a time.` }, { status: 400 });
  const octokit = new Octokit({ auth: token });
  const { roles: live, sha: rolesSha } = await getLiveClubRolesForWrite(token);
  let roles = cloneRoles(live);
  const results: DecisionResult[] = [];
  const approved: { requestId: string; req: RoleRequest; role: "member" | "deputy" | "vertical_head"; issueNumber: number; adjusted: boolean }[] = [];
  const rejected: { requestId: string; req: RoleRequest; issueNumber: number }[] = [];
  let legacyRejectChanged = false;
  const seenIds = new Set<string>();
  const headApprovedFor = new Set<string>();

  for (const d of decisions) {
    const id = typeof d?.requestId === "string" || typeof d?.requestId === "number" ? String(d.requestId) : "";
    const fail = (message: string) => results.push({ requestId: id || "?", ok: false, message });
    if (!id || (d.action !== "approve" && d.action !== "reject")) {
      fail("Needs an application and a decision.");
      continue;
    }
    if (seenIds.has(id)) {
      fail("Listed twice.");
      continue;
    }
    seenIds.add(id);
    const action = d.action as "approve" | "reject";
    const issueNumber = parseInt(id, 10);
    let req: RoleRequest | null = null;
    if (!isNaN(issueNumber)) {
      try {
        const { data: issue } = await octokit.issues.get({ owner: REPO_OWNER, repo: REPO_NAME, issue_number: issueNumber });
        if (issue.pull_request || !/^\[Role Application\]/i.test(issue.title || "")) {
          fail("This isn't a role application.");
          continue;
        }
        req = parseRoleRequestIssue(issue);
        if (req.requestedRole !== d.expectedRole || req.vertical !== d.expectedVertical) {
          fail("This application changed since you opened it. Refresh and review it again.");
          continue;
        }
      } catch (err) {
        console.warn("Could not fetch issue:", err);
      }
    }
    if (!req) req = roles.pending_requests?.find((r) => r.id === id) || null;
    if (!req) {
      fail("Application not found.");
      continue;
    }
    if (req.status !== "pending") {
      fail(`Already ${req.status}.`);
      continue;
    }
    if (userData.login.toLowerCase() === req.username.toLowerCase()) {
      fail("You can't review your own application.");
      continue;
    }
    if (!ALL_VERTICAL_SLUGS.includes(req.vertical)) {
      fail("Unknown vertical.");
      continue;
    }
    if (!canApproveRoleRequest(userData.login, req.requestedRole, req.vertical, roles)) {
      fail(`You don't have the level to review a ${req.requestedRole.replace("_", " ")} application in this vertical.`);
      continue;
    }
    const target = req;
    if (action === "reject") {
      const legacy = roles.pending_requests?.find((r) => r.id === target.id);
      if (legacy) {
        legacy.status = "rejected";
        legacy.reviewedBy = userData.login;
        legacyRejectChanged = true;
      }
      rejected.push({ requestId: id, req: target, issueNumber });
      continue;
    }
    const assigned = d.assignedRole;
    if (assigned !== undefined && assigned !== null && !["member", "deputy", "vertical_head"].includes(String(assigned))) {
      fail("Unknown role to approve as.");
      continue;
    }
    const effective = (assigned as "member" | "deputy" | "vertical_head" | undefined | null) || target.requestedRole;
    if (!canApproveRoleRequest(userData.login, effective, target.vertical, roles)) {
      fail(`You don't have the level to give ${effective.replace("_", " ")} in this vertical.`);
      continue;
    }
    if (roles.superadmins.some((u) => u.toLowerCase() === target.username.toLowerCase())) {
      fail("Already a Superadmin, who covers every vertical.");
      continue;
    }
    const lowers = higherRoleHeldMessage(roles, target.username, effective, target.vertical);
    if (lowers) {
      fail(lowers);
      continue;
    }
    if (effective === "vertical_head") {
      if (headApprovedFor.has(target.vertical)) {
        fail(`Another Head was already approved for ${target.vertical} in this batch. Only the first is applied; review this one on its own.`);
        continue;
      }
      headApprovedFor.add(target.vertical);
    }
    roles = assignRole(roles, target.username, effective, target.vertical);
    if (roles.pending_requests) roles.pending_requests = roles.pending_requests.filter((r) => r.id !== target.id);
    approved.push({ requestId: id, req: target, role: effective, issueNumber, adjusted: effective !== target.requestedRole });
  }

  // ONE commit for every approval (and any legacy rejection kept in the file).
  const committed = approved.length > 0 || legacyRejectChanged;
  if (committed) {
    await writeRolesAndSyncCodeowners(
      roles,
      token,
      {
        name: userData.name || userData.login,
        email: `${userData.login}@users.noreply.github.com`,
        message: `chore(governance): @${userData.login} approved ${approved.length} ${approved.length === 1 ? "application" : "applications"} in bulk`,
      },
      rolesSha
    );
  }

  const adminToken = process.env.GITHUB_ADMIN_TOKEN || token;
  const inviteFor = new Map<string, DecisionResult["invite"]>();
  for (const a of approved) {
    const login = a.req.username.toLowerCase();
    if (!inviteFor.has(login)) {
      try {
        const res = await new Octokit({ auth: adminToken }).repos.addCollaborator({ owner: REPO_OWNER, repo: REPO_NAME, username: a.req.username, permission: "push" });
        inviteFor.set(login, (res.status as number) === 204 ? "already_collaborator" : "invited");
      } catch (err) {
        console.warn("Could not dispatch repo collaborator invite:", err);
        inviteFor.set(login, "failed");
      }
    }
    results.push({ requestId: a.requestId, ok: true, action: "approve", invite: inviteFor.get(login), message: `@${a.req.username} is now ${a.role.replace("_", " ")} of ${a.req.vertical}.` });
    if (!isNaN(a.issueNumber)) {
      try {
        await octokit.issues.createComment({
          owner: REPO_OWNER,
          repo: REPO_NAME,
          issue_number: a.issueNumber,
          body: [
            "**Official Governance Audit Log**",
            `- **Applicant:** @${a.req.username}`,
            `- **Requested Role:** \`${a.req.requestedRole}\``,
            `- **Assigned Role:** \`${a.role}\`${a.adjusted ? " *(adjusted by reviewer)*" : ""}`,
            `- **Vertical:** \`${a.req.vertical}\``,
            `- **Approved By:** @${userData.login} (Role: \`${p.reviewerRole}\`)`,
            `- **Audit Timestamp:** \`${new Date().toISOString()}\``,
          ].join("\n"),
        });
        await octokit.issues.update({ owner: REPO_OWNER, repo: REPO_NAME, issue_number: a.issueNumber, state: "closed" });
      } catch (closeErr) {
        console.warn("Failed to close issue:", closeErr);
      }
    }
  }
  for (const r of rejected) {
    results.push({ requestId: r.requestId, ok: true, action: "reject", message: `Rejected @${r.req.username}'s application.` });
    if (!isNaN(r.issueNumber)) {
      try {
        await octokit.issues.createComment({
          owner: REPO_OWNER,
          repo: REPO_NAME,
          issue_number: r.issueNumber,
          body: ["**Application Rejected**", `- **Applicant:** @${r.req.username}`, `- **Rejected By:** @${userData.login} (Role: \`${p.reviewerRole}\`)`, `- **Timestamp:** \`${new Date().toISOString()}\``].join("\n"),
        });
        await octokit.issues.update({ owner: REPO_OWNER, repo: REPO_NAME, issue_number: r.issueNumber, state: "closed", state_reason: "not_planned" });
      } catch (closeErr) {
        console.warn("Failed to close issue:", closeErr);
      }
    }
  }

  return NextResponse.json({
    success: true,
    results,
    approvedCount: approved.length,
    rejectedCount: rejected.length,
    failedCount: results.filter((r) => !r.ok).length,
    committed,
    roles,
  });
}
