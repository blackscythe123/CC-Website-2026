// CMS-managed portal sections (docs/designs/vertical-sections.md v1.1): every change is a pull request on a
// `section/<scope>/<type>-<id>` branch, published straight away by someone allowed to edit that section
// once every check passes. Never a direct push to main.
//
// Publishing re-verifies everything against main at that moment (never the PR branch): the file allowlist,
// the editor's live permission, every contributor's permission, the content schema at the exact commit,
// "nothing newer on main" and green CI. The merge then uses the publish token (GitHub never counts an
// approval from the PR's opener) and records `Published-by` (who pressed Publish) on main.
import { ciStateFromMessage, type PublishCode } from "@/components/sections/sectionsState";
import crypto from "node:crypto";
import { safeMatter } from "@coding-club/content-schema/frontmatter";
import type { Octokit } from "@octokit/rest";
import {
  ITEM_SLUG_MAX,
  ITEM_SLUG_RE,
  PEOPLE_TEAMS,
  SECTION_TYPES,
  parseSectionPath,
  sectionPath,
  validateItem,
  validateJsonSection,
  validateSectionsConfig,
  CLUB_CONFIG_PATH,
  validateHallOfFameCollection,
  type HallOfFameItem,
  type SectionType,
  customSectionsPath,
  validateCustomSections,
} from "@coding-club/content-schema/sections";
import {
  assertCompletePRListing,
  assertSafePendingImages,
  changedOnMainSinceBranchingMany,
  ciProblem,
  getOctokit,
  listOpenPulls,
} from "./github";
import { getLiveClubRoles, type ClubRoles } from "./roles";
import { itemFingerprint } from "./itemFingerprint";
import { GITHUB_FANOUT_LIMIT, mapWithConcurrency } from "./concurrency";
import { canManageSections, sectionEditorRole, type SectionEditorRole, type SectionTarget } from "./sections-auth";
import { OWNER, REPO, MAIN_BRANCH } from "@/lib/repo";

const MAIN = MAIN_BRANCH;

export const SECTION_BRANCH_RE = /^section\/(club|[a-z0-9-]+)\/[a-z0-9-]+$/;
const CONFIG_PATH_RE = /^content\/(?:verticals\/([a-z0-9-]+)|(club))\/sections\.json$/;
/** The scope a sections.json path belongs to ("club" for content/club/sections.json). */
const configScope = (m: RegExpExecArray) => m[1] || m[2];
const SECTION_UPLOAD_RE = /^apps\/main-portal\/public\/uploads\/sections\/(club|[a-z0-9-]+)\/[a-z0-9][a-z0-9_-]*\.(?:png|jpe?g|webp|gif)$/;
/** Most files one section request may change, item files and new images together (GitHub's own listing cap for Studio requests). */
export const MAX_SECTION_PR_FILES = 40;
/** Most item changes one request may carry. */
export const MAX_BATCH_CHANGES = 30;

type PRFile = { filename: string; status?: string };
export interface SectionChangeItem {
  path: string;
  status?: string;
  slug?: string;
  team?: string;
}
export type SectionChangeCheck =
  | { ok: true; kind: "config"; scope: string; path: string; status?: string; uploads: string[] }
  | {
      ok: true;
      kind: "content";
      scope: string;
      type: SectionType;
      /** The first item's team, slug, path and status (the whole request when it is a single change). */
      team?: string;
      slug?: string;
      path: string;
      status?: string;
      /** Every changed item file (one for a single change, several for a batch). */
      items: SectionChangeItem[];
      uploads: string[];
    }
  | { ok: false; error: string };

/**
 * A section request changes either exactly one JSON section file / sections.json, or one or MANY item files of
 * the same scope and type (people may span teams), plus newly added images (events/people/hall-of-fame only) in that
 * scope's upload folder. Nothing else.
 */
export function classifySectionFiles(files: PRFile[]): SectionChangeCheck {
  if (files.length === 0) return { ok: false, error: "This request doesn't change anything." };
  if (files.length > MAX_SECTION_PR_FILES) return { ok: false, error: `A section request may change at most ${MAX_SECTION_PR_FILES} files.` };
  const uploads = files.filter((f) => SECTION_UPLOAD_RE.test(f.filename));
  const rest = files.filter((f) => !SECTION_UPLOAD_RE.test(f.filename));
  if (rest.length === 0) return { ok: false, error: "A section request must change exactly one section file." };
  if (rest.some((f) => f.status !== undefined && !["added", "modified", "removed"].includes(f.status))) {
    return { ok: false, error: "Section files can't be renamed or copied through the CMS." };
  }
  if (uploads.some((u) => u.status !== undefined && u.status !== "added")) {
    return { ok: false, error: "A section request may only add new images, never change or remove existing ones." };
  }
  const first = rest[0];
  const cfg = CONFIG_PATH_RE.exec(first.filename);
  if (cfg) {
    if (rest.length !== 1) return { ok: false, error: "A section request must change exactly one section file." };
    if (uploads.length) return { ok: false, error: "Changing which sections are shown can't include images." };
    if (first.status === "removed") return { ok: false, error: "Turn sections off instead of deleting sections.json." };
    const cfgScope = configScope(cfg);
    if (!sectionPath(cfgScope, "events")) return { ok: false, error: `Unknown vertical '${cfgScope}'.` };
    return { ok: true, kind: "config", scope: cfgScope, path: first.filename, status: first.status, uploads: [] };
  }
  const parsed = rest.map((f) => ({ f, where: parseSectionPath(f.filename) }));
  const unknown = parsed.find((x) => !x.where);
  if (unknown) return { ok: false, error: `${unknown.f.filename} is not a section file the CMS manages.` };
  const where = parsed[0].where!;
  const isJson = SECTION_TYPES[where.type].kind === "json";
  if (rest.length !== 1 && (isJson || parsed.some((x) => SECTION_TYPES[x.where!.type].kind === "json"))) {
    return { ok: false, error: "A section request must change exactly one section file." };
  }
  if (parsed.some((x) => x.where!.scope !== where.scope || x.where!.type !== where.type)) {
    return { ok: false, error: "A section request may only change items of one kind in one place." };
  }
  if (uploads.length) {
    if (parsed.every((x) => x.f.status === "removed")) {
      return { ok: false, error: rest.length === 1 ? "A removal can't include images." : "A request that only removes items can't include images." };
    }
    if (where.type !== "events" && where.type !== "people" && where.type !== "hall-of-fame") return { ok: false, error: "Only events, people and hall of fame can include uploaded images." };
    if (uploads.some((u) => SECTION_UPLOAD_RE.exec(u.filename)![1] !== where.scope)) {
      return { ok: false, error: "Images must be added to this section's own upload folder." };
    }
  }
  const items: SectionChangeItem[] = parsed.map((x) => ({ path: x.f.filename, status: x.f.status, slug: x.where!.slug, team: x.where!.team }));
  return {
    ok: true,
    kind: "content",
    scope: where.scope,
    type: where.type,
    team: where.team,
    slug: where.slug,
    path: first.filename,
    status: first.status,
    items,
    uploads: uploads.map((u) => u.filename),
  };
}

