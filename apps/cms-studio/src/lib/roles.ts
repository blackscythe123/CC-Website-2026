import fs from "fs";
import path from "path";
import { Octokit } from "@octokit/rest";
import { VERTICAL_SECTION_TYPES } from "@coding-club/content-schema/sections";
import { CLUB_GRANTABLE_SECTION_TYPES, GRANTABLE_SECTION_TYPES } from "./sections-auth";
import { OWNER, REPO, MAIN_BRANCH, FULL_NAME } from "@/lib/repo";

export interface RoleRequest {
  id: string;
  username: string;
  displayName?: string;
  avatarUrl?: string;
  requestedRole: "member" | "deputy" | "vertical_head";
  vertical: string;
  note?: string;
  createdAt: string;
  status: "pending" | "approved" | "rejected";
  reviewedBy?: string;
}

export interface ClubRoles {
  superadmins: string[];
  vertical_heads: Record<string, string[]>;
  deputies: Record<string, string[]>;
  members: Record<string, string[]>;
  pending_requests?: RoleRequest[];
  /** Per-vertical, per-section edit grants given by the Head/Superadmin (docs/designs/vertical-sections.md). */
  section_editors?: Record<string, Record<string, string[]>>;
  /** PR Heads: may edit every People entry on the main site. Assigned by Superadmins. */
  pr_heads?: string[];
  /** Office Bearers: edit every club section except People and switch club sections on/off. Appointed by Superadmins only. */
  office_bearers?: string[];
  /** Club section grants given by a Superadmin: { <club section type>: [logins] }. No vertical membership needed. */
  club_section_editors?: Record<string, string[]>;
}

export type UserRoleType = "superadmin" | "vertical_head" | "deputy" | "member";

export interface UserRoleInfo {
  username: string;
  role: UserRoleType;
  verticals: string[];
  rolesByVertical?: Record<string, UserRoleType>;
}

const ROLES_FILE_PATH = path.resolve(process.cwd(), "../../content/club/roles.json");
const ALT_ROLES_FILE_PATH = path.resolve(process.cwd(), "content/club/roles.json");
const CODEOWNERS_PATH = path.resolve(process.cwd(), "../../.github/CODEOWNERS");
const ALT_CODEOWNERS_PATH = path.resolve(process.cwd(), ".github/CODEOWNERS");

export const ALL_VERTICAL_SLUGS = [
  "ai-ml",
  "ar-vr-game-dev",
  "competitive-programming",
  "cybersecurity",
  "ssnhacks",
  "design-ui-ux",
  "full-stack",
  "open-source",
];

export const GITHUB_USERNAME_REGEX = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;

function getRolesFilePath(): string {
  if (fs.existsSync(ROLES_FILE_PATH)) return ROLES_FILE_PATH;
  if (fs.existsSync(ALT_ROLES_FILE_PATH)) return ALT_ROLES_FILE_PATH;
  return ROLES_FILE_PATH;
}

function getCodeownersPath(): string {
  if (fs.existsSync(CODEOWNERS_PATH)) return CODEOWNERS_PATH;
  if (fs.existsSync(ALT_CODEOWNERS_PATH)) return ALT_CODEOWNERS_PATH;
  return CODEOWNERS_PATH;
}

let inMemoryRoles: ClubRoles | null = null;
let lastRolesFetchTime = 0;
const CACHE_TTL_MS = 5000; // 5-second short cache to prevent GitHub rate limits while staying real-time
/** How long the last good in-memory roles may be served when GitHub can't be reached; then fail instead of guessing. */
export const MAX_STALE_ROLES_MS = 10 * 60 * 1000;

export function getCachedRoles(): ClubRoles | null {
  return inMemoryRoles;
}

export function setCachedRoles(roles: ClubRoles) {
  inMemoryRoles = roles;
  lastRolesFetchTime = Date.now();
}

export function normalizeClubRoles(raw: any): ClubRoles {
  const initVerticalMap = () =>
    ALL_VERTICAL_SLUGS.reduce((acc, v) => ({ ...acc, [v]: [] }), {} as Record<string, string[]>);

  return {
    superadmins: Array.isArray(raw?.superadmins) ? raw.superadmins : ["blackscythe123"],
    vertical_heads: { ...initVerticalMap(), ...(raw?.vertical_heads || {}) },
    deputies: { ...initVerticalMap(), ...(raw?.deputies || {}) },
    members: { ...initVerticalMap(), ...(raw?.members || {}) },
    pending_requests: Array.isArray(raw?.pending_requests) ? raw.pending_requests : [],
    section_editors: normalizeSectionEditors(raw?.section_editors),
    pr_heads: uniqueLogins(raw?.pr_heads),
    office_bearers: uniqueLogins(raw?.office_bearers),
    club_section_editors: normalizeClubGrants(raw?.club_section_editors),
  };
}

