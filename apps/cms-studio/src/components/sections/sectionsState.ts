import { CLUB_SECTION_TYPES } from "@coding-club/content-schema/sections";

/** The draft access list differs from what is saved (order and letter case don't matter). */
export function accessChanged(saved: Record<string, string[]>, draft: Record<string, string[]>): boolean {
  const norm = (m: Record<string, string[]>) =>
    JSON.stringify(
      Object.keys(m)
        .filter((k) => m[k]?.length)
        .sort()
        .map((k) => [k, [...m[k]].map((x) => x.toLowerCase()).sort()])
    );
  return norm(saved) !== norm(draft);
}


/** The vertical to show: the one in the address (?scope=…) if the user may edit it, else the first allowed one. */
export function scopeFromSearch(search: string, allowed: string[]): string {
  const wanted = new URLSearchParams(search).get("scope") || "";
  return allowed.includes(wanted) ? wanted : allowed[0] ?? "";
}

/**
 * The access list to show. Right after a save the server's re-read of roles.json can lag a few seconds behind
 * GitHub, so the list the save itself returned wins until the re-read matches it.
 */
export function shownAccess(fromServer: Record<string, string[]>, confirmed: Record<string, string[]> | null): Record<string, string[]> {
  if (!confirmed) return fromServer;
  return accessChanged(fromServer, confirmed) ? confirmed : fromServer;
}

// ---- Shared rules for the Sections screen (owner, 2026-11-29: consistent, no silent loss, no duplicate requests) ----

/** Plain-language reasons a publish can't go ahead right now (stable codes from POST /api/sections/publish). */
export type PublishCode = "ci-waiting" | "ci-failed" | "stale" | "changed-outside" | "closed";

/** The site-check state a check message from GitHub describes (the same wording the request list uses). */
export function ciStateFromMessage(message: string | null): "ready" | "waiting" | "failed" {
  if (message === null) return "ready";
  return /failed|cancelled/.test(message) ? "failed" : "waiting";
}

/** Only these requests keep the list auto-refreshing; stop as soon as none is waiting for checks. */
export function shouldAutoRefresh(requests: { ci: "ready" | "waiting" | "failed" }[]): boolean {
  return requests.some((r) => r.ci === "waiting");
}
export const REQUESTS_AUTO_REFRESH_MS = 20_000;

/** After Publish, GitHub and the site lag behind; re-read the lists again after these delays (ms). */
export const PUBLISH_REREAD_DELAYS_MS = [4000, 12000] as const;
export const PUBLISHED_NOTICE = "Published. The site and this list can take a minute to update.";

/** Is there an open request that changes this vertical's list of shown sections? */
export function hasOpenConfigRequest(requests: { check: { ok: boolean; kind?: string; scope?: string } }[], scope: string): boolean {
  return requests.some((r) => r.check.ok && r.check.kind === "config" && r.check.scope === scope);
}

/** What the "shown on the portal" save button does: disabled and why. */
export function configSaveState(o: { changed: boolean; requestOpen: boolean; settling: boolean }): {
  disabled: boolean;
  dirty: boolean;
  hint: string | null;
} {
  if (o.requestOpen) return { disabled: true, dirty: false, hint: "Saved as a request. Publish it above." };
  if (o.settling) return { disabled: true, dirty: false, hint: "Updating after publish..." };
  return { disabled: !o.changed, dirty: o.changed, hint: o.changed ? "Unsaved changes" : null };
}

/** Which unsaved work a switch would throw away. Changing section type or team only loses an open editor. */
export function switchLosesWork(
  kind: "scope" | "type" | "team" | "cancel",
  dirty: { editor: boolean; config: boolean; access: boolean }
): boolean {
  if (kind === "scope") return dirty.editor || dirty.config || dirty.access;
  return dirty.editor;
}

/**
 * The draft after fresh data arrives. Another vertical, or an untouched draft, follows the data;
 * a draft with unsaved edits is kept (a late re-read must not wipe it).
 */
export function nextDraft(o: {
  draft: Record<string, string[]>;
  previousSaved: Record<string, string[]>;
  saved: Record<string, string[]>;
  sameVertical: boolean;
}): Record<string, string[]> {
  if (!o.sameVertical) return o.saved;
  return accessChanged(o.previousSaved, o.draft) ? o.draft : o.saved;
}

/** Club sections a Superadmin can give access to, one by one: every club section except People (it has its own rules). */
export function clubAccessTypes(): string[] {
  return CLUB_SECTION_TYPES.filter((t) => t !== "people");
}

/** The staged club access differs from what is saved (order, letter case and empty lists do not matter). */
export const clubAccessChanged = accessChanged;

/** PR Heads as one list (order and letter case don't matter). */
export function prHeadsChanged(saved: string[], draft: string[]): boolean {
  return accessChanged({ h: saved }, { h: draft });
}

export const GITHUB_LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/** Add a login to a staged list; returns the new list, or a reason it can't be added. */
export function stageLogin(list: string[], raw: string): { list: string[]; problem: string | null } {
  const login = raw.replace(/^@/, "").trim();
  if (!GITHUB_LOGIN_RE.test(login)) return { list, problem: "That doesn't look like a GitHub username." };
  if (list.some((x) => x.toLowerCase() === login.toLowerCase())) return { list, problem: `@${login} is already in the list.` };
  return { list: [...list, login], problem: null };
}

/** Capitalise the first letter of an error line shown to students. */
export function sentence(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

/** Why a chosen picture can't be used (plain words), or null when it is fine. */
export function imageProblem(name: string, size: number): string | null {
  if (!/\.(png|jpe?g|webp|gif)$/i.test(name)) return "That file isn't a picture we can use. Pick a JPG, PNG, WebP or GIF.";
  if (size > MAX_IMAGE_BYTES) return "That picture is bigger than 3 MB. Pick a smaller one.";
  return null;
}

/** The address value for the section type / team: only values the user may use, else the first allowed one. */
export function choiceFromSearch(search: string, key: string, allowed: readonly string[]): string {
  const wanted = new URLSearchParams(search).get(key) || "";
  return allowed.includes(wanted) ? wanted : allowed[0] ?? "";
}

/** What decides whether the list is re-read (and the open editor closed): scope, type and team only. */
export function contentKey(scope: string, type: string, team: string, needsTeam: boolean): string | null {
  if (!scope || !type || (needsTeam && !team)) return null;
  return `${scope}/${type}/${needsTeam ? team : ""}`;
}

/**
 * May the address be rewritten from the screen's state yet? Not until scope, type and (for People) team have
 * all been resolved from the address, or a refresh at ?scope=club&type=people&team=X would lose `team` first.
 */
export function addressReadyToSync(scope: string, type: string, team: string, needsTeam: boolean): boolean {
  return !!scope && !!type && (!needsTeam || !!team);
}
