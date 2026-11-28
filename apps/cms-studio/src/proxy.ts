import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, isSameOriginJsonRequest } from "@/lib/session";

/**
 * Runs before every API route. A state-changing request that relies on the session cookie must come from the
 * Studio itself as JSON (CSRF guard). getSessionToken enforces the same rule; doing it here too gives the caller
 * a clear 403 instead of each route's generic 401 "please log in".
 */
export function proxy(request: NextRequest) {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  // Sign-out is a body-less POST; the logout route checks Origin / Sec-Fetch-Site itself (and only clears a cookie).
  if (request.nextUrl.pathname === "/api/auth/logout") return;
  if (request.headers.get("authorization")?.startsWith("Bearer ")) return; // not sent by browsers on their own
  if (!request.cookies.has(COOKIE_NAME)) return; // nothing to forge; the route answers 401
  if (isSameOriginJsonRequest(request)) return;
  return NextResponse.json(
    { error: "This request came from another site, so it was refused. Use CMS Studio directly." },
    { status: 403 }
  );
}

export const config = { matcher: "/api/:path*" };
