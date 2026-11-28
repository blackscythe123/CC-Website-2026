import { NextRequest, NextResponse } from "next/server";
import type { SectionType } from "@coding-club/content-schema/sections";
import { readSectionFromMain } from "@/lib/sections-pipeline";
import { errorStatus, sessionUser } from "@/lib/sections-api";

/** GET /api/sections/content?scope=<v|club>&type=<type|sections>&team=<team> → published content (public files). */
export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized. Please log in with GitHub." }, { status: 401 });
  const q = request.nextUrl.searchParams;
  const scope = q.get("scope") || "";
  const type = q.get("type") || "";
  const team = q.get("team") || undefined;
  if (!/^[a-z0-9-]+$/.test(scope) || !/^[a-z-]+$/.test(type)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  try {
    const data = await readSectionFromMain(user.token, type === "sections" ? { scope, type: "sections" } : { scope, type: type as SectionType, team });
    return NextResponse.json({ data });
  } catch (e) {
    const status = errorStatus(e);
    return NextResponse.json({ error: status >= 500 ? "Couldn't load this section from GitHub." : (e as Error).message }, { status });
  }
}
