import { NextRequest, NextResponse } from "next/server";
import { getLiveClubRoles, getUserRoleInfo } from "@/lib/roles";
import { listCheckWatchEntries } from "@/lib/github";
import { listSectionRequests } from "@/lib/sections-pipeline";
import { sessionUser } from "@/lib/sections-api";

/**
 * GET /api/posts/checks -> { items: [{ key, pullNumber, kind, vertical, title, mine, ci }] }
 * The user's own open requests and the ones they could publish (articles, learning tracks, sections) with the
 * state of the site checks on each. Read-only and light: the Studio polls it about once a minute while the tab is visible.
 */
export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized. Please log in with GitHub." }, { status: 401 });
  try {
    const roles = await getLiveClubRoles(false, { token: user.token });
    const info = getUserRoleInfo(user.login, roles);
    const canPublish = (vertical: string) => {
      if (info.role === "superadmin") return true;
      const r = info.rolesByVertical?.[vertical];
      return r === "vertical_head" || r === "deputy";
    };
    const [editorial, sections] = await Promise.all([
      listCheckWatchEntries(user.token, user.login, canPublish),
      listSectionRequests(user.token, user.login, roles).catch(() => []),
    ]);
    const items = [
      ...editorial.map((e) => ({ key: `${e.kind}:${e.pullNumber}`, ...e })),
      ...sections.map((s) => ({
        key: `section:${s.pullNumber}`,
        pullNumber: s.pullNumber,
        kind: "section" as const,
        vertical: /^section\/([a-z0-9-]+)\//.exec(s.branch)?.[1] || "",
        title: s.title,
        mine: s.author.toLowerCase() === user.login.toLowerCase(),
        ci: s.ci,
      })),
    ];
    return NextResponse.json({ items });
  } catch (e) {
    console.error("Checks watch error:", e);
    return NextResponse.json({ error: "Couldn't read the site checks from GitHub." }, { status: 502 });
  }
}
