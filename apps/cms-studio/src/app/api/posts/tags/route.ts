import { NextRequest, NextResponse } from "next/server";
import { getSessionToken } from "@/lib/session";
import { listAllPublishedPostsFromGitHub } from "@/lib/github";
import { buildTagIndex, type TagEntry } from "@/lib/tagSuggestions";
import { TtlCache } from "@/lib/ttlCache";

// Reading every post is slow, and the tags change only when a post is published, so keep one copy for ten minutes.
const cache = new TtlCache<TagEntry[]>(10 * 60 * 1000, 1);

/** GET /api/posts/tags → { tags: TagEntry[] }: the tags published posts already use (read-only, for suggestions). */
export async function GET(request: NextRequest) {
  const token = getSessionToken(request);
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const tags = await cache.get("all", async () => buildTagIndex(await listAllPublishedPostsFromGitHub(token)));
    return NextResponse.json({ tags });
  } catch {
    return NextResponse.json({ tags: [] });
  }
}
