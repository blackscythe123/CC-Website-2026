import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { Octokit } from "@octokit/rest";
import { getSessionToken } from "@/lib/session";
import { createRateLimiter } from "@/lib/rateLimit";
import { lookupProfiles, parseLookupLogins } from "@/lib/peopleLookup";

// Real names for a batch of logins, read from public GitHub profiles with the caller's own token.
const limiter = createRateLimiter(60, 60 * 1000);

export async function POST(request: NextRequest) {
  const token = getSessionToken(request);
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const key = createHash("sha256").update(token).digest("hex");
  if (!limiter.check(key)) return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });

  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    // an empty or broken body is treated as "no logins"
  }
  const logins = parseLookupLogins(body);
  if (logins.length === 0) return NextResponse.json({ people: {} });

  const octokit = new Octokit({ auth: token });
  const people = await lookupProfiles(
    logins,
    async (login) => {
      try {
        const { data } = await octokit.users.getByUsername({ username: login });
        return { name: data.name, avatar_url: data.avatar_url };
      } catch (err) {
        if ((err as { status?: number }).status === 404) return "not_found";
        throw err;
      }
    },
    key
  );
  return NextResponse.json({ people });
}