/** Valid GitHub logins, de-duplicated case-insensitively (first spelling kept). */
function uniqueLogins(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of list) {
    if (typeof v !== "string" || !GITHUB_USERNAME_REGEX.test(v) || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    out.push(v);
  }
  return out;
}

/**
 * Section access only means something for a current Member or Deputy of that vertical. Run on every roles
 * write, so removing someone (or moving them to another vertical) also removes their section access and it
 * can't silently come back if they rejoin.
 */
export function pruneSectionEditors(roles: ClubRoles): ClubRoles {
  const keep: Record<string, Record<string, string[]>> = {};
  for (const [v, types] of Object.entries(roles.section_editors || {})) {
    const inV = new Set([...(roles.deputies?.[v] || []), ...(roles.members?.[v] || [])].map((u) => u.toLowerCase()));
    for (const [t, logins] of Object.entries(types)) {
      const list = logins.filter((l) => inV.has(l.toLowerCase()));
      if (list.length) (keep[v] ??= {})[t] = list;
    }
  }
  return { ...roles, section_editors: keep };
}

/** Only known verticals and section types survive; empty lists are dropped. */
export function normalizeSectionEditors(raw: unknown): Record<string, Record<string, string[]>> {
  const out: Record<string, Record<string, string[]>> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [v, types] of Object.entries(raw as Record<string, unknown>)) {
    if (!ALL_VERTICAL_SLUGS.includes(v) || !types || typeof types !== "object") continue;
    for (const [t, logins] of Object.entries(types as Record<string, unknown>)) {
      if (!(GRANTABLE_SECTION_TYPES as readonly string[]).includes(t)) continue;
      const list = uniqueLogins(logins);
      if (list.length) (out[v] ??= {})[t] = list;
    }
  }
  return out;
}

/** Only real club section types survive (never "people"); empty lists are dropped. */
export function normalizeClubGrants(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [t, logins] of Object.entries(raw as Record<string, unknown>)) {
    if (!(CLUB_GRANTABLE_SECTION_TYPES as readonly string[]).includes(t)) continue;
    const list = uniqueLogins(logins);
    if (list.length) out[t] = list;
  }
  return out;
}

/** Thrown when the live roles file can't be read and a stale copy must not be used. */
export class RolesUnavailableError extends Error {
  status = 503;
}
/** Thrown when roles.json changed on main between our read and our write. */
export class RolesConflictError extends Error {
  status = 409;
}

const ROLES_CONTENTS_URL =
  `https://api.github.com/repos/${FULL_NAME}/contents/content/club/roles.json?ref=${MAIN_BRANCH}`;

/**
 * Live read of roles.json on main via the Contents API, returning the blob sha too.
 * Auth order: server PAT, then the signed-in user's own token (5,000 req/h), then anonymous
 * (60 req/h per IP, which is what made the People page show stale roles).
 */
async function fetchLiveRoles(userToken?: string): Promise<{ roles: ClubRoles; sha: string } | null> {
  const pat = process.env.GITHUB_ADMIN_TOKEN || process.env.GITHUB_PAT || process.env.GITHUB_TOKEN;
  const tokens = [pat, userToken].filter((t): t is string => Boolean(t));
  const attempts: Record<string, string>[] = [...new Set(tokens)].map((t) => ({ Authorization: `Bearer ${t}` }));
  attempts.push({});
  for (const authHeader of attempts) {
    try {
      const res = await fetch(ROLES_CONTENTS_URL, {
        cache: "no-store",
        headers: {
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "coding-club-cms-studio",
          ...authHeader,
        },
      });
      if (res.ok) {
        const data = (await res.json()) as { content?: string; sha?: string };
        if (typeof data.content === "string" && typeof data.sha === "string") {
          const parsed = JSON.parse(Buffer.from(data.content, "base64").toString("utf-8"));
          return { roles: normalizeClubRoles(parsed), sha: data.sha };
        }
      }
      console.warn(`GitHub Contents API roles fetch failed (${res.status})${authHeader.Authorization ? " (authenticated)" : ""}.`);
    } catch (apiErr) {
      console.warn("GitHub Contents API roles fetch errored:", apiErr);
    }
  }
  return null;
}

