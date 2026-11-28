import { NextRequest, NextResponse } from "next/server";
import { publishSectionRequest } from "@/lib/sections-pipeline";
import { sessionUser } from "@/lib/sections-api";

/** POST /api/sections/publish { pullNumber, expectedHeadSha } → publishes after every check (see the pipeline). */
export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized. Please log in with GitHub." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const pullNumber = Number(body?.pullNumber);
  if (!Number.isInteger(pullNumber) || pullNumber <= 0 || typeof body?.expectedHeadSha !== "string") {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  try {
    const r = await publishSectionRequest({ token: user.token, login: user.login, pullNumber, expectedHeadSha: body.expectedHeadSha });
    return NextResponse.json(r.status === 200 ? { message: r.message } : { error: r.message, ...(r.code ? { code: r.code } : {}) }, { status: r.status });
  } catch (e) {
    console.error("Section publish error:", e);
    return NextResponse.json({ error: "Couldn't publish this change. Try again." }, { status: 502 });
  }
}
