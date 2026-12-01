// Bulk add: turn pasted lines like "3. Ramcharan S - OSS - Lead - Ramcharan-Swaminathan" into rows, and say what
// would happen to each row. Pure (no fs, no network) so the screen previews it and the server re-checks it with the
// very same code. The server never trusts the screen's preview.
import type { ClubRoles } from "@/lib/roles";

export type BulkRole = "vertical_head" | "deputy" | "member";

export const BULK_VERTICALS = [
  "ai-ml",
  "ar-vr-game-dev",
  "competitive-programming",
  "cybersecurity",
  "ssnhacks",
  "design-ui-ux",
  "full-stack",
  "open-source",
] as const;

const LOGIN_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;

/** Lower-case letters and digits only, so "AR/VR Game Development" and "ar vr game development" are the same key. */
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const VERTICAL_ALIASES: Record<string, string> = {
  oss: "open-source",
  opensource: "open-source",
  opensourceoss: "open-source",
  ssnhacks: "ssnhacks",
  hacks: "ssnhacks",
  arvr: "ar-vr-game-dev",
  arvrgamedev: "ar-vr-game-dev",
  arvrgamedevelopment: "ar-vr-game-dev",
  arvrandgamedev: "ar-vr-game-dev",
  gamedev: "ar-vr-game-dev",
  gamedevelopment: "ar-vr-game-dev",
  design: "design-ui-ux",
  designuiux: "design-ui-ux",
  uiux: "design-ui-ux",
  cp: "competitive-programming",
  competitiveprogramming: "competitive-programming",
  cyber: "cybersecurity",
  cybersecurity: "cybersecurity",
  fullstack: "full-stack",
  web: "full-stack",
  aiml: "ai-ml",
  ai: "ai-ml",
  ml: "ai-ml",
};

/** Teams on the public People page that have no CMS vertical role. */
const CLUB_TEAM_ALIASES: Record<string, string> = {
  officebearers: "office-bearers",
  officebearer: "office-bearers",
  ob: "office-bearers",
  pr: "pr",
  publicrelations: "pr",
};

/**
 * The titles that give a Studio role, as people write them. The parser below and the hint on the Bulk add screen
 * both read this one list, so what the screen says is always what the parser does.
 */
export const DESIGNATION_TITLES: Record<BulkRole, readonly string[]> = {
  vertical_head: ["Lead", "Head", "Vertical Lead", "Vertical Head"],
  deputy: ["Sub Lead", "Subhead", "Deputy", "Deputy Lead", "Deputy Head", "Co Lead"],
  member: ["Member", "Members"],
};
const titleSet = (role: BulkRole) => new Set(DESIGNATION_TITLES[role].map(key));
const HEAD = titleSet("vertical_head");
const DEPUTY = titleSet("deputy");
const MEMBER = titleSet("member");

export interface ParsedRow {
  /** 1-based position among the pasted rows. */
  index: number;
  raw: string;
  name: string;
  verticalText: string;
  /** CMS vertical (a slug) or null for office bearers / PR / unknown. */
  vertical: string | null;
  /** The People-page team for this person: a vertical slug, "office-bearers" or "pr". Null when the vertical is unknown. */
  team: string | null;
  designation: string;
  /** The CMS role, or null for titles that only get a People entry (President, Vice President ...). */
  role: BulkRole | null;
  login: string;
  /** Things wrong with the row itself (missing parts, bad username, unknown vertical). Empty = readable. */
  problems: string[];
}

export function resolveVertical(text: string): { vertical: string | null; team: string | null } {
  const k = key(text);
  if (!k) return { vertical: null, team: null };
  const slugHit = BULK_VERTICALS.find((s) => key(s) === k);
  if (slugHit) return { vertical: slugHit, team: slugHit };
  const v = VERTICAL_ALIASES[k];
  if (v) return { vertical: v, team: v };
  const t = CLUB_TEAM_ALIASES[k];
  if (t) return { vertical: null, team: t };
  return { vertical: null, team: null };
}

export function resolveDesignation(text: string): BulkRole | null {
  const k = key(text);
  if (HEAD.has(k)) return "vertical_head";
  if (DEPUTY.has(k)) return "deputy";
  if (MEMBER.has(k)) return "member";
  return null;
}

const SEPARATOR = /\s+[-–—]\s+|\s*[|\t]\s*/;
const NUMBERING = /^\s*\d{1,3}\s*[.)]\s+/;