/**
 * Read roles.json.
 * - forceFresh: authorization and mutations. Must be the live file; fails closed (503) instead of
 *   ever falling back to a cached, CDN or build-time copy.
 * - otherwise: live file when possible, else the last good copy this server read or wrote. The CDN
 *   copy (can lag ~5 min) is only used when we have nothing better, and never replaces the cache.
 */
export async function getLiveClubRoles(forceFresh = false, opts: { token?: string } = {}): Promise<ClubRoles> {
  const now = Date.now();
  if (!forceFresh && inMemoryRoles && now - lastRolesFetchTime < CACHE_TTL_MS) {
    return inMemoryRoles;
  }

  const live = await fetchLiveRoles(opts.token);
  if (live) {
    setCachedRoles(live.roles);
    return live.roles;
  }
  if (forceFresh) {
    throw new RolesUnavailableError("Couldn't read the latest roles from GitHub. Please try again in a minute.");
  }
  if (inMemoryRoles && now - lastRolesFetchTime < MAX_STALE_ROLES_MS) return inMemoryRoles;
  if (inMemoryRoles) {
    throw new RolesUnavailableError("Couldn't read the latest roles from GitHub, and the last copy is too old to trust. Please try again in a minute.");
  }

  try {
    const rawRes = await fetch(
      `https://raw.githubusercontent.com/${FULL_NAME}/${MAIN_BRANCH}/content/club/roles.json`,
      { cache: "no-store", headers: { "User-Agent": "coding-club-cms-studio" } }
    );
    if (rawRes.ok) return normalizeClubRoles(await rawRes.json());
  } catch (rawErr) {
    console.warn("Raw GitHub roles fetch failed:", rawErr);
  }
  return readRoles();
}

/** Live roles plus the blob sha they came from, for a read-modify-write that must not clobber others. */
export async function getLiveClubRolesForWrite(token: string): Promise<{ roles: ClubRoles; sha: string }> {
  const live = await fetchLiveRoles(token);
  if (!live) {
    throw new RolesUnavailableError("Couldn't read the latest roles from GitHub. Please try again in a minute.");
  }
  setCachedRoles(live.roles);
  return live;
}

export function readRoles(): ClubRoles {
  if (inMemoryRoles) {
    return inMemoryRoles;
  }

  try {
    const filePath = getRolesFilePath();
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(data);
      const normalized = normalizeClubRoles(parsed);
      inMemoryRoles = normalized;
      lastRolesFetchTime = Date.now();
      return normalized;
    }
  } catch (err) {
    console.error("Error reading roles.json from disk:", err);
  }

  // Fallback defaults
  return normalizeClubRoles({});
}

export function getUserRoleInfo(username: string, rolesOverride?: ClubRoles): UserRoleInfo {
  const normalized = username.toLowerCase().trim();
  const roles = rolesOverride || readRoles();

  // Tier 1: Superadmin (Controls all)
  const isSuperadmin = roles.superadmins.some((u) => u.toLowerCase() === normalized);
  if (isSuperadmin) {
    const rolesByVertical: Record<string, UserRoleType> = {};
    ALL_VERTICAL_SLUGS.forEach((v) => {
      rolesByVertical[v] = "superadmin";
    });
    return {
      username,
      role: "superadmin",
      verticals: [
        "club",
        ...ALL_VERTICAL_SLUGS,
      ],
      rolesByVertical,
    };
  }

  // Cross-vertical role mapping
  const rolesByVertical: Record<string, UserRoleType> = {};
  const allVerticalsSet = new Set<string>();

  for (const [vertical, heads] of Object.entries(roles.vertical_heads || {})) {
    if (Array.isArray(heads) && heads.some((u) => u.toLowerCase() === normalized)) {
      rolesByVertical[vertical] = "vertical_head";
      allVerticalsSet.add(vertical);
    }
  }

  for (const [vertical, deps] of Object.entries(roles.deputies || {})) {
    if (Array.isArray(deps) && deps.some((u) => u.toLowerCase() === normalized)) {
      if (!rolesByVertical[vertical]) {
        rolesByVertical[vertical] = "deputy";
      }
      allVerticalsSet.add(vertical);
    }
  }

  for (const [vertical, mems] of Object.entries(roles.members || {})) {
    if (Array.isArray(mems) && mems.some((u) => u.toLowerCase() === normalized)) {
      if (!rolesByVertical[vertical]) {
        rolesByVertical[vertical] = "member";
      }
      allVerticalsSet.add(vertical);
    }
  }

  const assignedVerticals = Array.from(allVerticalsSet);
  const rolesList = Object.values(rolesByVertical);

  let primaryRole: UserRoleType = "member";
  if (rolesList.includes("vertical_head")) {
    primaryRole = "vertical_head";
  } else if (rolesList.includes("deputy")) {
    primaryRole = "deputy";
  } else {
    primaryRole = "member";
  }

  return {
    username,
    role: primaryRole,
    verticals: assignedVerticals,
    rolesByVertical,
  };
}

