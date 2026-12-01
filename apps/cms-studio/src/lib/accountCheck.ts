// "Does this GitHub account exist?" for the Add fields: one rule for what is typed, what the server's answer
// means and when Add may be pressed, shared by Team & roles and the Sections access panels.

export const ACCOUNT_CHECK_DEBOUNCE_MS = 400;
export const NO_ACCOUNT_MESSAGE = "No GitHub account with that username";

export interface FoundAccount {
  login: string;
  name: string;
  avatar_url: string;
  bio?: string;
}

export type AccountCheck =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "found"; user: FoundAccount }
  | { state: "missing" }
  | { state: "error"; message: string };

/** What was typed, as a login to look up ("" when it can't be one yet). */
export function typedLogin(raw: string): string {
  const v = raw.trim().replace(/^@/, "");
  return v.length >= 2 && /^[A-Za-z0-9_-]+$/.test(v) ? v : "";
}

/** Reads the check-user answer. A rate limit or an outage is an error, never "no such account". */
export function interpretCheck(res: { ok: boolean; status: number; data: Record<string, unknown> }): AccountCheck {
  if (res.ok && res.data.exists === true && res.data.user) return { state: "found", user: res.data.user as FoundAccount };
  if (res.ok) return { state: "missing" };
  const message = typeof res.data.error === "string" && res.data.error ? res.data.error : "Couldn't check that username. Try again shortly.";
  return { state: "error", message };
}

/** Add is allowed only for an account that was found for exactly what is typed now. */
export function canAdd(check: AccountCheck, typed: string, foundFor: string | undefined): boolean {
  return check.state === "found" && typed !== "" && foundFor?.toLowerCase() === typed.toLowerCase();
}
