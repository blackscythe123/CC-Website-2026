// CMS-managed portal sections (docs/designs/vertical-sections.md v1.1): every change is a pull request on a
// `section/<scope>/<type>-<id>` branch, published straight away by someone allowed to edit that section
// once every check passes. Never a direct push to main.
//
// Publishing re-verifies everything against main at that moment (never the PR branch): the file allowlist,
// the editor's live permission, every contributor's permission, the content schema at the exact commit,
// "nothing newer on main" and green CI. The merge then uses the publish token (GitHub never counts an
// approval from the PR's opener) and records `Section-edited-by` on main.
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
  type SectionType,
} from "@coding-club/content-schema/sections";
import {
  assertCompletePRListing,
  assertSafePendingImages,
  changedOnMainSinceBranching,
  ciProblem,
  getOctokit,
} from "./github";
import { getLiveClubRoles, type ClubRoles } from "./roles";
import { canManageSections, sectionEditorRole, type SectionEditorRole, type SectionTarget } from "./sections-auth";
import { OWNER, REPO, MAIN_BRANCH } from "@/lib/repo";

const MAIN = MAIN_BRANCH;

export const SECTION_BRANCH_RE = /^section\/(club|[a-z0-9-]+)\/[a-z0-9-]+$/;
const CONFIG_PATH_RE = /^content\/verticals\/([a-z0-9-]+)\/sections\.json$/;
const SECTION_UPLOAD_RE = /^apps\/main-portal\/public\/uploads\/sections\/(club|[a-z0-9-]+)\/[a-z0-9][a-z0-9_-]*\.(?:png|jpe?g|webp|gif)$/;
const MAX_SECTION_PR_FILES = 6;

type PRFile = { filename: string; status?: string };
export type SectionChangeCheck =
  | { ok: true; kind: "config"; scope: string; path: string; status?: string; uploads: string[] }
  | { ok: true; kind: "content"; scope: string; type: SectionType; team?: string; slug?: string; path: string; status?: string; uploads: string[] }
  | { ok: false; error: string };

/**
 * A section request changes exactly one section file (one item, one JSON section file, or sections.json)
 * plus, for an added/edited item, newly added images in that scope's upload folder. Nothing else.
 */