export async function getLiveUserRoleInfo(
  username: string,
  forceFresh = false,
  token?: string
): Promise<UserRoleInfo> {
  const roles = await getLiveClubRoles(forceFresh, { token });
  return getUserRoleInfo(username, roles);
}

export function canUserApproveVertical(
  username: string,
  vertical: string,
  rolesOverride?: ClubRoles
): boolean {
  const roles = rolesOverride || readRoles();
  const normalized = username.toLowerCase().trim();
  if (roles.superadmins.some((u) => u.toLowerCase() === normalized)) return true;

  const isHead = roles.vertical_heads[vertical]?.some((u) => u.toLowerCase() === normalized);
  const isDep = roles.deputies[vertical]?.some((u) => u.toLowerCase() === normalized);
  return Boolean(isHead || isDep);
}

export function canDeletePost(
  username: string,
  vertical: string,
  rolesOverride?: ClubRoles
): boolean {
  const roles = rolesOverride || readRoles();
  const normalized = username.toLowerCase().trim();
  if (roles.superadmins.some((u) => u.toLowerCase() === normalized)) return true;

  const isHead = roles.vertical_heads[vertical]?.some((u) => u.toLowerCase() === normalized);
  return Boolean(isHead);
}

export function canApproveRoleRequest(
  reviewerUsername: string,
  requestedRole: "member" | "deputy" | "vertical_head",
  vertical: string,
  rolesOverride?: ClubRoles
): boolean {
  const roles = rolesOverride || readRoles();
  const normalized = reviewerUsername.toLowerCase().trim();
  if (roles.superadmins.some((u) => u.toLowerCase() === normalized)) return true;

  if (requestedRole === "vertical_head") {
    // Only Super Admin can approve a Vertical Head
    return false;
  }

  const isHead = roles.vertical_heads[vertical]?.some((u) => u.toLowerCase() === normalized);
  const isDep = roles.deputies[vertical]?.some((u) => u.toLowerCase() === normalized);

  if (requestedRole === "deputy") {
    // Vertical Head of that vertical or Super Admin
    return Boolean(isHead);
  }

  if (requestedRole === "member") {
    // Deputy or Vertical Head of that vertical, or Super Admin
    return Boolean(isHead || isDep);
  }

  return false;
}

const ROLE_RANK: Record<string, number> = { member: 1, deputy: 2, vertical_head: 3, superadmin: 4 };

function rankIn(info: UserRoleInfo, vertical?: string): number {
  if (info.role === "superadmin") return ROLE_RANK.superadmin;
  if (!vertical) return 0;
  return ROLE_RANK[info.rolesByVertical?.[vertical] || ""] || 0;
}

/**
 * Server-side governance for assigning/removing roles. Returns an error message, or null if allowed.
 * Authority is evaluated per vertical (never from the actor's highest role elsewhere), and a
 * non-superadmin can only act on users ranked strictly below them in that vertical.
 */
export function checkRoleChangeAllowed(
  roles: ClubRoles,
  actorUsername: string,
  targetUsername: string,
  action: "assign" | "remove",
  role: UserRoleType,
  vertical?: string
): string | null {
  const actor = getUserRoleInfo(actorUsername, roles);
  const target = getUserRoleInfo(targetUsername, roles);
  const actorIsSuper = actor.role === "superadmin";

  if (role === "superadmin" || role === "vertical_head") {
    if (!actorIsSuper) {
      return role === "superadmin"
        ? "Only existing Superadmins can allocate the Super Admin role."
        : "Only Superadmins can appoint or remove a Vertical Head.";
    }
  } else {
    const required = role === "deputy" ? ROLE_RANK.vertical_head : ROLE_RANK.deputy;
    if (rankIn(actor, vertical) < required) {
      return role === "deputy"
        ? `Only the Vertical Head of '${vertical}' or a Superadmin can manage Deputies there.`
        : `Only Deputies or the Vertical Head of '${vertical}', or a Superadmin, can manage members there.`;
    }
  }

  if (!actorIsSuper) {
    const targetRank = target.role === "superadmin" ? ROLE_RANK.superadmin : rankIn(target, vertical);
    if (targetRank >= rankIn(actor, vertical)) {
      return "You cannot change the role of someone at or above your own rank in this vertical.";
    }
  }

  if (role === "superadmin" && action === "remove") {
    const remaining = roles.superadmins.filter(
      (u) => u.toLowerCase() !== targetUsername.toLowerCase().trim().replace(/^@/, "")
    );
    if (remaining.length === 0) return "Cannot remove the last Superadmin.";
  }

  return null;
}