/** Frontmatter as YAML: every value written as JSON, which YAML reads back exactly. */
export function itemFileText(frontmatter: Record<string, unknown>, body: string): string {
  const lines = ["---"];
  for (const [k, v] of Object.entries(frontmatter)) {
    if (v === undefined || v === null || v === "") continue;
    lines.push(`${k}: ${JSON.stringify(v)}`);
  }
  lines.push("---", "");
  return lines.join("\n") + (body.trim() ? body.trim() + "\n" : "");
}

function decode(file: unknown): string | null {
  if (!file || Array.isArray(file) || typeof file !== "object" || !("content" in file)) return null;
  const c = (file as { content?: unknown }).content;
  return typeof c === "string" ? Buffer.from(c, "base64").toString("utf-8") : null;
}

async function readAt(octokit: Octokit, path: string, ref: string): Promise<{ text: string; sha: string } | null> {
  try {
    const { data } = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path, ref });
    const text = decode(data);
    return text === null ? null : { text, sha: (data as { sha: string }).sha };
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null;
    throw e;
  }
}

async function readBase64At(octokit: Octokit, path: string, ref: string): Promise<string | null> {
  try {
    const { data } = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path, ref });
    const c = !Array.isArray(data) && "content" in data ? (data as { content?: string }).content : undefined;
    return typeof c === "string" ? c.replace(/\s/g, "") : null;
  } catch {
    return null;
  }
}

/** An item file as the content API shows it (dates as YYYY-MM-DD, trimmed body). */
export function itemFromText(text: string): { frontmatter: Record<string, unknown>; body: string } {
  const parsed = safeMatter(text);
  const data = Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [k, v instanceof Date ? v.toISOString().slice(0, 10) : v]));
  return { frontmatter: data, body: parsed.content.trim() };
}

function parseOnMain(text: string, name: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw fail(`The published ${name} can't be read. Ask a Superadmin to fix it on GitHub.`, 409);
  }
}

/** Validate a section file's text exactly as CI and the portals will read it. */
export function sectionFileProblems(path: string, text: string): string[] {
  const cfg = CONFIG_PATH_RE.exec(path);
  try {
    if (cfg) return validateSectionsConfig(JSON.parse(text), configScope(cfg)).errors;
    const where = parseSectionPath(path);
    if (!where) return ["Not a section file."];
    const def = SECTION_TYPES[where.type];
    if (def.kind === "json") return validateJsonSection(where.type, JSON.parse(text), { bytes: Buffer.byteLength(text) }).errors;
    const parsed = safeMatter(text);
    return validateItem(where.type, where.slug!, parsed.data, parsed.content, { bytes: Buffer.byteLength(text) }).errors;
  } catch (e) {
    return [`The file can't be read: ${(e as Error).message}`];
  }
}

function sealKey(): Buffer {
  const secret = process.env.SESSION_SECRET || process.env.OAUTH_GITHUB_CLIENT_SECRET;
  if (!secret) throw fail("Publishing isn't set up on this server (missing session secret).", 503);
  return crypto.createHash("sha256").update(`cms-section-seal:${secret}`).digest();
}
/** Validate the resulting whole collection at an immutable main snapshot, including all batch edits/removals.
 * A recursive Git tree avoids the Contents API's directory listing cap; truncated/unreadable trees fail closed.
 */
async function hallCollectionProblems(octokit: Octokit, scope: string, mainSha: string, changes: {path:string;text:string|null}[]): Promise<string[]> {
  const prefix = sectionPath(scope, "hall-of-fame")!;
  const {data:tree} = await octokit.git.getTree({owner:OWNER,repo:REPO,tree_sha:mainSha,recursive:"1"});
  if(tree.truncated) return ["Couldn't read the complete Hall of Fame collection. Nothing was saved or published."];
  const paths = tree.tree.filter(f=>f.type === "blob" && f.path?.startsWith(prefix)).map(f=>f.path!);
  const files = new Map<string,string|null>(paths.map(path=>[path,null]));
  for(const change of changes) {
    if(change.text === null) files.delete(change.path);
    else files.set(change.path,change.text);
  }
  const items:HallOfFameItem[]=[];
  const errors = await mapWithConcurrency([...files],GITHUB_FANOUT_LIMIT,async ([path,text])=>{
    const where = parseSectionPath(path);
    if(!where || where.type !== "hall-of-fame" || !where.slug) return `${path}: not a valid Hall of Fame file.`;
    const raw = text ?? (await readAt(octokit,path,mainSha))?.text;
    if(raw === undefined) return `${path}: couldn't read the entry.`;
    try {
      const parsed = safeMatter(raw);
      const result = validateItem("hall-of-fame",where.slug,parsed.data,parsed.content,{bytes:Buffer.byteLength(raw)});
      if(!result.ok) return `${where.slug}: ${result.errors.join(" · ")}`;
      items.push(result.item as unknown as HallOfFameItem);
    } catch { return `${where.slug}: couldn't read the entry's fields.`; }
    return null;
  });
  const invalid = errors.filter((e):e is string=>e!==null);
  return invalid.length ? invalid : validateHallOfFameCollection(items,scope).errors;
}

