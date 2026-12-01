import { NextRequest, NextResponse } from "next/server";
import { createDraftAndPullRequest, getOctokit, getPRDetails, placementProblemOnSubmit } from "@/lib/github";
import { parsePlacement } from "@coding-club/content-schema/tracks";
import { getUserRoleInfo, getLiveClubRoles } from "@/lib/roles";
import { getSessionToken } from "@/lib/session";
import { OWNER, FULL_NAME, MAIN_BRANCH } from "@/lib/repo";
import { slugFromTitle } from "@/lib/submitChecklist";

export async function POST(request: NextRequest) {
  const token = getSessionToken(request);

  if (!token) {
    return NextResponse.json({ error: "Unauthorized. Please log in with GitHub." }, { status: 401 });
  }

  try {
    // 1. Verify user identity
    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": "coding-club-cms-studio",
      },
    });

    if (!userRes.ok) {
      return NextResponse.json({ error: "Invalid GitHub token." }, { status: 401 });
    }

    const userData = await userRes.json();
    const roleInfo = getUserRoleInfo(userData.login, await getLiveClubRoles(true, { token }));

    // Strictly enforce repository collaborator permission (Internal Tool)
    const repoRes = await fetch(`https://api.github.com/repos/${FULL_NAME}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": "coding-club-cms-studio",
      },
    });

    if (repoRes.ok) {
      const repoData = await repoRes.json();
      if (!repoData.permissions?.push && !repoData.permissions?.admin) {
        return NextResponse.json(
          {
            error:
              `Access Denied: SSN Coding Club Studio is an internal tool. You are not a collaborator on '${FULL_NAME}'. Please ask @${OWNER} for repo collaborator access first.`,
          },
          { status: 403 }
        );
      }
    } else {
      return NextResponse.json(
        {
          error:
            `Access Denied: You do not have collaborator access to '${FULL_NAME}'. Please ask @${OWNER} for repo collaborator access first.`,
        },
        { status: 403 }
      );
    }

    let body: Record<string, any>;
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      body = parsed;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }
    const {
      vertical,
      slug,
      title,
      summary,
      coverImage,
      tags,
      markdownBody,
      pendingImages,
      pullNumber,
      existingBranch,
      placement,
      editPublished,
      expectedHeadSha,
    } = body;

    if (typeof title !== "string" || typeof vertical !== "string" || typeof markdownBody !== "string") {
      return NextResponse.json({ error: "Vertical, title and article body must be text." }, { status: 400 });
    }

    if (!vertical || !title || !markdownBody) {
      return NextResponse.json(
        { error: "Vertical, title, and article body are required." },
        { status: 400 }
      );
    }

    if (title.trim().length < 3) {
      return NextResponse.json(
        { error: "Article title must be at least 3 characters." },
        { status: 400 }
      );
    }

    const ALLOWED_VERTICALS = [
      "ai-ml",
      "ar-vr-game-dev",
      "competitive-programming",
      "cybersecurity",
      "ssnhacks",
      "design-ui-ux",
      "full-stack",
      "open-source",
      "club",
    ];

    if (!ALLOWED_VERTICALS.includes(vertical)) {
      return NextResponse.json(
        { error: `Invalid vertical '${vertical}'. Allowed verticals are: ${ALLOWED_VERTICALS.join(", ")}` },
        { status: 400 }
      );
    }

    if (existingBranch && !/^(?:draft|cms)\/[a-z0-9_-]+\/[a-z0-9-]+$/.test(existingBranch)) {
      return NextResponse.json(
        { error: "Invalid branch format. Path traversal characters in branch names are strictly forbidden." },
        { status: 400 }
      );
    }

    if (editPublished !== undefined && typeof editPublished !== "boolean") {
      return NextResponse.json({ error: "editPublished must be true or false." }, { status: 400 });
    }
    if (editPublished && pullNumber) {
      return NextResponse.json({ error: "An edit of a published article starts a new request; it can't be combined with pullNumber." }, { status: 400 });
    }
    if (pullNumber && (typeof expectedHeadSha !== "string" || !/^[0-9a-f]{40}$/.test(expectedHeadSha))) {
      return NextResponse.json({ error: "Reopen the request before saving a revision (missing version)." }, { status: 400 });
    }

    // Anti-IDOR: a branch may only be reused through a verified PR; never trust a bare client branch name
    if (existingBranch && !pullNumber) {
      return NextResponse.json(
        { error: "existingBranch can only be used together with the pullNumber of your own open PR." },
        { status: 400 }
      );
    }

    let verifiedPullNumber: number | undefined = undefined;
    let verifiedBranch: string | undefined = undefined;
    if (pullNumber) {
      const parsedPull = parseInt(String(pullNumber), 10);
      if (isNaN(parsedPull) || parsedPull <= 0) {
        return NextResponse.json({ error: "Invalid pullNumber format." }, { status: 400 });
      }

      // Anti-IDOR: verify that the PR actually belongs to the authenticated user (or superadmin)
      try {
        const prDetails = await getPRDetails(token, parsedPull);
        const prAuthor = prDetails.user?.login?.toLowerCase();
        // The PR's author, a Superadmin, or the Head of this vertical (full control there) may revise it.
        if (prAuthor !== userData.login.toLowerCase() && roleInfo.role !== "superadmin" && roleInfo.rolesByVertical?.[vertical] !== "vertical_head") {
          return NextResponse.json(
            { error: "Access Denied: You cannot submit revisions to a request opened by another author." },
            { status: 403 }
          );
        }

        if (existingBranch && existingBranch !== prDetails.head.ref) {
          return NextResponse.json(
            {
              error: `Branch mismatch: specified branch '${existingBranch}' does not match PR branch '${prDetails.head.ref}'.`,
            },
            { status: 400 }
          );
        }
        if (prDetails.state !== "open") {
          return NextResponse.json({ error: `Request #${parsedPull} is not open.` }, { status: 400 });
        }
        // Revisions may only ever write to a CMS draft branch in this repository, on a PR into main.
        // (A PR's head can be any branch, including `main` itself via a fork, so never trust it blindly.)
        if (
          prDetails.base.ref !== MAIN_BRANCH ||
          prDetails.head.repo?.full_name !== prDetails.base.repo?.full_name ||
          !/^(?:draft|cms)\/[a-z0-9_-]+\/[a-z0-9-]+$/.test(prDetails.head.ref) ||
          !prDetails.head.ref.startsWith(`draft/${vertical}/`) && !prDetails.head.ref.startsWith(`cms/${vertical}/`)
        ) {
          return NextResponse.json(
            { error: `Request #${parsedPull} is not a CMS draft for '${vertical}', so it can't be revised here.` },
            { status: 400 }
          );
        }
        verifiedPullNumber = parsedPull;
        verifiedBranch = prDetails.head.ref;
      } catch (prErr: unknown) {
        const errorMsg = prErr instanceof Error ? prErr.message : "Failed to verify Pull Request ownership";
        return NextResponse.json({ error: `Invalid request #${parsedPull}: ${errorMsg}` }, { status: 404 });
      }
    }

    // Role check for club-wide announcements
    if (vertical === "club" && roleInfo.role !== "superadmin") {
      return NextResponse.json(
        { error: "Only Superadmins can publish Club Announcements." },
        { status: 403 }
      );
    }

    // Role check for vertical heads and deputies
    if (
      (roleInfo.role === "vertical_head" || roleInfo.role === "deputy") &&
      !roleInfo.verticals.includes(vertical)
    ) {
      return NextResponse.json(
        {
          error: `As a ${
            roleInfo.role === "vertical_head" ? "Vertical Head" : "Deputy"
          }, you are authorized to draft articles for: ${roleInfo.verticals.join(", ")}`,
        },
        { status: 403 }
      );
    }

    // Role check for members
    if (roleInfo.role === "member") {
      if (!roleInfo.verticals || roleInfo.verticals.length === 0) {
        return NextResponse.json(
          {
            error:
              "You have not been assigned to any technical vertical yet. Please request a role assignment in Governance & Roles before submitting articles.",
          },
          { status: 403 }
        );
      }
      if (!roleInfo.verticals.includes(vertical)) {
        return NextResponse.json(
          {
            error: `As a Member, you are only authorized to draft articles for: ${roleInfo.verticals.join(", ")}`,
          },
          { status: 403 }
        );
      }
    }

    // Same rule as the editor's checklist (one source), so both agree and CI's kebab-case check always passes.
    const cleanSlug = slugFromTitle(slug || title || "");

    if (!cleanSlug || cleanSlug.length < 2) {
      return NextResponse.json(
        { error: "Invalid article slug or title. Only alphanumeric characters and hyphens are permitted." },
        { status: 400 }
      );
    }

    // 1-to-1 Vertical to Portal Mapping (Zero Contradiction Architecture)
    const VERTICAL_PORTAL_MAP: Record<string, string> = {
      "ai-ml": "ai-ml-portal",
      "ar-vr-game-dev": "ar-vr-portal",
      "competitive-programming": "cp-portal",
      "cybersecurity": "cybersecurity-portal",
      "ssnhacks": "ssnhacks-portal",
      "design-ui-ux": "design-portal",
      "full-stack": "full-stack-portal",
      "open-source": "oss-portal",
      "club": "main-portal",
    };

    const assignedPortal = VERTICAL_PORTAL_MAP[vertical] || "main-portal";

    // Learning-track placement: undefined = keep what the PR has, null = none, object = checked against main.
    if (placement !== undefined) {
      const problem = await placementProblemOnSubmit(getOctokit(token), vertical, placement);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }

    // Create or update branch & PR on GitHub (never direct merge!)
    const result = await createDraftAndPullRequest({
      token,
      authorUsername: userData.login,
      authorDisplayName: userData.name || userData.login,
      vertical,
      slug: cleanSlug,
      title,
      summary: summary || "",
      coverImage: coverImage || "",
      targetPortals: Array.from(new Set([assignedPortal, "main-portal"])),
      tags: Array.isArray(tags) ? tags : [],
      markdownBody,
      pendingImages: Array.isArray(pendingImages) ? pendingImages : [],
      pullNumber: verifiedPullNumber,
      existingBranch: verifiedBranch,
      placement: placement === undefined ? undefined : placement === null ? null : parsePlacement(placement),
      editPublished: editPublished === true,
      expectedHeadSha: pullNumber ? expectedHeadSha : undefined,
    });

    return NextResponse.json({
      success: true,
      message: verifiedPullNumber
        ? `Revisions sent to request #${verifiedPullNumber}.`
        : `Post submitted for review as request #${result.pullNumber}.`,
      ...result,
    });
  } catch (err: unknown) {
    console.error("Draft error:", err);
    const errorMsg = err instanceof Error ? err.message : "Failed to create draft";
    const status = (err as { status?: number }).status;
    return NextResponse.json({ error: errorMsg }, { status: status && status >= 400 && status < 500 ? status : 500 });
  }
}