/** Deep copy of the role lists, so assign/remove never mutate the caller's (or the cache's) object. */
export function cloneRoles(roles: ClubRoles): ClubRoles {
  const copyMap = (m: Record<string, string[]> | undefined) =>
    Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [k, [...(v || [])]]));
  return {
    superadmins: [...(roles.superadmins || [])],
    vertical_heads: copyMap(roles.vertical_heads),
    deputies: copyMap(roles.deputies),
    members: copyMap(roles.members),
    pending_requests: (roles.pending_requests || []).map((r) => ({ ...r })),
    section_editors: Object.fromEntries(
      Object.entries(roles.section_editors || {}).map(([v, t]) => [v, Object.fromEntries(Object.entries(t).map(([k, l]) => [k, [...l]]))])
    ),
    pr_heads: [...(roles.pr_heads || [])],
    office_bearers: [...(roles.office_bearers || [])],
    club_section_editors: Object.fromEntries(Object.entries(roles.club_section_editors || {}).map(([t, l]) => [t, [...l]])),
  };
}

export function assignRole(
  roles: ClubRoles,
  targetUsername: string,
  role: UserRoleType,
  vertical?: string
): ClubRoles {
  const cleanUser = targetUsername.toLowerCase().trim().replace(/^@/, "");
  if (!GITHUB_USERNAME_REGEX.test(cleanUser)) {
    throw new Error(`Invalid GitHub username '${cleanUser}'. Traversal or special characters are strictly forbidden.`);
  }
  const updated = cloneRoles(roles);

  if (role === "superadmin") {
    if (!updated.superadmins.some((u) => u.toLowerCase() === cleanUser)) {
      updated.superadmins.push(cleanUser);
    }
    return updated;
  }

  if (!vertical) return updated;

  // Enforce: STRICTLY ONE HEAD PER VERTICAL
  if (role === "vertical_head") {
    updated.vertical_heads[vertical] = [cleanUser];
    if (updated.deputies[vertical]) {
      updated.deputies[vertical] = updated.deputies[vertical].filter(
        (u) => u.toLowerCase() !== cleanUser
      );
    }
    if (updated.members[vertical]) {
      updated.members[vertical] = updated.members[vertical].filter(
        (u) => u.toLowerCase() !== cleanUser
      );
    }
    return updated;
  }

  if (role === "deputy") {
    // Purge head or member in this vertical on promotion/demotion
    if (updated.vertical_heads[vertical]) {
      updated.vertical_heads[vertical] = updated.vertical_heads[vertical].filter(
        (u) => u.toLowerCase() !== cleanUser
      );
    }
    if (!updated.deputies[vertical]) updated.deputies[vertical] = [];
    if (!updated.deputies[vertical].some((u) => u.toLowerCase() === cleanUser)) {
      updated.deputies[vertical].push(cleanUser);
    }
    if (updated.members[vertical]) {
      updated.members[vertical] = updated.members[vertical].filter(
        (u) => u.toLowerCase() !== cleanUser
      );
    }
    return updated;
  }

  if (role === "member") {
    // Purge head or deputy in this vertical on demotion
    if (updated.vertical_heads[vertical]) {
      updated.vertical_heads[vertical] = updated.vertical_heads[vertical].filter(
        (u) => u.toLowerCase() !== cleanUser
      );
    }
    if (updated.deputies[vertical]) {
      updated.deputies[vertical] = updated.deputies[vertical].filter(
        (u) => u.toLowerCase() !== cleanUser
      );
    }
    if (!updated.members[vertical]) updated.members[vertical] = [];
    if (!updated.members[vertical].some((u) => u.toLowerCase() === cleanUser)) {
      updated.members[vertical].push(cleanUser);
    }
    return updated;
  }

  return updated;
}

