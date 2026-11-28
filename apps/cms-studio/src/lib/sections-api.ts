import type { NextRequest } from "next/server";
import { getSessionToken } from "./session";

/** The signed-in GitHub user for a route, or null. */
export async function sessionUser(request: NextRequest): Promise<{ token: string; login: string; name: string } | null> {
  const token = getSessionToken(request);
  if (!token) return null;
  const res = await fetch("https://api.github.com/user", { headers: { Authorization: `Bearer ${token}`, "User-Agent": "coding-club-cms-studio" } });
  if (!res.ok) return null;
  const u = await res.json();
  return typeof u?.login === "string" ? { token, login: u.login, name: u.name || u.login } : null;
}

export const errorStatus = (e: unknown) => {
  const s = (e as { status?: number }).status;
  return s && s >= 400 && s < 600 ? s : 500;
};