export function cleanLogin(s: string): string {
  let v = s.trim();
  v = v.replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/\/+$/, "");
  return v.replace(/^@/, "").replace(/[.,;]+$/, "").trim();
}

function toRow(index: number, rawText: string): ParsedRow {
  const raw = rawText.replace(/\s+/g, " ").trim();
  const text = raw.replace(NUMBERING, "");
  const parts = text.split(SEPARATOR).map((p) => p.trim()).filter((p) => p.length > 0);
  const problems: string[] = [];
  let name = "";
  let verticalText = "";
  let designation = "";
  let login = "";
  if (parts.length < 4) {
    problems.push("Needs four parts: name - vertical - designation - GitHub username.");
    [name = "", verticalText = "", designation = "", login = ""] = parts;
  } else {
    // A name with its own " - " keeps the extra pieces; the last three parts are always vertical, designation, username.
    login = parts[parts.length - 1];
    designation = parts[parts.length - 2];
    verticalText = parts[parts.length - 3];
    name = parts.slice(0, parts.length - 3).join(" - ");
  }
  login = cleanLogin(login);
  const { vertical, team } = resolveVertical(verticalText);
  const role = vertical ? resolveDesignation(designation) : null;
  if (parts.length >= 4) {
    if (!name) problems.push("Missing the name.");
    if (!team) problems.push(`Unknown vertical "${verticalText}".`);
    if (!LOGIN_RE.test(login)) problems.push(`"${login}" isn't a valid GitHub username.`);
  }
  return { index, raw, name, verticalText, vertical, team, designation, role, login, problems };
}

/** Read the pasted text into rows. Accepts leading numbering, extra spaces, any case and a row split over several lines. */
export function parseBulkRoles(text: string): ParsedRow[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const numbered = lines.some((l) => NUMBERING.test(l));
  const groups: string[] = [];
  if (numbered) {
    // Numbering marks where each row starts; lines in between belong to the row above.
    for (const line of lines) {
      if (NUMBERING.test(line) || groups.length === 0) groups.push(line);
      else groups[groups.length - 1] += ` ${line}`;
    }
  } else {
    // No numbering: a row is complete once it has its four parts.
    let buffer = "";
    for (const line of lines) {
      buffer = buffer ? `${buffer} ${line}` : line;
      if (buffer.split(SEPARATOR).filter((p) => p.trim()).length >= 4) {
        groups.push(buffer);
        buffer = "";
      }
    }
    if (buffer) groups.push(buffer);
  }
  return groups.map((g, i) => toRow(i + 1, g));
}

export type RowStatus =
  | "valid"
  | "people_only"
  | "already"
  | "replace_head"
  | "two_heads"
  | "duplicate"
  | "unknown_user"
  | "unknown_vertical"
  | "bad_row"
  | "superadmin"
  | "not_allowed";

export interface RowPreview {
  status: RowStatus;
  /** Plain-words explanation for the table. */
  message: string;
  /** Rows the screen leaves unchecked and the server refuses to apply. */
  blocked: boolean;
  /** For replace_head: who currently leads the vertical. */
  replaces?: string[];
  /** Some change to roles will happen (not just a People entry). */
  changesRole: boolean;
}

export interface BulkActor {
  login: string;
  superadmin: boolean;
  /** Verticals where the actor may manage deputies and members (they lead them), or may manage members (deputy). */
  headOf: string[];
  deputyOf: string[];
}

const has = (list: string[] | undefined, login: string) => (list || []).some((u) => u.toLowerCase() === login.toLowerCase());

export function actorFromRoles(roles: ClubRoles, login: string): BulkActor {
  const superadmin = has(roles.superadmins, login);
  return {
    login,
    superadmin,
    headOf: Object.entries(roles.vertical_heads || {}).filter(([, l]) => has(l, login)).map(([v]) => v),
    deputyOf: Object.entries(roles.deputies || {}).filter(([, l]) => has(l, login)).map(([v]) => v),
  };
}

const ROLE_WORD: Record<BulkRole, string> = { vertical_head: "Head", deputy: "Deputy", member: "Member" };

/** Role the person holds in that vertical now. */
export function currentRoleIn(roles: ClubRoles, login: string, vertical: string): BulkRole | null {
  if (has(roles.vertical_heads?.[vertical], login)) return "vertical_head";
  if (has(roles.deputies?.[vertical], login)) return "deputy";
  if (has(roles.members?.[vertical], login)) return "member";
  return null;
}