export function removeRole(
  roles: ClubRoles,
  targetUsername: string,
  role: UserRoleType,
  vertical?: string
): ClubRoles {
  const cleanUser = targetUsername.toLowerCase().trim().replace(/^@/, "");
  const updated = cloneRoles(roles);

  if (role === "superadmin") {
    updated.superadmins = updated.superadmins.filter(
      (u) => u.toLowerCase() !== cleanUser
    );
    return updated;
  }

  if (!vertical) return updated;

  if (role === "vertical_head" && updated.vertical_heads[vertical]) {
    updated.vertical_heads[vertical] = updated.vertical_heads[vertical].filter(
      (u) => u.toLowerCase() !== cleanUser
    );
  }

  if (role === "deputy" && updated.deputies[vertical]) {
    updated.deputies[vertical] = updated.deputies[vertical].filter(
      (u) => u.toLowerCase() !== cleanUser
    );
  }

  if (role === "member" && updated.members[vertical]) {
    updated.members[vertical] = updated.members[vertical].filter(
      (u) => u.toLowerCase() !== cleanUser
    );
  }

  return updated;
}

/**
 * .github/CODEOWNERS from roles.json. GitHub uses the LAST matching line, so every vertical line repeats the
 * Superadmins (full access everywhere) before that vertical's Head and Deputies. Logins are de-duplicated.
 */
export function buildCodeowners(roles: ClubRoles): string {
  const supers = roles.superadmins.length > 0 ? roles.superadmins : ["blackscythe123"];
  const owners = (list: string[]) => {
    const seen = new Set<string>();
    return list.filter((u) => !seen.has(u.toLowerCase()) && seen.add(u.toLowerCase())).map((u) => `@${u}`).join(" ");
  };
  let out = `# SSN Coding Club CMS - Code Owners & Editorial Approval Mapping
# Auto-generated from content/club/roles.json

`;
  // Owner decision 2026-11-30: every code change (apps, packages, scripts, .github, anything outside content/)
  // is owned by the repository maintainer alone, not by other Superadmins. Content below keeps its editors.
  out += `# Code: the repository maintainer only
* @${OWNER}

`;
  out += `# Announcements & Club Core
content/club/** ${owners(supers)}

`;
  for (const vertical of ALL_VERTICAL_SLUGS) {
    out += `content/verticals/${vertical}/** ${owners([...supers, ...(roles.vertical_heads[vertical] || []), ...(roles.deputies[vertical] || [])])}
`;
  }
  return out;
}

