import { NextRequest, NextResponse } from "next/server";
import { getLiveClubRoles, getUserRoleInfo } from "@/lib/roles";
import { listCheckWatchEntries, listOpenPulls } from "@/lib/github";
import { checksCache } from "@/lib/checksCache";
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
    const key = user.login.toLowerCase();
    const items = await checksCache.get(key, () => load(user.token, user.login));
    return NextResponse.json({ items });
  } catch (e) {
    console.error("Checks watch error:", e);
    return NextResponse.json({ error: "Couldn't read the site checks from GitHub." }, { status: 502 });
  }
}

async function load(token: string, login: string): Promise<unknown[]> {
  const roles = await getLiveClubRoles(false, { token });
  const info = getUserRoleInfo(login, roles);
  const canPublish = (vertical: string) => {
    if (info.role === "superadmin") return true;
    const r = info.rolesByVertical?.[vertical];
    return r === "vertical_head" || r === "deputy";
  };
  // ONE list of open pull requests serves the article, track and section watchers.
  const pulls = await listOpenPulls(token);
  const [editorial, sections] = await Promise.all([
    listCheckWatchEntries(token, login, canPublish, pulls),
    listSectionRequests(token, login, roles, pulls).catch(() => []),
  ]);
  return [
    ...editorial.map((e) => ({ key: `${e.kind}:${e.pullNumber}`, ...e })),
    ...sections.map((s) => ({
      key: `section:${s.pullNumber}`,
      pullNumber: s.pullNumber,
      kind: "section" as const,
      vertical: /^section\/([a-z0-9-]+)\//.exec(s.branch)?.[1] || "",
      title: s.title,
      mine: s.author.toLowerCase() === login.toLowerCase(),
      ci: s.ci,
    })),
  ];
}