/**
 * What would happen to every row. `userExists` maps lower-case logins to true / false (unknown: not looked up yet).
 * Order matters for the paste-level rules: the first row to claim a vertical's Head or a person's seat keeps it.
 */
export function previewRows(rows: ParsedRow[], roles: ClubRoles, actor: BulkActor, userExists: Record<string, boolean | undefined> = {}): RowPreview[] {
  const headRowFor = new Map<string, number>();
  const seen = new Set<string>();
  for (const r of rows) if (r.role === "vertical_head" && r.vertical) headRowFor.set(r.vertical, (headRowFor.get(r.vertical) || 0) + 1);

  return rows.map((r) => {
    const base = { blocked: true, changesRole: false };
    if (r.problems.length) {
      const unknownVertical = r.problems.some((p) => p.startsWith("Unknown vertical"));
      return { ...base, status: unknownVertical ? "unknown_vertical" : "bad_row", message: r.problems[0] } as RowPreview;
    }
    const seatKey = `${r.login.toLowerCase()}|${r.team}`;
    if (seen.has(seatKey)) return { ...base, status: "duplicate", message: "This person is already listed for this team above." };
    seen.add(seatKey);
    if (userExists[r.login.toLowerCase()] === false) return { ...base, status: "unknown_user", message: `No GitHub user called ${r.login}.` };

    if (!r.role || !r.vertical) {
      return { blocked: false, changesRole: false, status: "people_only", message: "No Studio role for this title. Only their People page entry is added." };
    }
    if (has(roles.superadmins, r.login)) {
      return { ...base, status: "superadmin", message: "Already a Superadmin, who covers every vertical." };
    }
    if (r.role === "vertical_head" && (headRowFor.get(r.vertical) || 0) > 1) {
      return { ...base, status: "two_heads", message: `More than one Head for ${r.vertical} in this list. A vertical has one Head.` };
    }
    const allowed = actor.superadmin
      ? true
      : r.role === "deputy"
        ? actor.headOf.includes(r.vertical)
        : r.role === "member"
          ? actor.headOf.includes(r.vertical) || actor.deputyOf.includes(r.vertical)
          : false;
    if (!allowed) {
      return { ...base, status: "not_allowed", message: r.role === "vertical_head" ? "Only a Superadmin can appoint a Head." : "You can only add people to a vertical you lead." };
    }
    const current = currentRoleIn(roles, r.login, r.vertical);
    if (!actor.superadmin && current && rankOf(current) >= rankOf(actor.headOf.includes(r.vertical) ? "vertical_head" : "deputy")) {
      return { ...base, status: "not_allowed", message: "They are at or above your level in this vertical." };
    }
    if (current === r.role) {
      return { blocked: false, changesRole: false, status: "already", message: `Already ${ROLE_WORD[r.role]} here. No role change.` };
    }
    if (r.role === "vertical_head") {
      const existing = (roles.vertical_heads?.[r.vertical] || []).filter((u) => u.toLowerCase() !== r.login.toLowerCase());
      if (existing.length) {
        return { blocked: false, changesRole: true, status: "replace_head", replaces: existing, message: `Would replace the current Head (@${existing.join(", @")}), who becomes a Deputy.` };
      }
    }
    return {
      blocked: false,
      changesRole: true,
      status: "valid",
      message: current ? `Changes them from ${ROLE_WORD[current]} to ${ROLE_WORD[r.role]}.` : `Ready: ${ROLE_WORD[r.role]}.`,
    };
  });
}

function rankOf(role: BulkRole): number {
  return role === "vertical_head" ? 3 : role === "deputy" ? 2 : 1;
}

/** Order on the public People page: Head first, then Deputies, then Members; office titles by seniority. */
export function personOrder(row: Pick<ParsedRow, "role" | "designation" | "team">): number {
  if (row.team === "office-bearers" || row.team === "pr") {
    const k = key(row.designation);
    if (k === "president") return 1;
    if (k === "vicepresident") return 2;
    return 10;
  }
  return row.role === "vertical_head" ? 10 : row.role === "deputy" ? 20 : row.role === "member" ? 30 : 40;
}

/** "lead" -> "Lead", "SUB LEAD" -> "Sub Lead": the title shown on the People page. */
export function displayDesignation(designation: string): string {
  return designation
    .trim()
    .split(/\s+/)
    .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ")
    .slice(0, 60);
}