export async function writeRolesAndSyncCodeowners(
  roles: ClubRoles,
  githubToken?: string,
  authorAttestation?: { name: string; email: string; message?: string },
  /** Blob sha of roles.json the change was computed from; the write is refused if main moved on. */
  expectedRolesSha?: string
): Promise<void> {
  roles = pruneSectionEditors(roles);
  const rolesJsonContent = JSON.stringify(roles, null, 2);

  const codeownersContent = buildCodeowners(roles);

  const activeToken = process.env.GITHUB_ADMIN_TOKEN || githubToken;

  // 1. Offline/local-only mode: write the files on disk. Skipped when committing to GitHub, so a local
  //    dev server doesn't leave the working tree dirty with changes that already live on main.
  if (!activeToken) try {
    const rolesPath = getRolesFilePath();
    const dir = path.dirname(rolesPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(rolesPath, rolesJsonContent, "utf-8");

    const codeownersPath = getCodeownersPath();
    const cDir = path.dirname(codeownersPath);
    if (!fs.existsSync(cDir)) fs.mkdirSync(cDir, { recursive: true });
    fs.writeFileSync(codeownersPath, codeownersContent, "utf-8");
  } catch (err) {
    console.warn("Local file write skipped (read-only environment):", err);
  }

  // 2. Commit to GitHub as one atomic commit (roles.json + CODEOWNERS), refusing to overwrite a newer roles.json.
  if (activeToken) {
    try {
      const octokit = new Octokit({ auth: activeToken });
      const owner = OWNER;
      const repo = REPO;

      const commitAuthor = authorAttestation
        ? { name: authorAttestation.name, email: authorAttestation.email }
        : undefined;

      const commitMessage = authorAttestation?.message || "chore(governance): update roles hierarchy";

      try {
        // Atomic commit via Git Data API (Tree + Commit) so roles.json and CODEOWNERS are updated simultaneously in 1 commit
        const { data: refData } = await octokit.git.getRef({
          owner,
          repo,
          ref: "heads/main",
        });
        const latestCommitSha = refData.object.sha;

        const { data: commitData } = await octokit.git.getCommit({
          owner,
          repo,
          commit_sha: latestCommitSha,
        });
        const baseTreeSha = commitData.tree.sha;

        if (expectedRolesSha) {
          const { data: current } = await octokit.repos.getContent({
            owner,
            repo,
            path: "content/club/roles.json",
            ref: latestCommitSha,
          });
          const currentSha = !Array.isArray(current) && "sha" in current ? current.sha : undefined;
          if (currentSha !== expectedRolesSha) {
            throw new RolesConflictError("Roles were changed by someone else just now. Refresh the page and try again.");
          }
        }

        const { data: newTree } = await octokit.git.createTree({
          owner,
          repo,
          base_tree: baseTreeSha,
          tree: [
            {
              path: "content/club/roles.json",
              mode: "100644",
              type: "blob",
              content: rolesJsonContent,
            },
            {
              path: ".github/CODEOWNERS",
              mode: "100644",
              type: "blob",
              content: codeownersContent,
            },
          ],
        });

        const { data: newCommit } = await octokit.git.createCommit({
          owner,
          repo,
          message: commitMessage,
          tree: newTree.sha,
          parents: [latestCommitSha],
          ...(commitAuthor ? { author: commitAuthor } : {}),
        });

        try {
          // Not forced: fails if main moved since we read it, instead of overwriting someone else's change.
          await octokit.git.updateRef({
            owner,
            repo,
            ref: "heads/main",
            sha: newCommit.sha,
            force: false,
          });
        } catch (refErr) {
          const status = (refErr as { status?: number }).status;
          if (status === 422 || status === 409) {
            // 422 is also how GitHub reports a ruleset / branch-protection refusal. Only call it a conflict if main moved.
            let mainMoved = false;
            try {
              const { data: nowRef } = await octokit.git.getRef({ owner, repo, ref: "heads/main" });
              mainMoved = nowRef.object.sha !== latestCommitSha;
            } catch {
              mainMoved = false;
            }
            if (mainMoved) {
              throw new RolesConflictError("Roles were changed by someone else just now. Refresh the page and try again.");
            }
            const detail = refErr instanceof Error ? refErr.message : "update refused";
            const refused = new Error(`GitHub refused the update to main: ${detail}`) as Error & { status?: number };
            refused.status = status;
            throw refused;
          }
          throw refErr;
        }
      } catch (atomicErr) {
        // Never fall back to file-by-file writes: they can't detect conflicts and can split
        // roles.json and CODEOWNERS across two commits.
        throw atomicErr;
      }
    } catch (gitErr) {
      console.error("Error committing roles update to GitHub:", gitErr);
      throw gitErr;
    }
  }

  // Only cache after the write succeeded, so a failed commit never grants uncommitted roles
  setCachedRoles(roles);
}

/**
 * The refusal text when giving `role` in `vertical` would lower what the person already holds there (approving a
 * Member application for a current Deputy would silently demote them), or null when it is fine.
 */
export function higherRoleHeldMessage(roles: ClubRoles, login: string, role: "member" | "deputy" | "vertical_head", vertical: string): string | null {
  const has = (list: Record<string, string[]> | undefined) => (list?.[vertical] || []).some((u) => u.toLowerCase() === login.toLowerCase());
  const held = has(roles.vertical_heads) ? "vertical_head" : has(roles.deputies) ? "deputy" : null;
  if (held && ROLE_RANK[held] > ROLE_RANK[role]) return `@${login} already has a higher role in this vertical (${held.replace("_", " ")}), so this would lower it. Reject the application instead.`;
  return null;
}

export interface BulkRoleRow {
  login: string;
  vertical: string;
  role: "vertical_head" | "deputy" | "member";
  /**
   * The reviewer saw "would replace the current Head (@login)" and agreed. Must equal the Head on main right now,
   * else the row is refused (the Head changed since the preview). The replaced Head becomes a Deputy.
   */
  replaces?: string;
}

export interface BulkRoleOutcome {
  login: string;
  vertical: string;
  role: BulkRoleRow["role"];
  result: "applied" | "noop" | "skipped";
  message: string;
  /** True when the row was refused because the person running the import is not allowed to make this change. */
  denied?: boolean;
}

/**
 * Apply many role rows to one copy of the roles, for ONE commit. Every row is checked again here against the
 * actor's authority at that moment (never the screen's preview). Rows that change nothing or are refused are
 * reported and left out; the rest are applied.
 */
export function applyBulkRoles(roles: ClubRoles, actor: string, rows: BulkRoleRow[]): { roles: ClubRoles; outcomes: BulkRoleOutcome[] } {
  let current = cloneRoles(roles);
  const outcomes: BulkRoleOutcome[] = [];
  const headRows = new Map<string, number>();
  for (const r of rows) if (r.role === "vertical_head") headRows.set(r.vertical, (headRows.get(r.vertical) || 0) + 1);
  const seen = new Set<string>();
  for (const r of rows) {
    const out = (result: BulkRoleOutcome["result"], message: string, denied = false) =>
      outcomes.push({ login: r.login, vertical: r.vertical, role: r.role, result, message, ...(denied ? { denied: true } : {}) });
    const login = r.login.trim().replace(/^@/, "");
    if (!GITHUB_USERNAME_REGEX.test(login)) {
      out("skipped", "Not a valid GitHub username.");
      continue;
    }
    if (!ALL_VERTICAL_SLUGS.includes(r.vertical) || !["vertical_head", "deputy", "member"].includes(r.role)) {
      out("skipped", "Unknown vertical or role.");
      continue;
    }
    const seatKey = `${login.toLowerCase()}|${r.vertical}`;
    if (seen.has(seatKey)) {
      out("skipped", "Listed twice for this vertical.");
      continue;
    }
    seen.add(seatKey);
    if (r.role === "vertical_head" && (headRows.get(r.vertical) || 0) > 1) {
      out("skipped", "More than one Head for this vertical in the list.");
      continue;
    }
    if (current.superadmins.some((u) => u.toLowerCase() === login.toLowerCase())) {
      out("skipped", "Already a Superadmin, who covers every vertical.");
      continue;
    }
    const denied = checkRoleChangeAllowed(current, actor, login, "assign", r.role, r.vertical);
    if (denied) {
      out("skipped", denied, true);
      continue;
    }
    let replacedHead: string | null = null;
    const others = r.role === "vertical_head" ? (current.vertical_heads[r.vertical] || []).filter((u) => u.toLowerCase() !== login.toLowerCase()) : [];
    if (r.role === "vertical_head") {
      if (r.replaces !== undefined) {
        if (others.length !== 1 || others[0].toLowerCase() !== r.replaces.trim().replace(/^@/, "").toLowerCase()) {
          out("skipped", "The Head changed since your preview. Check the list again.");
          continue;
        }
        replacedHead = others[0];
      } else if (others.length) {
        out("skipped", `${r.vertical} already has a Head (@${others.join(", @")}). Confirm the replacement to continue.`);
        continue;
      }
    } else if (r.replaces !== undefined) {
      out("skipped", "Only a Head row can replace a Head.");
      continue;
    }
    let next = assignRole(current, login, r.role, r.vertical);
    // The replaced Head stays on the team as a Deputy of that vertical.
    if (replacedHead) next = assignRole(next, replacedHead, "deputy", r.vertical);
    if (JSON.stringify(next) === JSON.stringify(current)) {
      out("noop", "Already has that role.");
      continue;
    }
    current = next;
    out("applied", replacedHead ? `Role added. @${replacedHead} is now a Deputy of ${r.vertical}.` : "Role added.");
  }
  return { roles: current, outcomes };
}

/** Move someone's role from one vertical to another (remove + assign) as one change to the roles. */
export function moveRole(
  roles: ClubRoles,
  actor: string,
  target: string,
  role: UserRoleType,
  fromVertical: string,
  toVertical: string
): { roles: ClubRoles } | { error: string; status: number } {
  if (role === "superadmin") return { error: "Superadmins cover every vertical, so there is nothing to move.", status: 400 };
  if (!ALL_VERTICAL_SLUGS.includes(fromVertical) || !ALL_VERTICAL_SLUGS.includes(toVertical)) return { error: "Pick two real verticals.", status: 400 };
  if (fromVertical === toVertical) return { error: "Pick a different vertical to move them to.", status: 400 };
  const holds = (roles[role === "vertical_head" ? "vertical_heads" : role === "deputy" ? "deputies" : "members"][fromVertical] || []).some(
    (u) => u.toLowerCase() === target.toLowerCase()
  );
  if (!holds) return { error: `@${target} doesn't have that role in the vertical you're moving them from.`, status: 400 };
  const outDenied = checkRoleChangeAllowed(roles, actor, target, "remove", role, fromVertical);
  if (outDenied) return { error: outDenied, status: 403 };
  const inDenied = checkRoleChangeAllowed(roles, actor, target, "assign", role, toVertical);
  if (inDenied) return { error: inDenied, status: 403 };
  if (role === "vertical_head" && (roles.vertical_heads[toVertical] || []).some((u) => u.toLowerCase() !== target.toLowerCase())) {
    return { error: "That vertical already has a Head. Remove or move them first.", status: 409 };
  }
  return { roles: assignRole(removeRole(roles, target, role, fromVertical), target, role, toVertical) };
}