export function classifySectionFiles(files: PRFile[]): SectionChangeCheck {
  if (files.length === 0) return { ok: false, error: "This request doesn't change anything." };
  if (files.length > MAX_SECTION_PR_FILES) return { ok: false, error: `A section request may change at most ${MAX_SECTION_PR_FILES} files.` };
  const uploads = files.filter((f) => SECTION_UPLOAD_RE.test(f.filename));
  const rest = files.filter((f) => !SECTION_UPLOAD_RE.test(f.filename));
  if (rest.length !== 1) return { ok: false, error: "A section request must change exactly one section file." };
  const main = rest[0];
  if (main.status !== undefined && !["added", "modified", "removed"].includes(main.status)) {
    return { ok: false, error: "Section files can't be renamed or copied through the CMS." };
  }
  if (uploads.some((u) => u.status !== undefined && u.status !== "added")) {
    return { ok: false, error: "A section request may only add new images, never change or remove existing ones." };
  }
  const cfg = CONFIG_PATH_RE.exec(main.filename);
  if (cfg) {
    if (uploads.length) return { ok: false, error: "Changing which sections are shown can't include images." };
    if (main.status === "removed") return { ok: false, error: "Turn sections off instead of deleting sections.json." };
    if (!parseSectionPath(`content/verticals/${cfg[1]}/leaderboard.json`)) return { ok: false, error: `Unknown vertical '${cfg[1]}'.` };
    return { ok: true, kind: "config", scope: cfg[1], path: main.filename, status: main.status, uploads: [] };
  }
  const where = parseSectionPath(main.filename);
  if (!where) return { ok: false, error: `${main.filename} is not a section file the CMS manages.` };
  if (uploads.length) {
    if (main.status === "removed") return { ok: false, error: "A removal can't include images." };
    if (where.type !== "events" && where.type !== "people") return { ok: false, error: "Only events and people can include uploaded images." };
    if (uploads.some((u) => SECTION_UPLOAD_RE.exec(u.filename)![1] !== where.scope)) {
      return { ok: false, error: "Images must be added to this section's own upload folder." };
    }
  }
  return { ok: true, kind: "content", ...where, path: main.filename, status: main.status, uploads: uploads.map((u) => u.filename) };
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
    if (cfg) return validateSectionsConfig(JSON.parse(text)).errors;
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

/** Who may change this file: section editors for content; the Head or a Superadmin for sections.json. */
function roleFor(roles: ClubRoles, login: string, check: Extract<SectionChangeCheck, { ok: true }>): SectionEditorRole | null {
  if (check.kind === "config") {
    if (!canManageSections(roles, login, check.scope)) return null;
    return roles.superadmins.some((s) => s.toLowerCase() === login.toLowerCase()) ? "superadmin" : "vertical_head";
  }
  return sectionEditorRole(roles, login, { scope: check.scope, type: check.type, team: check.team });
}

export type SectionChange =
  | { target: SectionTarget; mode: "save"; slug: string; frontmatter: Record<string, unknown>; body?: string; create: boolean }
  | { target: SectionTarget; mode: "delete"; slug: string }
  | { target: SectionTarget; mode: "json"; data: unknown }
  | { target: { scope: string; type: "sections" }; mode: "config"; data: unknown };

export interface SectionImage {
  /** Top-level frontmatter field the image goes into (poster, photo). */
  field: "poster" | "photo";
  filename: string;
  base64: string;
}

/** The repo path a change writes, after checking the target is real. */
export function changePath(change: SectionChange): string {
  if (change.mode === "config") {
    if (!sectionPath(change.target.scope, "leaderboard")) throw fail("Sections can only be set for a vertical.", 400);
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

/** Open a section request (one change) as the signed-in user. Returns the PR to publish. */
export async function submitSectionChange(p: {
  token: string;
  login: string;
  displayName?: string;
  change: SectionChange;
  images?: SectionImage[];
  roles?: ClubRoles;
}): Promise<{ pullNumber: number; prUrl: string; branch: string; headSha: string; request: SectionRequest }> {
  const octokit = getOctokit(p.token);
  const roles = p.roles ?? (await getLiveClubRoles(true, { token: p.token }));
  const { change } = p;
  const path = changePath(change);

  // Permission (from main's roles) before anything is written.
  const check = classifySectionFiles([{ filename: path, status: change.mode === "delete" ? "removed" : "modified" }]);
  if (!check.ok) throw fail(check.error, 400);
  const role = roleFor(roles, p.login, check);
  if (!role) throw fail("You don't have access to edit this section. Ask your vertical's Head.", 403);

  const onMain = await readAt(octokit, path, MAIN);
  let text: string | null = null;
  const files: { path: string; content: string | null; encoding?: "base64" }[] = [];
  if (change.mode === "delete") {
    if (!onMain) throw fail("That item isn't published, so there is nothing to remove.", 404);
  } else if (change.mode === "save") {
    if (change.create && onMain) throw fail(`An item called "${change.slug}" already exists. Pick another short name, or edit it.`, 409);
    if (!change.create && !onMain) throw fail(`"${change.slug}" isn't published, so it can't be edited.`, 404);
    if (!change.frontmatter || typeof change.frontmatter !== "object" || Array.isArray(change.frontmatter)) throw fail("Missing the item's fields.", 400);
    if (change.body !== undefined && typeof change.body !== "string") throw fail("The text must be plain text.", 400);
    for (const k of Object.keys(change.frontmatter)) if (!/^[A-Za-z][A-Za-z0-9]{0,39}$/.test(k)) throw fail("Unknown field in this item.", 400);
    const fm = { ...change.frontmatter };
    if (p.images?.length) {
      if (new Set(p.images.map((i) => i.field)).size !== p.images.length) throw fail("Only one image per field.", 400);
      assertSafePendingImages(p.images.map((i) => ({ filename: i.filename, base64: i.base64, placeholderUrl: "" })));
      const allowedField = change.target.type === "events" ? "poster" : change.target.type === "people" ? "photo" : null;
      for (const [i, img] of p.images.entries()) {
        if (img.field !== allowedField) throw fail("This section doesn't take an uploaded image there.", 400);
        const ext = img.filename.toLowerCase().match(/\.(png|jpe?g|webp|gif)$/)![1];
        const name = `${change.slug}-${Date.now().toString(36)}${i}.${ext}`;
        files.push({ path: `apps/main-portal/public/uploads/sections/${change.target.scope}/${name}`, content: img.base64, encoding: "base64" });
        fm[img.field] = `/uploads/sections/${change.target.scope}/${name}`;
      }
    }
    text = itemFileText(fm, change.body || "");
  } else {
    text = JSON.stringify(change.data, null, 2) + "\n";
  }
  if (text !== null) {
    const problems = sectionFileProblems(path, text);
    if (problems.length) throw fail(problems.slice(0, 3).join(" · "), 400);
    if (onMain && onMain.text === text && files.length === 0) throw fail("Nothing changed.", 400);
    // No sections.json means "blogs only", so an empty list on a vertical without the file changes nothing.
    if (!onMain && change.mode === "config" && ((change.data as { sections?: unknown[] })?.sections ?? []).length === 0) {
      throw fail("Nothing changed: no sections are switched on yet.", 400);
    }
  }
  files.unshift({ path, content: text });

  // One commit on a fresh branch from main: the section file (+ any new images).
  const { data: ref } = await octokit.git.getRef({ owner: OWNER, repo: REPO, ref: `heads/${MAIN}` });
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
  const label = change.mode === "config" ? "sections" : SECTION_TYPES[change.target.type].label.toLowerCase();
  const what = change.mode === "config" || change.mode === "json" ? `update ${label}` : `${change.mode === "delete" ? "remove" : change.create ? "add" : "edit"} ${label} ${change.slug}`;
  const scopeTag = change.target.scope;
  const { data: commit } = await octokit.git.createCommit({
    owner: OWNER,
    repo: REPO,
    message: `${change.mode === "delete" ? "chore" : "feat"}(${scopeTag}): ${what} [skip vercel]`,
    tree: newTree.sha,
    parents: [ref.object.sha],
    author: { name: p.displayName || p.login, email: `${p.login}@users.noreply.github.com` },
  });
  const slugPart = change.mode === "save" || change.mode === "delete" ? `-${change.slug}` : "";
  const branch = `section/${scopeTag}/${change.mode === "config" ? "sections" : change.target.type}${slugPart}-${Date.now().toString().slice(-6)}`.slice(0, 120);
  if (!SECTION_BRANCH_RE.test(branch)) throw fail("Couldn't name the request branch.", 500);
  await octokit.git.createRef({ owner: OWNER, repo: REPO, ref: `refs/heads/${branch}`, sha: commit.sha });
  let pr;
  try {
    ({ data: pr } = await octokit.pulls.create({
    owner: OWNER,
    repo: REPO,
    head: branch,
    base: MAIN,
    title: `${change.mode === "delete" ? "chore" : "feat"}(${scopeTag}): ${what}`,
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
  const written = classifySectionFiles(
    files.map((f, i) => ({ filename: f.path, status: i === 0 ? (change.mode === "delete" ? "removed" : onMain ? "modified" : "added") : "added" }))
  );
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

/** Open section requests the user may see: their own, plus any they could publish. */
export async function listSectionRequests(token: string, login: string, roles: ClubRoles): Promise<SectionRequest[]> {
  const octokit = getOctokit(token);
  const prs = await octokit.paginate(octokit.pulls.list, { owner: OWNER, repo: REPO, state: "open", base: MAIN, per_page: 100 });
  const out: SectionRequest[] = [];
  for (const pr of prs) {
    if (!SECTION_BRANCH_RE.test(pr.head.ref) || pr.head.repo?.full_name !== `${OWNER}/${REPO}`) continue;
    const files = await octokit.paginate(octokit.pulls.listFiles, { owner: OWNER, repo: REPO, pull_number: pr.number, per_page: 100 });
    const check = classifySectionFiles(files);
    const mine = (pr.user?.login || "").toLowerCase() === login.toLowerCase();
    if (!mine && !(check.ok && roleFor(roles, login, check))) continue;
    const ciMessage = await ciProblem(octokit, pr.head.sha);
    out.push({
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
    });
  }
  return out;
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
  if (pr.state !== "open") return { status: 400, message: "This request is not open." };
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
  if (!prAuthor || !roleFor(roles, prAuthor, check)) {
    return { status: 403, message: `@${prAuthor || "unknown"} made this request but isn't allowed to edit this section now, so it can't be published.` };
  }

  // The exact content being published must be valid (CI also checks, but this runs on trusted code).
  if (check.status !== "removed") {
    const file = await readAt(octokit, check.path, headSha);
    if (!file) return { status: 409, message: "Couldn't read this request's file." };
    const problems = sectionFileProblems(check.path, file.text);
    if (problems.length) return { status: 409, message: `This change isn't valid: ${problems.slice(0, 3).join(" · ")}` };
    // New images: real pictures within the size limit, and each one actually used by this item.
    for (const up of check.uploads) {
      const b64 = await readBase64At(octokit, up, headSha);
      try {
        assertSafePendingImages([{ filename: up, base64: b64 ?? "", placeholderUrl: "" }]);
      } catch {
        return { status: 409, message: `${up.split("/").pop()} isn't a valid image (JPG, PNG, WebP or GIF up to 3 MB).` };
      }
      if (!file.text.includes(up.replace("apps/main-portal/public", ""))) {
        return { status: 409, message: `${up.split("/").pop()} is added but not used by this item.` };
      }
    }
  }
  const stale = await changedOnMainSinceBranching(octokit, check.path, headSha);
  if (stale) return { status: 409, message: stale, code: "stale" };
  const ci = await ciProblem(octokit, headSha, { requireSuccess: true });
  if (ci) return { status: 409, message: ci, code: ciStateFromMessage(ci) === "failed" ? "ci-failed" : "ci-waiting" };

  const publishToken = process.env.CMS_PUBLISH_TOKEN || process.env.GITHUB_ADMIN_TOKEN;
  if (!publishToken) return { status: 503, message: "Publishing isn't set up on this server yet (missing publish token). Ask the site owner." };
  const label = check.kind === "config" ? "sections" : SECTION_TYPES[check.type].label.toLowerCase();
  const what =
    check.kind === "content" && check.slug ? `${check.status === "removed" ? "remove" : "update"} ${label} ${check.slug}` : `update ${label}`;
  const subject = `${check.status === "removed" ? "chore" : "feat"}(${check.scope}): ${what} (#${p.pullNumber})`;
  try {
    const { data: merged } = await getOctokit(publishToken).pulls.merge({
      owner: OWNER,
      repo: REPO,
      pull_number: p.pullNumber,
      sha: headSha,
      merge_method: "squash",
      commit_title: subject,
      commit_message: `Authored-by: @${prAuthor} <${prAuthor}@users.noreply.github.com>\nSection-edited-by: @${p.login} <${p.login}@users.noreply.github.com> (${role})`,
    });
    if (!merged.merged) return { status: 409, message: `GitHub did not publish it: ${merged.message}` };
  } catch (e) {
    const status = (e as { status?: number }).status;
    return { status: status && status >= 400 && status < 500 ? status : 502, message: (e as Error).message };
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
export async function withdrawSectionRequest(p: { token: string; login: string; pullNumber: number; roles?: ClubRoles }): Promise<{ status: number; message: string }> {
  const octokit = getOctokit(p.token);
  const { data: pr } = await octokit.pulls.get({ owner: OWNER, repo: REPO, pull_number: p.pullNumber });
  if (pr.state !== "open") return { status: 400, message: "This request is already closed." };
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
export async function readSectionFromMain(token: string, target: SectionTarget | { scope: string; type: "sections" }): Promise<unknown> {
  const octokit = getOctokit(token);
  if (target.type === "sections") {
    const f = await readAt(octokit, `content/verticals/${target.scope}/sections.json`, MAIN);
    return f ? parseOnMain(f.text, "sections.json") : { version: 1, sections: [] };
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
      const parsed = safeMatter(file.text);
      const data = Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [k, v instanceof Date ? v.toISOString().slice(0, 10) : v]));
      return { slug: f.name.slice(0, -3), frontmatter: data, body: parsed.content.trim() };
    })
  );
  return items.filter(Boolean);
}
