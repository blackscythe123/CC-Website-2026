import { NextResponse } from "next/server";
import { liveSectionUrl } from "@coding-club/content-render/repo";
import { MAX_LEADERBOARD_BYTES, validateLeaderboard } from "@coding-club/content-schema/sections";

// Latest published leaderboard, read from the public repo and cached for 5 minutes, so leaderboard edits
// show up without redeploying the portal. The page falls back to its built copy if this fails.
export const revalidate = 300;

// The Club's own leaderboard: content/club/leaderboard.json (shown while the Club has the Leaderboard section on).
const SCOPE = "club";

export async function GET() {
  try {
    const res = await fetch(liveSectionUrl(SCOPE, "leaderboard.json"), { next: { revalidate: 300 } });
    if (res.ok) {
      const text = await res.text();
      if (text.length <= MAX_LEADERBOARD_BYTES) {
        const result = validateLeaderboard(JSON.parse(text));
        if (result.ok) return NextResponse.json(result.leaderboard, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
      }
      console.warn(`[leaderboard] ${SCOPE}: the published leaderboard is invalid or too large; showing the built copy.`);
    } else if (res.status !== 404) {
      console.warn(`[leaderboard] ${SCOPE}: GitHub answered ${res.status}; showing the built copy.`);
    }
  } catch (e) {
    console.warn(`[leaderboard] ${SCOPE}: couldn't reach GitHub (${(e as Error).message}); showing the built copy.`);
  }
  return NextResponse.json(null, { status: 404 });
}