/** HMAC over the branch and the exact commit the Studio created. */
export function studioSeal(branch: string, sha: string): string {
  return crypto.createHmac("sha256", sealKey()).update(`${branch}
${sha}`).digest("hex");
}
const SEAL_RE = /<!-- cms-section-seal:([0-9a-f]{64}) -->/;
export function hasValidSeal(body: string | null | undefined, branch: string, sha: string): boolean {
  const m = SEAL_RE.exec(body || "");
  if (!m) return false;
  const expected = Buffer.from(studioSeal(branch, sha), "hex");
  const given = Buffer.from(m[1], "hex");
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

const fail = (message: string, status: number) => Object.assign(new Error(message), { status });

const ROLE_RANK: SectionEditorRole[] = ["editor", "vertical_head", "office_bearer", "pr_head", "superadmin"];

/**
 * Who may change these files: section editors for content (for EVERY item, per team for people); the Head or a
 * Superadmin for sections.json. Returns the strongest role held across the items, or null if any item is denied.
 */
function roleFor(roles: ClubRoles, login: string, check: Extract<SectionChangeCheck, { ok: true }>): SectionEditorRole | null {
  if (check.kind === "config") {
    if (!canManageSections(roles, login, check.scope)) return null;
    if (roles.superadmins.some((s) => s.toLowerCase() === login.toLowerCase())) return "superadmin";
    return check.scope === "club" ? "office_bearer" : "vertical_head";
  }
  let best: SectionEditorRole | null = null;
  for (const it of check.items) {
    const r = sectionEditorRole(roles, login, { scope: check.scope, type: check.type, team: it.team });
    if (!r) return null;
    if (!best || ROLE_RANK.indexOf(r) > ROLE_RANK.indexOf(best)) best = r;
  }
  return best;
}

/** The first item of a content request that `login` may not edit (for a clear message), or null. */
function deniedItem(roles: ClubRoles, login: string, check: Extract<SectionChangeCheck, { ok: true }>): SectionChangeItem | null {
  if (check.kind !== "content") return null;
  return check.items.find((it) => !sectionEditorRole(roles, login, { scope: check.scope, type: check.type, team: it.team })) ?? null;
}

export type SectionChange =
  | { target: SectionTarget; mode: "save"; slug: string; frontmatter: Record<string, unknown>; body?: string; create: boolean; base?: string | null }
  | { target: SectionTarget; mode: "delete"; slug: string; base?: string | null }
  | { target: SectionTarget; mode: "json"; data: unknown }
  | { target: { scope: string; type: "sections" }; mode: "config"; data: unknown };

export interface SectionImage {
  /** Image slot: Event poster, People photo, or an indexed Hall of Fame person portrait. */
  field: "poster" | "photo" | `people.${number}.photo`;
  filename: string;
  base64: string;
}

/** The repo path a change writes, after checking the target is real. */
export function changePath(change: SectionChange): string {
  if (change.mode === "config") {
    if (change.target.scope === "club") return CLUB_CONFIG_PATH;
    if (!sectionPath(change.target.scope, "leaderboard")) throw fail("Sections can only be set for a vertical or the Club.", 400);
    return `content/verticals/${change.target.scope}/sections.json`;
  }
  const t = change.target;
  if (t.type === "people" && (!t.team || !PEOPLE_TEAMS.includes(t.team))) throw fail("Pick which team this person belongs to.", 400);
  const base = sectionPath(t.scope, t.type, t.team);
  if (!base) throw fail(`${SECTION_TYPES[t.type]?.label ?? t.type} can't be used here.`, 400);
  const def = SECTION_TYPES[t.type];
  if (def.kind === "json") {
    if (change.mode !== "json") throw fail("This section is edited as a whole.", 400);
    return base;
  }
  if (change.mode === "json") throw fail("This section is edited one item at a time.", 400);
  if (!ITEM_SLUG_RE.test(change.slug) || change.slug.length > ITEM_SLUG_MAX) {
    throw fail(`The short name must be lowercase words joined by dashes (at most ${ITEM_SLUG_MAX} characters).`, 400);
  }
  return `${base}${change.slug}.md`;
}

/** A change inside a batch: item changes only, each carrying its own images. */
export type BatchChange = Extract<SectionChange, { mode: "save" | "delete" }> & { images?: SectionImage[] };

interface Prepared {
  path: string;
  status: "added" | "modified" | "removed";
  text: string | null;
  uploads: { path: string; content: string }[];
  unchanged: boolean;
}

const verb = (s: Prepared["status"]) => (s === "removed" ? "remove" : s === "added" ? "add" : "edit");

/** Build one change's file (and new images) after checking it against main. Nothing is written. */
async function prepareChange(octokit: Octokit, change: SectionChange, path: string, images: SectionImage[] | undefined, seq: { n: number }, mainRef = MAIN): Promise<Prepared> {
  const onMain = await readAt(octokit, path, mainRef);
  let text: string | null = null;
  const uploads: Prepared["uploads"] = [];
  // What the editor started from (a fingerprint) must still be what is on main; otherwise their change would
  // silently overwrite, or resurrect, someone else's work.
  const checkBase = () => {
    if (!onMain || (change.mode !== "save" && change.mode !== "delete") || typeof change.base !== "string") return;
    const now = itemFromText(onMain.text);
    if (itemFingerprint(now.frontmatter, now.body) !== change.base) {
      throw fail("It was changed on the live site since you started this change. Reload the page and review it again.", 409);
    }
  };
  if (change.mode === "delete") {
    if (!onMain) throw fail("That item isn't published, so there is nothing to remove.", 404);
    checkBase();
  } else if (change.mode === "save") {
    if (change.create && onMain) throw fail(`An item called "${change.slug}" already exists. Pick another short name, or edit it.`, 409);
    if (!change.create && !onMain) throw fail(`"${change.slug}" isn't published, so it can't be edited.`, 404);
    if (!change.create) checkBase();
    if (!change.frontmatter || typeof change.frontmatter !== "object" || Array.isArray(change.frontmatter)) throw fail("Missing the item's fields.", 400);
    if (change.body !== undefined && typeof change.body !== "string") throw fail("The text must be plain text.", 400);
    for (const k of Object.keys(change.frontmatter)) if (!/^[A-Za-z][A-Za-z0-9]{0,39}$/.test(k)) throw fail("Unknown field in this item.", 400);
    const fm: Record<string, unknown> & {people?: Record<string, unknown>[]} = { ...change.frontmatter, ...(Array.isArray(change.frontmatter.people) ? {people:change.frontmatter.people.map(p=>({...p}))} : {}) };
    if (images?.length) {
      if (new Set(images.map((i) => i.field)).size !== images.length) throw fail("Only one image per field.", 400);
      assertSafePendingImages(images.map((i) => ({ filename: i.filename, base64: i.base64, placeholderUrl: "" })));
      const allowedField = change.target.type === "events" ? "poster" : change.target.type === "people" ? "photo" : null;
      for (const img of images) {
        const person = /^people\.([0-7])\.photo$/.exec(img.field);
        const nested = change.target.type === "hall-of-fame" && person && Array.isArray(fm.people) && fm.people[Number(person[1])] && typeof fm.people[Number(person[1])].name === "string";
        if (!nested && img.field !== allowedField) throw fail("This section doesn't take an uploaded image there.", 400);
        const ext = img.filename.toLowerCase().match(/\.(png|jpe?g|webp|gif)$/)![1];
        const name = `${change.slug}-${Date.now().toString(36)}${seq.n++}.${ext}`;
        uploads.push({ path: `apps/main-portal/public/uploads/sections/${change.target.scope}/${name}`, content: img.base64 });
        if(nested) fm.people![Number(person![1])].photo = `/uploads/sections/${change.target.scope}/${name}`;
        else fm[img.field] = `/uploads/sections/${change.target.scope}/${name}`;
      }
    }
    text = itemFileText(fm, change.body || "");
  } else {
    text = JSON.stringify(change.data, null, 2) + "\n";
  }
  if (text !== null) {
    const problems = sectionFileProblems(path, text);
    if (problems.length) throw fail(problems.slice(0, 3).join(" · "), 400);
    // No sections.json means "blogs only", so an empty list on a vertical without the file changes nothing.
    if (!onMain && change.mode === "config" && ((change.data as { sections?: unknown[] })?.sections ?? []).length === 0) {
      throw fail("Nothing changed: no sections are switched on yet.", 400);
    }
  }
  return {
    path,
    status: change.mode === "delete" ? "removed" : onMain ? "modified" : "added",
    text,
    uploads,
    unchanged: text !== null && !!onMain && onMain.text === text && uploads.length === 0,
  };
}

const itemName = (c: SectionChange) => ("slug" in c ? `“${c.slug}”` : "this change");

/**
 * Open a section request as the signed-in user. Either one `change` (any mode) or `changes`: many item
 * changes of one scope and type, saved as ONE request (one commit, one pull request). Everything is checked
 * (permission per item, schema, existence on main) before anything is written.
 */
export async function submitSectionChange(p: {
  token: string;
  login: string;
  displayName?: string;
  change?: SectionChange;
  changes?: BatchChange[];
  images?: SectionImage[];
  roles?: ClubRoles;
}): Promise<{ pullNumber: number; prUrl: string; branch: string; headSha: string; request: SectionRequest }> {
  const octokit = getOctokit(p.token);
  const roles = p.roles ?? (await getLiveClubRoles(true, { token: p.token }));
  let list: { change: SectionChange; images?: SectionImage[] }[];
  if (p.changes !== undefined) {
    if (!Array.isArray(p.changes) || p.changes.length === 0) throw fail("Nothing changed.", 400);
    if (p.changes.length > MAX_BATCH_CHANGES) throw fail(`A request may carry at most ${MAX_BATCH_CHANGES} changes. Save these first, then add the rest.`, 400);
    list = p.changes.map((c) => {
      if (!c || typeof c !== "object" || !c.target || typeof c.target !== "object") throw fail("Missing change.", 400);
      if (c.mode !== "save" && c.mode !== "delete") throw fail("Only items can be saved together; JSON sections are saved on their own.", 400);
      const { images, ...change } = c;
      if (images !== undefined && (!Array.isArray(images) || images.length > 8)) throw fail("Too many images.", 400);
      return { change: change as SectionChange, images };
    });
  } else if (p.change) {
    list = [{ change: p.change, images: p.images }];
  } else {
    throw fail("Missing change.", 400);
  }
  const batch = list.length > 1;

  // Same scope + type for all, every target real, no item twice (nothing is read or written yet).
  const paths = list.map((x) => changePath(x.change));
  if (new Set(paths).size !== paths.length) throw fail("The same item is in this request twice.", 400);
  const t0 = list[0].change.target;
  if (list.some((x) => x.change.target.scope !== t0.scope || x.change.target.type !== t0.type)) {
    throw fail("A request can only hold changes to one kind of item in one place.", 400);
  }
  // Permission (from main's roles) for EVERY item before anything is written.
  let role: SectionEditorRole | null = null;
  for (const [i, x] of list.entries()) {
    const check = classifySectionFiles([{ filename: paths[i], status: x.change.mode === "delete" ? "removed" : "modified" }]);
    if (!check.ok) throw fail(check.error, 400);
    const r = roleFor(roles, p.login, check);
    if (!r) {
      const team = check.kind === "content" ? check.team : undefined;
      throw fail(
        batch
          ? `You don't have access to edit ${itemName(x.change)}${team ? ` (team ${team})` : ""}. Take it out of this request, or ask your vertical's Head.`
          : "You don't have access to edit this section. Ask your vertical's Head.",
        403
      );
    }
    if (!role || ROLE_RANK.indexOf(r) > ROLE_RANK.indexOf(role)) role = r;
  }

  // Hall of Fame's whole-collection check and branch creation use the same immutable base.
  const hallBase = t0.type === "hall-of-fame" ? (await octokit.git.getRef({owner:OWNER,repo:REPO,ref:`heads/${MAIN}`})).data.object.sha : null;
  // Validate every change against main before writing.
  const seq = { n: 0 };
  // Read a few at a time; the first failure in list order is the one reported.
  const results = await mapWithConcurrency(list, GITHUB_FANOUT_LIMIT, async (x, i) => {
    try {
      return { ok: true as const, value: await prepareChange(octokit, x.change, paths[i], x.images, seq, hallBase ?? MAIN) };
    } catch (e) {
      return { ok: false as const, error: e as Error };
    }
  });
  const prepared: Prepared[] = [];
  for (const [i, r] of results.entries()) {
    if (!r.ok) {
      if (!batch) throw r.error;
      throw fail(`${itemName(list[i].change)}: ${r.error.message}`, (r.error as { status?: number }).status ?? 400);
    }
    prepared.push(r.value);
  }
  const keep = prepared.map((x, i) => ({ x, change: list[i].change })).filter((e) => !e.x.unchanged);
  if (keep.length === 0) throw fail("Nothing changed.", 400);
  const changed = keep.map((e) => e.x);
  if(hallBase) {
    const problems = await hallCollectionProblems(octokit,t0.scope,hallBase,changed);
    if(problems.length) throw fail(problems.join(" · "),400);
  }

  const files: { path: string; content: string | null; encoding?: "base64" }[] = [];
  for (const x of changed) {
    files.push({ path: x.path, content: x.text });
    for (const u of x.uploads) files.push({ path: u.path, content: u.content, encoding: "base64" });
  }
  if (files.length > MAX_SECTION_PR_FILES) throw fail(`A request may change at most ${MAX_SECTION_PR_FILES} files, pictures included. Save fewer changes at once.`, 400);

  // One commit on a fresh branch from main: the section file(s) (+ any new images).
  const ref = hallBase ? {object:{sha:hallBase}} : (await octokit.git.getRef({ owner: OWNER, repo: REPO, ref: `heads/${MAIN}` })).data;
  const { data: base } = await octokit.git.getCommit({ owner: OWNER, repo: REPO, commit_sha: ref.object.sha });
  const tree = [];
  for (const f of files) {
    if (f.content === null) {
      tree.push({ path: f.path, mode: "100644" as const, type: "blob" as const, sha: null });
    } else if (f.encoding === "base64") {
      const { data: blob } = await octokit.git.createBlob({ owner: OWNER, repo: REPO, content: f.content, encoding: "base64" });
      tree.push({ path: f.path, mode: "100644" as const, type: "blob" as const, sha: blob.sha });
    } else {
      tree.push({ path: f.path, mode: "100644" as const, type: "blob" as const, content: f.content });
    }
  }
  const { data: newTree } = await octokit.git.createTree({ owner: OWNER, repo: REPO, base_tree: base.tree.sha, tree });
  const first = keep[0].change;
  const scopeTag = first.target.scope;
  const prefix = changed.every((x) => x.status === "removed") ? "chore" : "feat";
  let what: string;
  if (changed.length > 1) {
    const count = (s: Prepared["status"]) => changed.filter((x) => x.status === s).length;
    const parts = (["added", "modified", "removed"] as const).filter((s) => count(s)).map((s) => `${verb(s)} ${count(s)}`);
    what = `update ${SECTION_TYPES[first.target.type as SectionType].label.toLowerCase()}: ${parts.join(", ")}`;
  } else {
    const label = first.mode === "config" ? "sections" : SECTION_TYPES[first.target.type].label.toLowerCase();
    what = first.mode === "config" || first.mode === "json" ? `update ${label}` : `${verb(changed[0].status)} ${label} ${first.slug}`;
  }
  const { data: commit } = await octokit.git.createCommit({
    owner: OWNER,
    repo: REPO,
    message: `${prefix}(${scopeTag}): ${what} [skip vercel]`,
    tree: newTree.sha,
    parents: [ref.object.sha],
    author: { name: p.displayName || p.login, email: `${p.login}@users.noreply.github.com` },
  });
  const stamp = Date.now().toString().slice(-6);
  const branch =
    changed.length > 1
      ? `section/${scopeTag}/${first.target.type}-batch-${stamp}`
      : `section/${scopeTag}/${first.mode === "config" ? "sections" : first.target.type}${first.mode === "save" || first.mode === "delete" ? `-${first.slug}` : ""}-${stamp}`.slice(0, 120);
  if (!SECTION_BRANCH_RE.test(branch)) throw fail("Couldn't name the request branch.", 500);
  await octokit.git.createRef({ owner: OWNER, repo: REPO, ref: `refs/heads/${branch}`, sha: commit.sha });
  let pr;
  try {
    ({ data: pr } = await octokit.pulls.create({
      owner: OWNER,
      repo: REPO,
      head: branch,
      base: MAIN,
      title: `${prefix}(${scopeTag}): ${what}`,
      body: `Section change from CMS Studio by @${p.login} (${role}).\n\nIt is published from the Studio's Sections screen once the site checks pass. Changing this branch on GitHub blocks publishing; withdraw it and make the change in the Studio instead.

<!-- cms-section-seal:${studioSeal(branch, commit.sha)} -->`,
    }));
  } catch (err) {
    // No PR means nothing would ever clean this branch up: remove it (best effort).
    try {
      await octokit.git.deleteRef({ owner: OWNER, repo: REPO, ref: `heads/${branch}` });
    } catch {
      // best effort
    }
    throw err;
  }
  const statusOf = new Map(changed.map((x) => [x.path, x.status]));
  const written = classifySectionFiles(files.map((f) => ({ filename: f.path, status: statusOf.get(f.path) ?? "added" })));
  const request: SectionRequest = {
    pullNumber: pr.number,
    title: pr.title,
    author: p.login,
    branch,
    headSha: commit.sha,
    url: pr.html_url,
    createdAt: pr.created_at,
    check: written,
    ci: "waiting",
    ciMessage: null,
  };
  return { pullNumber: pr.number, prUrl: pr.html_url, branch, headSha: commit.sha, request };
}

export interface SectionRequest {
  pullNumber: number;
  title: string;
  author: string;
  branch: string;
  headSha: string;
  url: string;
  createdAt: string;
  check: SectionChangeCheck;
  /** Site checks on the request's current version: ready to publish, still waiting, or failed. */
  ci: "ready" | "waiting" | "failed";
  ciMessage: string | null;
}

/**
 * A cheap, safe-side guess made from the branch name alone (section/<scope>/<type>-<id>): could `login` possibly be
 * allowed to see a request for this scope? False means they surely can't, so no file list is read for it.
 */
export function couldSeeSectionScope(roles: ClubRoles, login: string, scope: string): boolean {
  const me = login.toLowerCase();
  const has = (list: string[] | undefined) => (list || []).some((u) => u.toLowerCase() === me);
  if (has(roles.superadmins)) return true;
  if (scope === "club") return has(roles.pr_heads) || has(roles.office_bearers) || Object.values(roles.club_section_editors || {}).some(has) || Object.values(roles.vertical_heads || {}).some(has);
  if (has(roles.vertical_heads?.[scope])) return true;
  return Object.values(roles.section_editors?.[scope] || {}).some(has);
}

/**
 * Open section requests the user may see: their own, plus any they could publish. Pass `openPulls` when the pull
 * request list was already read (the watchers share one list call). A request only gets its file list read when it
 * is the user's own or its scope could be theirs; the per-request reads run a few at a time.
 */
export async function listSectionRequests(token: string, login: string, roles: ClubRoles, openPulls?: Awaited<ReturnType<typeof listOpenPulls>>): Promise<SectionRequest[]> {
  const octokit = getOctokit(token);
  const prs = openPulls ?? (await listOpenPulls(token));
  const candidates = prs.filter((pr) => {
    const m = SECTION_BRANCH_RE.exec(pr.head.ref);
    if (!m || pr.head.repo?.full_name !== `${OWNER}/${REPO}`) return false;
    const mine = (pr.user?.login || "").toLowerCase() === login.toLowerCase();
    return mine || couldSeeSectionScope(roles, login, m[1]);
  });
  const found = await mapWithConcurrency(candidates, GITHUB_FANOUT_LIMIT, async (pr): Promise<SectionRequest | null> => {
    const files = await octokit.paginate(octokit.pulls.listFiles, { owner: OWNER, repo: REPO, pull_number: pr.number, per_page: 100 });
    const check = classifySectionFiles(files);
    const mine = (pr.user?.login || "").toLowerCase() === login.toLowerCase();
    if (!mine && !(check.ok && roleFor(roles, login, check))) return null;
    const ciMessage = await ciProblem(octokit, pr.head.sha);
    return {
      ci: ciStateFromMessage(ciMessage),
      ciMessage,
      pullNumber: pr.number,
      title: pr.title,
      author: pr.user?.login || "",
      branch: pr.head.ref,
      headSha: pr.head.sha,
      url: pr.html_url,
      createdAt: pr.created_at,
      check,
    };
  });
  return found.filter((r): r is SectionRequest => r !== null);
}

/** Publish a section request. Every check runs again here; see the file header. */
export async function publishSectionRequest(p: {
  token: string;
  login: string;
  pullNumber: number;
  expectedHeadSha: string;
  roles?: ClubRoles;
}): Promise<{ status: number; message: string; code?: PublishCode }> {
  const octokit = getOctokit(p.token);
  const { data: pr } = await octokit.pulls.get({ owner: OWNER, repo: REPO, pull_number: p.pullNumber });
  if (pr.state !== "open") return { status: 409, message: pr.merged ? "This request was already published (merged on GitHub)." : "This request is already closed.", code: "closed" };
  if (pr.base.ref !== MAIN || pr.head.repo?.full_name !== `${OWNER}/${REPO}` || !SECTION_BRANCH_RE.test(pr.head.ref)) {
    return { status: 400, message: "This isn't a section request made by the Studio." };
  }
  if (!p.expectedHeadSha || pr.head.sha !== p.expectedHeadSha) {
    return { status: 409, message: "This request changed since you opened it. Reload and check it again.", code: "stale" };
  }
  const headSha = pr.head.sha;
  const files = await octokit.paginate(octokit.pulls.listFiles, { owner: OWNER, repo: REPO, pull_number: p.pullNumber, per_page: 100 });
  const commits = await octokit.paginate(octokit.pulls.listCommits, { owner: OWNER, repo: REPO, pull_number: p.pullNumber, per_page: 100 });
  const listing = assertCompletePRListing(pr, files.length, commits.length);
  if (listing) return { status: 400, message: listing };
  const check = classifySectionFiles(files);
  if (!check.ok) return { status: 400, message: check.error };
  if (SECTION_BRANCH_RE.exec(pr.head.ref)![1] !== check.scope) {
    return { status: 400, message: "This request's branch doesn't match what it changes." };
  }

  // Permissions from main right now: the publisher and everyone who changed the request.
  const roles = p.roles ?? (await getLiveClubRoles(true, { token: p.token }));
  const role = roleFor(roles, p.login, check);
  if (!role) return { status: 403, message: "You don't have access to publish this section." };
  // The version must be exactly the one the Studio made: one commit, signed with a server-only key in the PR
  // body. Commit author names can be forged by anyone who can push, so they are never trusted; any push
  // after the Studio's commit changes the head and voids the seal.
  if (commits.length !== 1 || !hasValidSeal(pr.body, pr.head.ref, headSha)) {
    return { status: 403, message: "This request was changed outside the Studio, so it can't be published. Withdraw it and make the change again.", code: "changed-outside" };
  }
  const prAuthor = pr.user?.login || "";
  if (!prAuthor) return { status: 403, message: "@unknown made this request but isn't allowed to edit this section now, so it can't be published." };
  if (!roleFor(roles, prAuthor, check)) {
    const who = check.kind === "content" ? deniedItem(roles, prAuthor, check) : null;
    return {
      status: 403,
      message: `@${prAuthor} made this request but isn't allowed to edit ${who ? `${who.slug ? `“${who.slug}”${who.team ? ` (team ${who.team})` : ""}` : "this section"}` : "this section"} now, so it can't be published.`,
    };
  }

  // The exact content being published must be valid (CI also checks, but this runs on trusted code).
  const entries = check.kind === "content" ? check.items : [{ path: check.path, status: check.status, slug: undefined as string | undefined }];
  const toRead = entries.filter((it) => it.status !== "removed");
  const read = await mapWithConcurrency(toRead, GITHUB_FANOUT_LIMIT, (it) => readAt(octokit, it.path, headSha));
  /** Picture paths the added/edited items point at (their poster / photo field). */
  const usedImages = new Set<string>();
  for (const [i, it] of toRead.entries()) {
    const file = read[i];
    const name = it.slug ? `“${it.slug}”: ` : "";
    if (!file) return { status: 409, message: `${name}Couldn't read this request's file.` };
    const problems = sectionFileProblems(it.path, file.text);
    if (problems.length) return { status: 409, message: `${name}This change isn't valid: ${problems.slice(0, 3).join(" · ")}` };
    if (check.kind === "content" && SECTION_TYPES[check.type].kind === "items") {
      const fm = safeMatter(file.text).data;
      for (const field of ["poster", "photo"]) if (typeof fm[field] === "string") usedImages.add(fm[field] as string);
      if(check.type === "hall-of-fame" && Array.isArray(fm.people)) for(const person of fm.people) if(typeof person.photo === "string") usedImages.add(person.photo);
    }
  }
  // New images: real pictures within the size limit, and each one is the poster/photo of an added or edited item.
  for (const up of check.uploads) {
    const b64 = await readBase64At(octokit, up, headSha);
    try {
      assertSafePendingImages([{ filename: up, base64: b64 ?? "", placeholderUrl: "" }]);
    } catch {
      return { status: 409, message: `${up.split("/").pop()} isn't a valid image (JPG, PNG, WebP or GIF up to 3 MB).` };
    }
    const ref = up.replace("apps/main-portal/public", "");
    if (!usedImages.has(ref)) {
      return { status: 409, message: `${up.split("/").pop()} is added but not used by ${entries.length > 1 ? "any item in this request" : "this item"}.` };
    }
  }
  // Nothing in the request may have changed on main since it was opened (every file; one comparison for all).
  const stale = await changedOnMainSinceBranchingMany(octokit, entries.map((e) => e.path), headSha);
  if (stale) {
    const it = entries.find((e) => e.path === stale.path);
    return { status: 409, message: it?.slug ? `“${it.slug}”: ${stale.message}` : stale.message, code: "stale" };
  }
  const ci = await ciProblem(octokit, headSha, { requireSuccess: true });
  if (ci) return { status: 409, message: ci, code: ciStateFromMessage(ci) === "failed" ? "ci-failed" : "ci-waiting" };

  const publishToken = process.env.CMS_PUBLISH_TOKEN || process.env.GITHUB_ADMIN_TOKEN;
  if (!publishToken) return { status: 503, message: "Publishing isn't set up on this server yet (missing publish token). Ask the site owner." };
  const label = check.kind === "config" ? "sections" : SECTION_TYPES[check.type].label.toLowerCase();
  const allRemoved = entries.every((e) => e.status === "removed");
  const what =
    check.kind === "content" && check.items.length > 1
      ? `update ${label} (${check.items.length} changes)`
      : check.kind === "content" && check.slug
        ? `${check.status === "removed" ? "remove" : "update"} ${label} ${check.slug}`
        : `update ${label}`;
  const subject = `${allRemoved ? "chore" : "feat"}(${check.scope}): ${what} (#${p.pullNumber})`;
  const writer = getOctokit(publishToken);
  const isHall = check.kind === "content" && check.type === "hall-of-fame";
  const lockRef = `tags/cms-hall-of-fame-lock-${check.scope}`;
  let locked = false;
  try {
    if(isHall) {
      // Git ref creation is exclusive across CMS instances. Never steal a lock on a time-based guess.
      try {
        await writer.git.createRef({owner:OWNER,repo:REPO,ref:`refs/${lockRef}`,sha:headSha});
        locked = true;
      } catch(e) {
        if((e as {status?:number}).status === 422) return {status:409,message:"Another Hall of Fame publish is in progress. Retry when it finishes. If this persists, ask a Superadmin to check the publish lock."};
        throw e;
      }
      const latestStale = await changedOnMainSinceBranchingMany(writer,entries.map(e=>e.path),headSha);
      if(latestStale) return {status:409,message:latestStale.message,code:"stale"};
      const mainSha = (await writer.git.getRef({owner:OWNER,repo:REPO,ref:`heads/${MAIN}`})).data.object.sha;
      const changes = entries.map(it=>({path:it.path,text:it.status === "removed" ? null : read[toRead.findIndex(r=>r.path===it.path)]!.text}));
      const problems = await hallCollectionProblems(writer,check.scope,mainSha,changes);
      if(problems.length) return {status:409,message:problems.join(" · ")};
    }
    const { data: merged } = await writer.pulls.merge({
      owner: OWNER,
      repo: REPO,
      pull_number: p.pullNumber,
      sha: headSha,
      merge_method: "squash",
      commit_title: subject,
      commit_message: `Authored-by: @${prAuthor} <${prAuthor}@users.noreply.github.com>\nPublished-by: @${p.login} <${p.login}@users.noreply.github.com> (${role})`,
    });
    if (!merged.merged) return { status: 409, message: `GitHub did not publish it: ${merged.message}` };
  } catch (e) {
    const status = (e as { status?: number }).status;
    return { status: status && status >= 400 && status < 500 ? status : 502, message: (e as Error).message };
  } finally {
    if(locked) {
      try { await writer.git.deleteRef({owner:OWNER,repo:REPO,ref:lockRef}); }
      catch(e) { console.error("Hall of Fame publish lock needs manual cleanup:",lockRef,e); }
    }
  }
  try {
    await octokit.issues.createComment({
      owner: OWNER,
      repo: REPO,
      issue_number: p.pullNumber,
      body: `### ✅ Published by @${p.login} (${role})\nSection change published from CMS Studio. Version: \`${headSha.slice(0, 7)}\`.`,
    });
  } catch {
    // the merge trailer records it
  }
  try {
    await octokit.git.deleteRef({ owner: OWNER, repo: REPO, ref: `heads/${pr.head.ref}` });
  } catch {
    // branch cleanup is best-effort
  }
  return { status: 200, message: "Published. The site updates within a few minutes." };
}

/** Close a section request without publishing: its author, or anyone who may edit that section. */
export async function withdrawSectionRequest(p: { token: string; login: string; pullNumber: number; roles?: ClubRoles }): Promise<{ status: number; message: string; code?: PublishCode }> {
  const octokit = getOctokit(p.token);
  const { data: pr } = await octokit.pulls.get({ owner: OWNER, repo: REPO, pull_number: p.pullNumber });
  if (pr.state !== "open") return { status: 409, message: pr.merged ? "This request was already published (merged on GitHub)." : "This request is already closed.", code: "closed" };
  if (pr.base.ref !== MAIN || pr.head.repo?.full_name !== `${OWNER}/${REPO}` || !SECTION_BRANCH_RE.test(pr.head.ref)) {
    return { status: 400, message: "This isn't a section request made by the Studio." };
  }
  if ((pr.user?.login || "").toLowerCase() !== p.login.toLowerCase()) {
    const roles = p.roles ?? (await getLiveClubRoles(true, { token: p.token }));
    const files = await octokit.paginate(octokit.pulls.listFiles, { owner: OWNER, repo: REPO, pull_number: p.pullNumber, per_page: 100 });
    const check = classifySectionFiles(files);
    if (!check.ok || !roleFor(roles, p.login, check)) return { status: 403, message: "You can only withdraw your own requests, or ones in a section you can edit." };
  }
  await octokit.issues.createComment({ owner: OWNER, repo: REPO, issue_number: p.pullNumber, body: `### ↩️ Withdrawn by @${p.login}\nNothing was published.` });
  await octokit.pulls.update({ owner: OWNER, repo: REPO, pull_number: p.pullNumber, state: "closed" });
  try {
    await octokit.git.deleteRef({ owner: OWNER, repo: REPO, ref: `heads/${pr.head.ref}` });
  } catch {
    // best-effort
  }
  return { status: 200, message: "Request withdrawn." };
}

/** Current published content of a section (from main), for the editor. */
/** Custom blocks a vertical's portal app declares, from main. Never fails the Sections screen: a bad file means none. */
export async function readCustomSections(octokit: Octokit, vertical: string): Promise<{ type: string; title: string }[]> {
  try {
    const registry = await readAt(octokit, "content/club/portals.json", MAIN);
    const portals = registry ? (JSON.parse(registry.text) as { vertical?: string; appDir?: string }[]) : [];
    const appDir = portals.find((p) => p?.vertical === vertical)?.appDir;
    if (!appDir || !/^apps\/[a-z0-9-]+$/.test(appDir)) return [];
    const file = await readAt(octokit, customSectionsPath(appDir), MAIN);
    return file ? validateCustomSections(JSON.parse(file.text)).sections : [];
  } catch {
    return [];
  }
}

export async function readSectionFromMain(token: string, target: SectionTarget | { scope: string; type: "sections" }): Promise<unknown> {
  const octokit = getOctokit(token);
  if (target.type === "sections") {
    const f = await readAt(octokit, target.scope === "club" ? CLUB_CONFIG_PATH : `content/verticals/${target.scope}/sections.json`, MAIN);
    const config = f ? parseOnMain(f.text, "sections.json") : { version: 1, sections: [] };
    if (target.scope === "club" || !config || typeof config !== "object") return config;
    // The portal's own blocks (apps/<portal>/custom-sections.json): offered as rows the Head can switch on and move.
    return { ...(config as object), custom: await readCustomSections(octokit, target.scope) };
  }
  const t = target as SectionTarget;
  const base = sectionPath(t.scope, t.type, t.team);
  if (!base) throw fail("Unknown section.", 400);
  if (SECTION_TYPES[t.type].kind === "json") {
    const f = await readAt(octokit, base, MAIN);
    return f ? parseOnMain(f.text, SECTION_TYPES[t.type].file || "file") : null;
  }
  let listing: unknown = [];
  try {
    ({ data: listing } = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path: base.replace(/\/$/, ""), ref: MAIN }));
  } catch (e) {
    if ((e as { status?: number }).status !== 404) throw e;
  }
  const names = (Array.isArray(listing) ? listing : []).filter((f: { name: string; type: string }) => f.type === "file" && f.name.endsWith(".md")).slice(0, 200);
  const items = await Promise.all(
    names.map(async (f: { name: string; path: string }) => {
      const file = await readAt(octokit, f.path, MAIN);
      if (!file) return null;
      return { slug: f.name.slice(0, -3), ...itemFromText(file.text) };
    })
  );
  return items.filter(Boolean);
}
