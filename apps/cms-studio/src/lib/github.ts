import { Octokit } from "@octokit/rest";
import matter from "gray-matter";
import { safeMatter } from "@coding-club/content-schema/frontmatter";
import { GITHUB_FANOUT_LIMIT, mapWithConcurrency } from "@/lib/concurrency";
import { parsePlacement, placementErrors, placementLabel, trackEditProblems, validateTrack, TRACK_SLUG_RE, TRACK_VERTICALS, type Placement, type Track } from "@coding-club/content-schema/tracks";
import { OWNER as REPO_OWNER, REPO as REPO_NAME, MAIN_BRANCH } from "@/lib/repo";


export function getOctokit(token: string): Octokit {
  return new Octokit({ auth: token });
}

export interface PendingImage {
  filename: string;
  base64: string;
  placeholderUrl: string;
}

export interface CreateDraftParams {
  token: string;
  authorUsername: string;
  authorDisplayName: string;
  vertical: string;
  slug: string;
  title: string;
  summary: string;
  coverImage?: string;
  targetPortals?: string[];
  tags: string[];
  markdownBody: string;
  pendingImages?: PendingImage[];
  pullNumber?: number;
  existingBranch?: string;
  /** Learning-track placement: an object sets it, null removes it, undefined keeps what the PR already has. */
  placement?: Placement | null;
  /** Open an edit PR for an article that is already published (same vertical + slug; keeps byline and date). */
  editPublished?: boolean;
  /** For revisions: the PR head the author loaded; a different head means someone else pushed meanwhile. */
  expectedHeadSha?: string;
}

export interface DraftResult {
  pullNumber: number;
  prUrl: string;
  branch: string;
}

const ALLOWED_VERTICALS = [
  "ai-ml",
  "ar-vr-game-dev",
  "competitive-programming",
  "cybersecurity",
  "ssnhacks",
  "design-ui-ux",
  "full-stack",
  "open-source",
  "club",
];

/** Portal ids from content/club/portals.json. */
const VERTICAL_PORTAL_ID: Record<string, string> = {
  "ai-ml": "ai-ml-portal",
  "ar-vr-game-dev": "ar-vr-portal",
  "competitive-programming": "cp-portal",
  cybersecurity: "cybersecurity-portal",
  ssnhacks: "ssnhacks-portal",
  "design-ui-ux": "design-portal",
  "full-stack": "full-stack-portal",
  "open-source": "oss-portal",
};
const KNOWN_PORTAL_IDS = new Set(["main-portal", ...Object.values(VERTICAL_PORTAL_ID)]);

/**
 * Every article is always published on the main portal and on its own vertical portal; extra known
 * portals the client asked for are kept, unknown ids are dropped.
 */
export function resolveTargetPortals(vertical: string, requested?: string[]): string[] {
  const own = VERTICAL_PORTAL_ID[vertical];
  const extra = (requested || []).filter((id) => typeof id === "string" && KNOWN_PORTAL_IDS.has(id));
  return Array.from(new Set(["main-portal", ...(own ? [own] : []), ...extra]));
}

/** gray-matter turns unquoted YAML dates into Date objects; String(Date) is not YYYY-MM-DD. */
export function normalizeContentDate(d: unknown): string {
  if (d instanceof Date) return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
  if (typeof d === "string") return d.slice(0, 10);
  return "";
}

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

/** Throws if any pending image is not a real jpg/png/webp/gif within the size limit. */
export function assertSafePendingImages(pendingImages: PendingImage[] | undefined): void {
  for (const img of pendingImages || []) {
    if (!img || typeof img.filename !== "string" || typeof img.base64 !== "string") {
      throw new Error("Invalid image payload.");
    }
    if (!isSafePendingImage(img.filename, img.base64)) {
      throw new Error(
        `Image "${img.filename.slice(0, 60)}" was rejected: only JPG, PNG, WebP or GIF up to 3 MB are allowed. Remove or replace it and try again.`
      );
    }
  }
}

function isSafePendingImage(filename: string, base64: string): boolean {
  const extMatch = filename.toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : "";
  const allowed = ["jpg", "jpeg", "png", "webp", "gif"];
  if (!allowed.includes(ext)) return false;

  const buf = Buffer.from(base64, "base64");
  if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) return false;

  const isJpeg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isGif = buf.length > 4 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38;
  const isWebp = buf.length > 12 && buf.toString("utf8", 0, 4) === "RIFF" && buf.toString("utf8", 8, 12) === "WEBP";

  return isJpeg || isPng || isGif || isWebp;
}

/**
 * blob:/data: URLs only exist in the author's browser. Every one in the body or cover must be backed
 * by an uploaded pending image, or the article would publish dead links. Returns the unresolved URLs.
 */
export function findUnresolvedLocalImageUrls(
  body: string,
  coverImage: string | undefined,
  pendingImages: { placeholderUrl?: string }[] | undefined
): string[] {
  const known = new Set((pendingImages || []).map((i) => i.placeholderUrl).filter(Boolean) as string[]);
  const found = new Set<string>();
  for (const m of body.matchAll(/(?:blob:https?:\/\/[^\s)"'<>]+|data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]{16})/g)) {
    if (m[0].startsWith("data:")) found.add("data:image/... (inline base64 image)");
    else if (!known.has(m[0])) found.add(m[0]);
  }
  const cover = (coverImage || "").trim();
  if ((cover.startsWith("blob:") && !known.has(cover)) || cover.startsWith("data:")) found.add(cover.slice(0, 80));
  return [...found];
}

/**
 * True when a submit would change nothing: the article already on the request (or live, for an edit) has the same
 * title, summary, cover, tags, placement and body. Used to refuse empty edits / empty revisions ("Nothing changed.").
 */
export function articleUnchanged(
  existingRaw: string,
  next: { title: string; summary: string; coverImage: string; tags: string[]; placement: unknown; body: string; vertical: string }
): boolean {
  const fm = safeMatter(existingRaw);
  const norm = (v: {
    title: unknown;
    summary: unknown;
    coverImage: unknown;
    tags: unknown;
    placement: unknown;
    body: string;
  }) =>
    JSON.stringify({
      title: String(v.title ?? "").trim(),
      summary: String(v.summary ?? "").trim(),
      coverImage: String(v.coverImage ?? ""),
      tags: Array.isArray(v.tags) && v.tags.length > 0 ? v.tags.map(String) : [next.vertical],
      placement: next.vertical === "club" ? null : (v.placement ?? null),
      body: v.body.replace(/\r\n/g, "\n").trim(),
    });
  return (
    norm({ title: fm.data.title, summary: fm.data.summary, coverImage: fm.data.coverImage, tags: fm.data.tags, placement: parsePlacement(fm.data.placement), body: fm.content }) ===
    norm({ ...next, body: next.body })
  );
}

export async function createDraftAndPullRequest(params: CreateDraftParams): Promise<DraftResult> {
  // Always act as the signed-in author. (A former fallback to a shared PAT silently made the PAT owner
  // the PR opener, which broke anti-self-review and revision ownership.)
  const octokit = getOctokit(params.token);
  const {
    authorUsername,
    authorDisplayName,
    vertical,
    slug,
    title,
    summary,
    targetPortals,
    tags,
    markdownBody,
    pendingImages,
    pullNumber,
    existingBranch,
    editPublished = false,
  } = params;

  if (!ALLOWED_VERTICALS.includes(vertical)) {
    throw new Error(`Invalid technical vertical: '${vertical}'. Must be one of: ${ALLOWED_VERTICALS.join(", ")}`);
  }
  const unresolvedImages = findUnresolvedLocalImageUrls(markdownBody, params.coverImage, pendingImages);
  if (unresolvedImages.length > 0) {
    throw new Error(
      `Some images were never uploaded (${unresolvedImages.length}); they only exist in your browser. ` +
        "Re-add the cover image and any broken inline images, then submit again."
    );
  }
  // Reject bad images up front so nothing is written to GitHub (no half-created branches or dead links).
  assertSafePendingImages(pendingImages);

  const cleanSlug = slug.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const filePath =
    vertical === "club"
      ? `content/club/posts/${cleanSlug}.md`
      : `content/verticals/${vertical}/posts/${cleanSlug}.md`;

  // Revisions must keep editing the PR's one existing article file (no second .md, no type crossover),
  // and must preserve the original author's byline.
  let preservedAuthor: { author?: unknown; authorUsername?: unknown; authorAvatar?: unknown; date?: unknown } | null = null;
  // A learning-track placement isn't edited by this form yet; carry it over so a revision never drops it.
  let preservedPlacement: unknown = undefined;
  // The article text already on the request (revision) or live (edit), to refuse a submit that changes nothing.
  let currentRaw: string | undefined;
  // True when this request is waiting on the author after "changes requested": re-sending it unchanged then
  // simply asks for another review, which is allowed.
  let changesRequestedNow = false;
  if (pullNumber) {
    const prFiles = await octokit.paginate(octokit.pulls.listFiles, {
      owner: REPO_OWNER,
      repo: REPO_NAME,
      pull_number: pullNumber,
      per_page: 100,
    });
    const { data: prMeta } = await octokit.pulls.get({ owner: REPO_OWNER, repo: REPO_NAME, pull_number: pullNumber });
    const listingError = assertCompletePRListing(prMeta, prFiles.length);
    if (listingError) throw new Error(listingError);
    if (params.expectedHeadSha && prMeta.head.sha !== params.expectedHeadSha) {
      throw Object.assign(
        new Error(`PR #${pullNumber} changed since you opened it (someone else pushed to it). Reopen it to get the latest version, then re-apply your change.`),
        { status: 409 }
      );
    }
    const check = validateArticlePRFiles(prFiles);
    if (!check.ok || check.kind !== "publish") {
      throw new Error(check.ok ? "This pull request is not an article submission." : check.error);
    }
    changesRequestedNow = await hasChangesRequested(octokit, pullNumber, prMeta.head.sha);
    if (check.articlePath !== filePath) {
      throw new Error(
        `This revision would create a new file (${filePath}) instead of updating ${check.articlePath}. Keep the original vertical and slug.`
      );
    }
    try {
      const { data: existing } = await octokit.repos.getContent({
        owner: REPO_OWNER,
        repo: REPO_NAME,
        path: filePath,
        ref: existingBranch,
      });
      if (!Array.isArray(existing) && "content" in existing && typeof existing.content === "string") {
        currentRaw = Buffer.from(existing.content, "base64").toString("utf-8");
        const fm = safeMatter(currentRaw).data;
        preservedAuthor = { author: fm.author, authorUsername: fm.authorUsername, authorAvatar: fm.authorAvatar, date: fm.date };
        preservedPlacement = fm.placement;
      }
    } catch {
      // fall through: treated as the author's own first write
    }
  }

  if (!pullNumber && editPublished) {
    // Edit of a published article: it must exist on main; keep its byline, date and placement unless changed.
    try {
      const { data: live } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path: filePath, ref: MAIN_BRANCH });
      if (Array.isArray(live) || !("content" in live) || typeof live.content !== "string") throw Object.assign(new Error("not a file"), { status: 404 });
      currentRaw = Buffer.from(live.content, "base64").toString("utf-8");
      const fm = safeMatter(currentRaw).data;
      preservedAuthor = { author: fm.author, authorUsername: fm.authorUsername, authorAvatar: fm.authorAvatar, date: fm.date };
      preservedPlacement = fm.placement;
    } catch (err) {
      if ((err as { status?: number }).status === 404) {
        throw Object.assign(new Error(`There is no published article "${cleanSlug}" in ${vertical} to edit.`), { status: 404 });
      }
      throw err;
    }
  } else if (!pullNumber) {
    // A new submission must not replace someone's published article (that would be an edit approved
    // under the submitter's quorum). Published articles are changed only by reviewed edit/unpublish PRs.
    try {
      await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path: filePath, ref: MAIN_BRANCH });
      throw Object.assign(
        new Error(`An article called "${cleanSlug}" is already published in ${vertical}. Give your article a different title.`),
        { status: 409 }
      );
    } catch (err) {
      if ((err as { status?: number }).status !== 404) throw err;
    }
  }

  // Nothing to send: same text as what is already on the request / live (new images always count as a change).
  if (currentRaw !== undefined && !changesRequestedNow && (!pendingImages || pendingImages.length === 0)) {
    const chosenPlacement = params.placement === undefined ? parsePlacement(preservedPlacement) : params.placement;
    if (
      articleUnchanged(currentRaw, {
        title,
        summary,
        coverImage: params.coverImage || "",
        tags: tags || [],
        placement: chosenPlacement,
        body: markdownBody,
        vertical,
      })
    ) {
      throw Object.assign(new Error("Nothing changed."), { status: 400 });
    }
  }

  let branchName = existingBranch;
  let createdBranch = false;

  // If this is a revision of an existing PR, reuse the existing branch!
  if (!branchName) {
    // 1. Get SHA of main branch head
    const { data: refData } = await octokit.git.getRef({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      ref: `heads/${MAIN_BRANCH}`,
    });
    const mainSha = refData.object.sha;

    // 2. Create unique draft branch
    const timestamp = Date.now().toString().slice(-5);
    branchName = `draft/${vertical}/${cleanSlug}-${timestamp}`;

    try {
      await octokit.git.createRef({
        owner: REPO_OWNER,
        repo: REPO_NAME,
        ref: `refs/heads/${branchName}`,
        sha: mainSha,
      });
      createdBranch = true;
    } catch (refErr: unknown) {
      const err = refErr as { status?: number; message?: string };
      throw new Error(
        err.status === 404 || err.status === 403
          ? `Repository write permission required on ${REPO_OWNER}/${REPO_NAME}. Please accept the GitHub collaborator invitation sent to @${authorUsername} or ask an admin to assign you.`
          : (err.message || "Failed to create draft branch on GitHub.")
      );
    }
  }

  try {

  // 3. Process and upload pending images ON THE DRAFT BRANCH
  let processedBody = markdownBody;
  let processedCoverImage = params.coverImage || "";

  if (pendingImages && pendingImages.length > 0) {
    for (const img of pendingImages) {
      const ext = img.filename.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "png";
      const base = img.filename.replace(/\.[^/.]+$/, "").toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 60) || "image";
      const cleanImgName = `${Date.now()}-${base}.${ext}`;
      const imgPath = `apps/main-portal/public/uploads/${cleanImgName}`;
      const permanentUrl = `/uploads/${cleanImgName}`;

      await octokit.repos.createOrUpdateFileContents({
        owner: REPO_OWNER,
        repo: REPO_NAME,
        path: imgPath,
        message: `chore(media): upload ${cleanImgName} on draft branch [skip vercel]`,
        content: img.base64,
        branch: branchName,
      });

      if (img.placeholderUrl) {
        processedBody = processedBody.replaceAll(img.placeholderUrl, permanentUrl);
        if (processedCoverImage === img.placeholderUrl) {
          processedCoverImage = permanentUrl;
        }
      }
    }
  }

  // Belt and braces: nothing browser-local may survive into the committed article.
  if (findUnresolvedLocalImageUrls(processedBody, processedCoverImage, []).length > 0) {
    throw new Error("An image could not be uploaded, so the article was not submitted. Re-add the images and try again.");
  }

  // 4. Prepare markdown frontmatter
  const today = new Date().toISOString().split("T")[0];
  // Revisions and edits keep the original byline EXACTLY: a field the published file doesn't have stays
  // absent (never filled with the editor's name), so an edit can't re-attribute someone else's article.
  const asText = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
  const preservedDate =
    preservedAuthor?.date instanceof Date ? preservedAuthor.date.toISOString().slice(0, 10) : asText(preservedAuthor?.date);
  const byline = preservedAuthor
    ? {
        date: preservedDate || today,
        author: asText(preservedAuthor.author) || "Contributor",
        ...(asText(preservedAuthor.authorUsername) ? { authorUsername: asText(preservedAuthor.authorUsername) } : {}),
        ...(asText(preservedAuthor.authorAvatar) ? { authorAvatar: asText(preservedAuthor.authorAvatar) } : {}),
      }
    : {
        date: today,
        author: authorDisplayName || authorUsername,
        authorUsername,
        authorAvatar: `https://github.com/${authorUsername}.png`,
      };
  const fileData = {
    title,
    ...byline,
    summary,
    targetPortals: resolveTargetPortals(vertical, targetPortals),
    vertical,
    ...(processedCoverImage ? { coverImage: processedCoverImage } : {}),
    tags: tags && tags.length > 0 ? tags : [vertical],
    ...(() => {
      const chosen = params.placement === undefined ? parsePlacement(preservedPlacement) : params.placement;
      return vertical !== "club" && chosen ? { placement: chosen } : {};
    })(),
  };

  const fileContent = matter.stringify(processedBody, fileData);
  const contentBase64 = Buffer.from(fileContent, "utf-8").toString("base64");

  // Get existing file sha if updating an existing branch
  let existingFileSha: string | undefined;
  try {
    const { data: existingContent } = await octokit.repos.getContent({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      path: filePath,
      ref: branchName,
    });
    if ("sha" in existingContent) {
      existingFileSha = existingContent.sha;
    }
  } catch {
    // New file
  }

  // 5. Commit file to draft branch
  await octokit.repos.createOrUpdateFileContents({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    path: filePath,
    message: pullNumber
      ? `fix(${vertical}): update revisions for PR #${pullNumber} [skip vercel]`
      : editPublished
      ? `fix(${vertical}): edit ${cleanSlug} article [skip vercel]`
      : `feat(${vertical}): add ${cleanSlug} article [skip vercel]`,
    content: contentBase64,
    branch: branchName,
    sha: existingFileSha,
    author: {
      name: authorDisplayName || authorUsername,
      email: `${authorUsername}@users.noreply.github.com`,
    },
    committer: {
      name: "SSN Coding Club Studio",
      email: "bot@ssncodingclub.org",
    },
  });

  // If this is an existing PR, update its title/body and post a comment!
  if (pullNumber) {
    const { data: existingPr } = await octokit.pulls.get({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      pull_number: pullNumber,
    });

    await octokit.issues.createComment({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      issue_number: pullNumber,
      body: `### 🚀 Revisions Pushed by Author (@${authorUsername})\nThe article has been updated in response to editorial feedback and is ready for re-review.`,
    });

    return {
      pullNumber,
      prUrl: existingPr.html_url,
      branch: branchName,
    };
  }

  // 6. Create brand new Pull Request
  const prTitle = editPublished ? `fix(${vertical}): edit ${title}` : `feat(${vertical}): ${title}`;
  const prBody = `## Overview
${editPublished ? `Edit of the published article \`${filePath}\` (byline and date are kept).` : `New article submission for the **${vertical}** technical vertical.`}

- **Title:** ${title}
- **Author:** ${authorDisplayName} (@${authorUsername})
- **Date:** ${today}
- **Summary:** ${summary}
${processedCoverImage ? `\n- **Cover Banner:** ![](${processedCoverImage})\n` : ""}

## Editorial Governance
- [x] Validated frontmatter schema
- [x] Isolated draft branch created
- [ ] Awaiting editorial review before merging into \`${MAIN_BRANCH}\``;

  const { data: prData } = await octokit.pulls.create({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    title: prTitle,
    head: branchName,
    base: MAIN_BRANCH,
    body: prBody,
  });

  return {
    pullNumber: prData.number,
    prUrl: prData.html_url,
    branch: branchName,
  };
  } catch (err) {
    // Don't leave a half-written draft branch behind if anything after branch creation failed.
    if (createdBranch && branchName) {
      try {
        await octokit.git.deleteRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${branchName}` });
      } catch {
        // best effort
      }
    }
    throw err;
  }
}

export interface PendingPR {
  number: number;
  title: string;
  author: string;
  authorAvatar: string;
  vertical: string;
  createdAt: string;
  htmlUrl: string;
  body: string;
  branch: string;
  /** The commit reviewers are looking at; approve/reject must echo it back. */
  headSha: string;
  /** Users whose latest decisive review approved THIS head commit. */
  approvers: string[];
  /** True only if feedback was given on the current head (cleared once the author pushes a revision). */
  changesRequested: boolean;
  latestFeedback: string;
  reviews: { user: string; state: string; body: string; date: string }[];
}

type ReviewLike = { user?: { login?: string } | null; state: string; commit_id?: string | null; body?: string | null; submitted_at?: string | null };

/** Latest decisive (APPROVED / CHANGES_REQUESTED / DISMISSED) review per user, on the given head commit. */
export function summarizeReviewsForHead(reviews: ReviewLike[], headSha: string) {
  const latest = new Map<string, ReviewLike>();
  for (const r of reviews) {
    const u = r.user?.login?.toLowerCase();
    if (!u) continue;
    if (r.state !== "APPROVED" && r.state !== "CHANGES_REQUESTED" && r.state !== "DISMISSED") continue;
    latest.set(u, r);
  }
  const approvers: string[] = [];
  let changesRequested = false;
  let latestFeedback = "";
  for (const [u, r] of latest) {
    if (r.commit_id !== headSha) continue;
    if (r.state === "APPROVED") approvers.push(u);
    if (r.state === "CHANGES_REQUESTED") {
      changesRequested = true;
      latestFeedback = r.body || latestFeedback;
    }
  }
  return { approvers, changesRequested, latestFeedback };
}

/** Does this request currently have changes requested (a review on its head, or feedback posted after it)? */
export async function hasChangesRequested(octokit: ReturnType<typeof getOctokit>, pullNumber: number, headSha: string): Promise<boolean> {
  try {
    const reviews = await octokit.paginate(octokit.pulls.listReviews, { owner: REPO_OWNER, repo: REPO_NAME, pull_number: pullNumber, per_page: 100 });
    if (summarizeReviewsForHead(reviews, headSha).changesRequested) return true;
    const [{ data: headCommit }, comments] = await Promise.all([
      octokit.repos.getCommit({ owner: REPO_OWNER, repo: REPO_NAME, ref: headSha }),
      octokit.paginate(octokit.issues.listComments, { owner: REPO_OWNER, repo: REPO_NAME, issue_number: pullNumber, per_page: 100 }),
    ]);
    const headDate = Date.parse(headCommit.commit.committer?.date || headCommit.commit.author?.date || "") || 0;
    return comments.some((c) => c.body?.includes("Editorial Feedback & Rejection") && Date.parse(c.created_at) > headDate);
  } catch {
    return false;
  }
}

export async function listPendingReviewPRs(token: string): Promise<PendingPR[]> {
  const octokit = getOctokit(token);
  // Paginated: the default page of 30 used to hide older PRs from the queue entirely.
  const pulls = await octokit.paginate(octokit.pulls.list, {
    owner: REPO_OWNER,
    repo: REPO_NAME,
    state: "open",
    base: MAIN_BRANCH,
    sort: "created",
    direction: "desc",
    per_page: 100,
  });

  return mapWithConcurrency(
    pulls,
    GITHUB_FANOUT_LIMIT,
    async (pr) => {
      // Display-only hint; authorization always re-derives the vertical from the article file path.
      const branchMatch = pr.head.ref.match(/^(?:draft|cms|track)\/([a-z0-9_-]+)\//);
      const titleMatch = pr.title.match(/^(?:feat|chore)\(([a-z0-9-]+)\)/);
      const vertical = (branchMatch?.[1] || titleMatch?.[1] || "general").toLowerCase();

      let reviewsList: PendingPR["reviews"] = [];
      let summary = { approvers: [] as string[], changesRequested: false, latestFeedback: "" };
      try {
        const reviews = await octokit.paginate(octokit.pulls.listReviews, {
          owner: REPO_OWNER,
          repo: REPO_NAME,
          pull_number: pr.number,
          per_page: 100,
        });
        reviewsList = reviews.map((r) => ({
          user: r.user?.login || "unknown",
          state: r.state,
          body: r.body || "",
          date: r.submitted_at || "",
        }));
        summary = summarizeReviewsForHead(reviews, pr.head.sha);

        // Feedback comments only count if they were posted after the current head commit.
        if (!summary.changesRequested) {
          const [{ data: headCommit }, comments] = await Promise.all([
            octokit.repos.getCommit({ owner: REPO_OWNER, repo: REPO_NAME, ref: pr.head.sha }),
            octokit.paginate(octokit.issues.listComments, {
              owner: REPO_OWNER,
              repo: REPO_NAME,
              issue_number: pr.number,
              per_page: 100,
            }),
          ]);
          const headDate = Date.parse(headCommit.commit.committer?.date || headCommit.commit.author?.date || "") || 0;
          const feedback = comments.filter(
            (c) => c.body?.includes("Editorial Feedback & Rejection") && Date.parse(c.created_at) > headDate
          );
          if (feedback.length > 0) {
            const last = feedback[feedback.length - 1];
            summary.changesRequested = true;
            summary.latestFeedback =
              (last.body || "")
                .replace(/###\s*📝\s*Editorial Feedback & Rejection/i, "")
                .replace(/\*\*Reviewer:\*\*\s*@[\w-]+/i, "")
                .trim() || "Revisions requested by editorial reviewer.";
          }
        }
      } catch (err) {
        console.warn(`Could not fetch reviews for PR #${pr.number}:`, err);
      }

      return {
        number: pr.number,
        title: pr.title.replace(/^\[.*?\]\s*/, ""),
        author: pr.user?.login || "unknown",
        authorAvatar: pr.user?.avatar_url || "",
        vertical,
        createdAt: pr.created_at,
        htmlUrl: pr.html_url,
        body: pr.body || "",
        branch: pr.head.ref,
        headSha: pr.head.sha,
        /** Display hint only; authorization re-classifies from the PR's files. */
        kind: pr.head.ref.startsWith("track/") ? ("track" as const) : ("article" as const),
        approvers: summary.approvers,
        changesRequested: summary.changesRequested,
        latestFeedback: summary.latestFeedback,
        reviews: reviewsList,
      };
    }
  );
}

// ---------------------------------------------------------------------------
// Editorial governance helpers (pure, unit-tested)
// ---------------------------------------------------------------------------

const ARTICLE_PATH_RE = /^content\/(?:verticals\/([a-z0-9-]+)|(club))\/posts\/([a-z0-9-]+)\.md$/;
const TRACK_PATH_RE = /^content\/verticals\/([a-z0-9-]+)\/tracks\/([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/;
// Only raster images, never HTML/SVG/JS that would be served from the portal's origin.
const UPLOAD_PATH_RE = /^apps\/main-portal\/public\/uploads\/[A-Za-z0-9_-][A-Za-z0-9._-]*\.(?:png|jpe?g|webp|gif)$/;
const EDITORIAL_VERTICALS = new Set(ALLOWED_VERTICALS);

/** A CMS PR is one article plus a handful of images; anything bigger is refused outright. */
export const MAX_EDITORIAL_PR_FILES = 40;
const MAX_PR_COMMITS = 200;

/**
 * GitHub's "list PR files" stops at 3,000 entries and "list PR commits" at 250. Validating a truncated
 * list would let extra files (e.g. roles.json) ride along unseen, so the lists must be complete.
 */
export function assertCompletePRListing(
  pr: { changed_files?: number; commits?: number },
  filesSeen: number,
  commitsSeen?: number
): string | null {
  if (typeof pr.changed_files !== "number" || pr.changed_files !== filesSeen) {
    return "This pull request's file list could not be fully verified.";
  }
  if (filesSeen > MAX_EDITORIAL_PR_FILES) {
    return `This pull request changes ${filesSeen} files; CMS articles may change at most ${MAX_EDITORIAL_PR_FILES}.`;
  }
  if (commitsSeen !== undefined) {
    if (typeof pr.commits !== "number" || pr.commits !== commitsSeen || commitsSeen > MAX_PR_COMMITS) {
      return "This pull request's commit history could not be fully verified.";
    }
  }
  return null;
}

export type PRFileCheck =
  | { ok: true; kind: "publish" | "unpublish" | "track"; articlePath: string; vertical: string; articleStatus?: string }
  | { ok: false; error: string };

type PRFile = string | { filename: string; status?: string };

/**
 * A CMS editorial PR is exactly one of:
 *  - publish:   one added/modified article file plus newly *added* upload images, nothing else;
 *  - unpublish: one removed article file and nothing else.
 * Anything else (code, workflows, roles.json, renames, replaced uploads, two articles) is refused.
 */
export function validateArticlePRFiles(files: PRFile[]): PRFileCheck {
  const list = files.map((f) => (typeof f === "string" ? { filename: f, status: undefined } : f));
  // A learning-track PR is exactly one added/modified track file and nothing else (no articles, no uploads).
  const tracks = list.filter((f) => TRACK_PATH_RE.test(f.filename));
  if (tracks.length > 0) {
    if (list.length !== 1) {
      return { ok: false, error: "A learning-track pull request may change only that one track file." };
    }
    const t = tracks[0];
    const vertical = t.filename.match(TRACK_PATH_RE)![1];
    if (!TRACK_VERTICALS.includes(vertical)) return { ok: false, error: `Unknown vertical '${vertical}' in ${t.filename}.` };
    if (t.status !== undefined && t.status !== "added" && t.status !== "modified" && t.status !== "removed") {
      return { ok: false, error: "Tracks can't be renamed through the CMS." };
    }
    return { ok: true, kind: "track", articlePath: t.filename, vertical, articleStatus: t.status };
  }
  const articles = list.filter((f) => ARTICLE_PATH_RE.test(f.filename));
  const uploads = list.filter((f) => UPLOAD_PATH_RE.test(f.filename));
  const others = list.filter((f) => !ARTICLE_PATH_RE.test(f.filename) && !UPLOAD_PATH_RE.test(f.filename));
  if (others.length > 0) {
    return {
      ok: false,
      error: `PR modifies files outside article content and uploads: ${others.slice(0, 5).map((f) => f.filename).join(", ")}`,
    };
  }
  if (articles.length !== 1) {
    return { ok: false, error: `PR must contain exactly one article file (found ${articles.length}).` };
  }
  const article = articles[0];
  const m = article.filename.match(ARTICLE_PATH_RE)!;
  const vertical = m[1] || m[2];
  if (!EDITORIAL_VERTICALS.has(vertical)) {
    return { ok: false, error: `Unknown vertical '${vertical}' in ${article.filename}.` };
  }
  if (article.status === "renamed") {
    return { ok: false, error: "Renaming articles is not supported through the CMS." };
  }
  const notAdded = uploads.filter((u) => u.status !== undefined && u.status !== "added");
  if (notAdded.length > 0) {
    return { ok: false, error: `PR changes or removes existing uploads: ${notAdded.map((u) => u.filename).join(", ")}` };
  }
  if (article.status === "removed") {
    if (uploads.length > 0) return { ok: false, error: "An unpublish request may only remove the article." };
    return { ok: true, kind: "unpublish", articlePath: article.filename, vertical, articleStatus: article.status };
  }
  return { ok: true, kind: "publish", articlePath: article.filename, vertical, articleStatus: article.status };
}

export type EditorialRole = "superadmin" | "vertical_head" | "deputy" | "member" | "none";

export function editorialRank(r: EditorialRole): number {
  return { none: 0, member: 1, deputy: 2, vertical_head: 3, superadmin: 4 }[r] ?? 0;
}

/** Role of a user *in a specific vertical*; superadmin applies everywhere. */
export function roleInVertical(
  info: { role: string; rolesByVertical?: Record<string, string> },
  vertical: string
): EditorialRole {
  if (info.role === "superadmin") return "superadmin";
  const r = info.rolesByVertical?.[vertical];
  return (r as EditorialRole) || "none";
}

/**
 * Quorum rules (CLAUDE.md §2, owner decision 2026-11-16):
 *  - Superadmin: full control everywhere; may publish anything, including their own work.
 *  - Vertical Head: full control in their own vertical (any author, including their own work).
 *  - Deputy: may approve Member work (2 Deputy approvals needed).
 *  - Member: no review rights.
 * Returns "merge", "count-deputies", or an error message.
 */
export function evaluateReviewerAuthority(
  reviewerRole: EditorialRole,
  authorRole: EditorialRole
): "merge" | "count-deputies" | string {
  if (reviewerRole === "superadmin") return "merge";
  if (reviewerRole === "vertical_head") return "merge";
  if (reviewerRole === "deputy") {
    if (authorRole === "member" || authorRole === "none") return "count-deputies";
    return `Articles by a ${authorRole} must be approved by the Vertical Head or a Superadmin.`;
  }
  return "You are not authorized to review articles in this vertical.";
}

/** Distinct deputies whose latest decisive review approves the given head commit. */
export function countDeputyApprovals(
  reviews: { user?: { login?: string } | null; state: string; commit_id?: string | null }[],
  headSha: string,
  deputyUsernames: string[],
  excludeUsers: string[]
): number {
  const deputies = new Set(deputyUsernames.map((d) => d.toLowerCase()));
  const excluded = new Set(excludeUsers.map((u) => u.toLowerCase()));
  const latest = new Map<string, { state: string; commit: string | null | undefined }>();
  for (const r of reviews) {
    const u = r.user?.login?.toLowerCase();
    if (!u || excluded.has(u)) continue;
    if (r.state !== "APPROVED" && r.state !== "CHANGES_REQUESTED" && r.state !== "DISMISSED") continue;
    latest.set(u, { state: r.state, commit: r.commit_id });
  }
  let n = 0;
  for (const [u, v] of latest) {
    if (deputies.has(u) && v.state === "APPROVED" && v.commit === headSha) n++;
  }
  return n;
}

export async function getPRDetails(token: string, pullNumber: number) {
  const octokit = getOctokit(token);
  const { data: prData } = await octokit.pulls.get({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    pull_number: pullNumber,
  });
  return prData;
}

export async function getPRArticleContent(token: string, pullNumber: number) {
  const octokit = getOctokit(token);
  const files = await octokit.paginate(octokit.pulls.listFiles, {
    owner: REPO_OWNER,
    repo: REPO_NAME,
    pull_number: pullNumber,
    per_page: 100,
  });

  const check = validateArticlePRFiles(files);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const mdFile = { filename: check.articlePath };

  const { data: prData } = await octokit.pulls.get({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    pull_number: pullNumber,
  });

  if (check.kind === "track") return getPRTrackContent(octokit, check, prData, pullNumber);

  // An unpublish request deletes the file on its branch, so show the article as it is live on the base.
  const { data: fileRes } = await octokit.repos.getContent({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    path: mdFile.filename,
    ref: check.kind === "unpublish" ? prData.base.sha : prData.head.sha,
  });

  if ("content" in fileRes && typeof fileRes.content === "string") {
    const raw = Buffer.from(fileRes.content, "base64").toString("utf-8");
    const parsed = safeMatter(raw);
    const fmVertical = typeof parsed.data.vertical === "string" ? parsed.data.vertical.toLowerCase() : "";
    if (fmVertical && fmVertical !== check.vertical) {
      throw new Error(`Frontmatter vertical '${fmVertical}' does not match file location '${check.vertical}'.`);
    }
    // An edit changes a live file; the live author decides who may approve it (see checkReviewPreconditions).
    const isEdit = check.kind === "unpublish" || check.articleStatus === "modified";
    let baseAuthorUsername = "";
    if (check.kind === "publish" && check.articleStatus === "modified") {
      try {
        const { data: baseFile } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path: mdFile.filename, ref: prData.base.sha });
        if (!Array.isArray(baseFile) && "content" in baseFile && typeof baseFile.content === "string") {
          const live = safeMatter(Buffer.from(baseFile.content, "base64").toString("utf-8")).data;
          baseAuthorUsername = typeof live.authorUsername === "string" ? live.authorUsername : "";
        }
      } catch {
        // the server still re-checks who may approve; the preview just can't name the live author
      }
    }
    return {
      kind: check.kind as "publish" | "unpublish",
      isEdit,
      baseAuthorUsername,
      slug: mdFile.filename.replace(/^.*\/([a-z0-9-]+)\.md$/, "$1"),
      filePath: mdFile.filename,
      frontmatter: parsed.data,
      markdownBody: parsed.content,
      branch: prData.head.ref,
      title: (parsed.data.title as string) || prData.title,
      coverImage: (parsed.data.coverImage as string) || "",
      summary: (parsed.data.summary as string) || "",
      tags: (parsed.data.tags as string[]) || [],
      vertical: check.vertical,
      author: (parsed.data.author as string) || prData.user?.login || "unknown",
      authorUsername: typeof parsed.data.authorUsername === "string" ? parsed.data.authorUsername : "",
      headSha: prData.head.sha,
      pullNumber,
      ...(await placementInfo(octokit, check.vertical, parsed.data.placement)),
    };
  }

  throw new Error("Could not read draft file content.");
}

export interface ReviewOptions {
  token: string;
  pullNumber: number;
  reviewerUsername: string;
  /** Reviewer's role in the PR's vertical (see roleInVertical). */
  reviewerRole: string;
  targetVertical: string;
  /** PR author's role in the PR's vertical. */
  authorRole: string;
  deputyUsernames?: string[];
  /** authorUsername from the article frontmatter (excluded from reviewing). */
  articleAuthorUsername?: string;
  /** The head commit the reviewer actually looked at. Required: approvals never land on unseen changes. */
  expectedHeadSha: string;
  /** Article title from the frontmatter, used for the squash-merge subject. */
  articleTitle?: string;
  /** Resolves a user's role in targetVertical (used when an existing article is being edited). */
  roleOf?: (login: string) => EditorialRole;
}
export type ApproveAndMergeOptions = ReviewOptions;

type ReviewCheck =
  | { ok: false; status: number; message: string; code?: "stale" }
  | {
      ok: true;
      headSha: string;
      headBranch: string;
      prAuthor: string;
      contributors: Set<string>;
      decision: "merge" | "count-deputies";
      kind: "publish" | "unpublish" | "track";
      articlePath: string;
      articleStatus?: string;
    };

const REVIEWABLE_BRANCH_RE = /^(?:draft|cms|track)\/[a-z0-9_-]+\/[a-z0-9-]+$/;

/** Everything both "approve" and "request changes" must satisfy before touching GitHub. */
async function checkReviewPreconditions(octokit: Octokit, o: ReviewOptions, intent: "approve" | "reject"): Promise<ReviewCheck> {
  const fail = (message: string, status = 400, code?: "stale"): ReviewCheck => ({ ok: false, status, message, ...(code ? { code } : {}) });
  const { data: prData } = await octokit.pulls.get({ owner: REPO_OWNER, repo: REPO_NAME, pull_number: o.pullNumber });

  if (prData.state !== "open") return fail("This pull request is not open.");
  if (prData.base.ref !== MAIN_BRANCH) return fail(`Only PRs targeting '${MAIN_BRANCH}' can be reviewed here.`);
  if (prData.head.repo?.full_name !== `${REPO_OWNER}/${REPO_NAME}`) return fail("PRs from forks can't be reviewed in the Studio.");
  if (!REVIEWABLE_BRANCH_RE.test(prData.head.ref)) return fail("Only CMS draft branches can be reviewed in the Studio.");
  if (!o.expectedHeadSha || prData.head.sha !== o.expectedHeadSha) {
    return fail("This article changed since you opened it. Reopen the preview to review the latest version.", 409, "stale");
  }

  const files = await octokit.paginate(octokit.pulls.listFiles, {
    owner: REPO_OWNER,
    repo: REPO_NAME,
    pull_number: o.pullNumber,
    per_page: 100,
  });
  const fileCheck = validateArticlePRFiles(files);
  if (!fileCheck.ok) return fail(fileCheck.error);
  if (fileCheck.vertical !== o.targetVertical) {
    return fail(`Article location '${fileCheck.vertical}' does not match the reviewed vertical '${o.targetVertical}'.`);
  }
  // Branch namespace and content kind must agree: track/ branches carry exactly one track, draft/ and cms/ carry articles.
  if ((fileCheck.kind === "track") !== prData.head.ref.startsWith("track/")) {
    return fail("This pull request's branch doesn't match what it changes, so it can't be reviewed in the Studio.");
  }

  const prAuthor = (prData.user?.login || "").toLowerCase();
  const commits = await octokit.paginate(octokit.pulls.listCommits, {
    owner: REPO_OWNER,
    repo: REPO_NAME,
    pull_number: o.pullNumber,
    per_page: 100,
  });
  const contributors = new Set<string>(prAuthor ? [prAuthor] : []);
  for (const c of commits) {
    const login = c.author?.login?.toLowerCase();
    if (login) contributors.add(login);
  }
  for (const c of commits) {
    const committer = c.committer?.login?.toLowerCase();
    if (committer && committer !== "web-flow") contributors.add(committer);
  }
  const listingError = assertCompletePRListing(prData, files.length, commits.length);
  if (listingError) return fail(listingError);
  if (o.articleAuthorUsername) contributors.add(o.articleAuthorUsername.toLowerCase());
  // Superadmins (everywhere) and the vertical's Head have full control, so they may publish their own
  // or co-edited work. Deputies and Members never review work they wrote or edited.
  const fullControl = o.reviewerRole === "superadmin" || o.reviewerRole === "vertical_head";
  if (!fullControl && contributors.has(o.reviewerUsername.toLowerCase())) {
    return fail("Self-review is forbidden. You authored or edited this article, so you cannot review it.", 403);
  }

  if (fileCheck.kind === "unpublish" && o.authorRole !== "vertical_head" && o.authorRole !== "superadmin") {
    return fail("Unpublish requests can only come from the Vertical Head or a Superadmin.", 403);
  }
  if (fileCheck.kind === "track") {
    if (o.authorRole !== "vertical_head" && o.authorRole !== "superadmin") {
      return fail("Learning tracks can only be proposed by the Vertical Head or a Superadmin.", 403);
    }
    // Re-validate the exact commit being approved (collaborators can push to the branch after submit).
    // Requesting changes stays possible on a broken track, so the author can be told what to fix.
    if (intent === "approve" && fileCheck.articleStatus !== "removed") {
      const problem = await trackProblemAt(octokit, fileCheck.articlePath, fileCheck.vertical, prData.head.sha);
      if (problem) return fail(problem, 409);
    }
  }

  // Editing an article that is already published must be approved as if its ORIGINAL author's work
  // were being changed: a Member can't rewrite a Head's article under Member-level quorum.
  let effectiveAuthorRole = o.authorRole as EditorialRole;
  if (fileCheck.kind === "publish" && fileCheck.articleStatus === "modified") {
    if (!o.roleOf) return fail("Edits to published articles can't be verified right now.", 503);
    try {
      const { data: baseFile } = await octokit.repos.getContent({
        owner: REPO_OWNER,
        repo: REPO_NAME,
        path: fileCheck.articlePath,
        ref: prData.base.sha,
      });
      const raw = !Array.isArray(baseFile) && "content" in baseFile && typeof baseFile.content === "string"
        ? Buffer.from(baseFile.content, "base64").toString("utf-8")
        : "";
      const baseAuthor = String(safeMatter(raw).data.authorUsername || "").toLowerCase();
      const baseRole = baseAuthor ? o.roleOf(baseAuthor) : "superadmin";
      if (editorialRank(baseRole) > editorialRank(effectiveAuthorRole)) effectiveAuthorRole = baseRole;
    } catch {
      return fail("Couldn't read the published version of this article to check who may approve the edit.");
    }
  }

  const decision = evaluateReviewerAuthority(o.reviewerRole as EditorialRole, effectiveAuthorRole);
  if (decision !== "merge" && decision !== "count-deputies") return fail(decision, 403);

  return {
    ok: true,
    headSha: prData.head.sha,
    headBranch: prData.head.ref,
    prAuthor,
    contributors,
    decision,
    kind: fileCheck.kind,
    articlePath: fileCheck.articlePath,
    articleStatus: fileCheck.articleStatus,
  };
}

/** Squash subject built server-side (the PR title is editable on GitHub and must not reach main's log). */
export function buildMergeSubject(
  kind: "publish" | "unpublish" | "track" | "track-delete",
  vertical: string,
  title: string,
  slug: string,
  pullNumber: number
) {
  const clean = (t: string) => t.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  if (kind === "track-delete") return `chore(${vertical}): remove track ${clean(slug)} (#${pullNumber})`;
  const words = clean(kind === "unpublish" ? `unpublish ${slug}` : kind === "track" ? `track ${title || slug}` : title || slug)
    .split(" ")
    .slice(0, 20)
    .join(" ");
  return `${kind === "unpublish" ? "chore" : "feat"}(${vertical}): ${words} (#${pullNumber})`;
}

export async function rejectPR(
  options: ReviewOptions & { reason: string }
): Promise<{ success: boolean; status?: number; message: string; code?: "stale" }> {
  const octokit = getOctokit(options.token);
  try {
    const check = await checkReviewPreconditions(octokit, options, "reject");
    if (!check.ok) return { success: false, status: check.status, message: check.message, ...(check.code ? { code: check.code } : {}) };

    await octokit.pulls.createReview({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      pull_number: options.pullNumber,
      commit_id: check.headSha,
      event: "REQUEST_CHANGES",
      body: `❌ **Editorial Feedback & Revision Requested by @${options.reviewerUsername}:**\n\n${options.reason}`,
    });

    await octokit.issues.createComment({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      issue_number: options.pullNumber,
      body: `### 📝 Editorial Feedback & Rejection\n**Reviewer:** @${options.reviewerUsername}\n\n${options.reason}`,
    });

    return {
      success: true,
      message: `Changes requested on PR #${options.pullNumber}. Author will see your feedback comment.`,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to request changes on PR";
    return { success: false, message: errorMsg };
  }
}

export async function approveAndMergePR(
  options: ReviewOptions
): Promise<{ success: boolean; merged: boolean; status?: number; message: string; code?: "stale" }> {
  const { token, pullNumber, reviewerUsername, reviewerRole, deputyUsernames = [] } = options;
  const octokit = getOctokit(token);

  try {
    const check = await checkReviewPreconditions(octokit, options, "approve");
    if (!check.ok) return { success: false, merged: false, status: check.status, message: check.message, ...(check.code ? { code: check.code } : {}) };
    const { headSha, headBranch, prAuthor, contributors, decision } = check;
    const cleanReviewer = reviewerUsername.toLowerCase();

    const stale = await changedOnMainSinceBranching(octokit, check.articlePath, headSha);
    if (stale) return { success: false, merged: false, status: 409, message: stale };
    if (check.kind === "publish") {
      const problem = await placementProblemAtMerge(octokit, check.articlePath, headSha);
      if (problem) return { success: false, merged: false, status: 409, message: problem };
    }

    // A Superadmin or the vertical's Head publishing work they wrote or edited (no independent reviewer).
    const selfPublished = contributors.has(cleanReviewer);
    const ownRequest = cleanReviewer === prAuthor;
    // Every merge the Studio performs, after all its checks above have passed, uses the publish token (the repo
    // admin, who may bypass main's rules). With the reviewer's own account GitHub would refuse it: an opener's
    // approval never counts, and all code paths, including apps/main-portal/public/uploads/ where every
    // article image lives, need the repository owner's code-owner review (owner decision 2026-11-30).
    // The approval itself is still recorded under the reviewer's own account below.
    // Without a publish token, a normal approval still merges with the reviewer's account (works for posts
    // without images); publishing your own work can't, because GitHub never counts the opener's approval.
    const publishToken = process.env.CMS_PUBLISH_TOKEN || process.env.GITHUB_ADMIN_TOKEN;
    if (ownRequest && !publishToken) {
      return { success: false, merged: false, status: 503, message: "Publishing your own work isn't set up on this server yet (missing publish token). Ask the site owner." };
    }
    const mergeOctokit = publishToken ? getOctokit(publishToken) : octokit;

    // CI must be green on the exact version being published (the admin token bypasses GitHub's own check).
    // Checked before recording an approval that would merge, so a retry while CI runs adds nothing.
    if (decision === "merge") {
      const ci = await ciProblem(octokit, headSha);
      if (ci) return { success: false, merged: false, status: 409, message: ci };
    }

    // Record the approval pinned to the reviewed commit (GitHub refuses one on your own PR; that's fine)
    if (!ownRequest) {
      try {
        await octokit.pulls.createReview({
          owner: REPO_OWNER,
          repo: REPO_NAME,
          pull_number: pullNumber,
          commit_id: headSha,
          event: "APPROVE",
          body: `Approved by @${reviewerUsername} (${reviewerRole}) via SSN Coding Club CMS Studio`,
        });
      } catch {
        // Quorum below uses our own count of reviews on this exact commit
      }
    }

    if (decision === "count-deputies") {
      const reviews = await octokit.paginate(octokit.pulls.listReviews, {
        owner: REPO_OWNER,
        repo: REPO_NAME,
        pull_number: pullNumber,
        per_page: 100,
      });
      const withCurrent = [...reviews, { user: { login: cleanReviewer }, state: "APPROVED", commit_id: headSha }];
      const deputyApproverCount = countDeputyApprovals(withCurrent, headSha, deputyUsernames, [...contributors]);
      if (deputyApproverCount < 2) {
        return {
          success: true,
          merged: false,
          message: `Deputy approval recorded! (${deputyApproverCount}/2 Deputy Approvals on the latest revision). Awaiting second Deputy or Vertical Head approval.`,
        };
      }
      const ci = await ciProblem(octokit, headSha);
      if (ci) return { success: false, merged: false, status: 409, message: ci };
    }

    const slug = check.articlePath.replace(/^.*\/([a-z0-9-]+)\.(?:md|json)$/, "$1");
    const { data: mergeResult } = await mergeOctokit.pulls.merge({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      pull_number: pullNumber,
      sha: headSha,
      merge_method: "squash",
      commit_title: buildMergeSubject(
        check.kind === "track" && check.articleStatus === "removed" ? "track-delete" : check.kind,
        options.targetVertical,
        options.articleTitle || "",
        slug,
        pullNumber
      ),
      commit_message: `Authored-by: @${prAuthor} <${prAuthor}@users.noreply.github.com>
${selfPublished ? "Self-published-by" : "Approved-by"}: @${reviewerUsername} <${reviewerUsername}@users.noreply.github.com> (${reviewerRole})`,
    });

    if (mergeResult.merged && selfPublished) {
      try {
        await octokit.issues.createComment({
          owner: REPO_OWNER,
          repo: REPO_NAME,
          issue_number: pullNumber,
          body: `### ✅ Published by @${reviewerUsername} (${reviewerRole}) without a second reviewer
Superadmins and a vertical's head may publish their own work. Published version: \`${headSha.slice(0, 7)}\`.`,
        });
      } catch {
        // the merge trailer still records it
      }
    }

    if (mergeResult.merged && headBranch && REVIEWABLE_BRANCH_RE.test(headBranch)) {
      try {
        await octokit.git.deleteRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${headBranch}` });
      } catch (deleteErr) {
        console.warn(`Could not delete branch ${headBranch}:`, deleteErr);
      }
    }

    return {
      success: mergeResult.merged,
      merged: Boolean(mergeResult.merged),
      message: mergeResult.merged
        ? `Successfully approved & merged PR #${pullNumber} into main! Branch ${headBranch} deleted.`
        : `GitHub did not merge PR #${pullNumber}: ${mergeResult.message}`,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Merge failed";
    // Keep GitHub's own refusal codes (e.g. 409 head changed, 405 not mergeable) so the UI can say why.
    const status = (err as { status?: number }).status;
    return {
      success: false,
      merged: false,
      status: status && status >= 400 && status < 500 ? status : undefined,
      message: errorMsg,
      // GitHub answers 409 to a merge pinned to a head sha that has since moved: the same "article changed" case.
      ...(status === 409 ? { code: "stale" as const } : {}),
    };
  }
}

/**
 * Unpublishing never touches main directly (CLAUDE.md: no direct pushes to main). It opens an
 * "unpublish" pull request that removes the article on an isolated draft branch; the request then goes
 * through the normal review queue (the vertical's Head or a Superadmin publishes it, their own included),
 * and is only merged by approveAndMergePR.
 */
export async function deletePublishedPost(
  token: string,
  vertical: string,
  slug: string,
  removerUsername: string
): Promise<{ success: boolean; message: string; pullNumber?: number; prUrl?: string }> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return { success: false, message: "Security error: Invalid article slug format. Traversal characters are strictly forbidden." };
  }
  if (!ALLOWED_VERTICALS.includes(vertical)) {
    return { success: false, message: `Invalid vertical '${vertical}'.` };
  }

  const octokit = getOctokit(token);
  const filePath = vertical === "club" ? `content/club/posts/${slug}.md` : `content/verticals/${vertical}/posts/${slug}.md`;
  let branchName = "";
  let createdBranch = false;

  try {
    const { data: refData } = await octokit.git.getRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${MAIN_BRANCH}` });
    const { data: existing } = await octokit.repos.getContent({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      path: filePath,
      ref: refData.object.sha,
    });
    if (Array.isArray(existing) || !("sha" in existing) || !existing.sha) {
      return { success: false, message: "Article file not found." };
    }

    branchName = `draft/${vertical}/unpublish-${slug}-${Date.now().toString().slice(-5)}`;
    await octokit.git.createRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `refs/heads/${branchName}`, sha: refData.object.sha });
    createdBranch = true;

    await octokit.repos.deleteFile({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      path: filePath,
      message: `chore(${vertical}): unpublish ${slug} [skip vercel]`,
      sha: existing.sha,
      branch: branchName,
    });

    const { data: pr } = await octokit.pulls.create({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      title: `chore(${vertical}): unpublish ${slug}`,
      head: branchName,
      base: MAIN_BRANCH,
      body: `## Unpublish request\n\n@${removerUsername} asked to remove \`${filePath}\` from the website.\n\nThe article stays live until this request is approved and merged through CMS Studio review.`,
    });

    return {
      success: true,
      pullNumber: pr.number,
      prUrl: pr.html_url,
      message: `Unpublish request opened as PR #${pr.number}. The article stays live until it is approved.`,
    };
  } catch (err: unknown) {
    if (createdBranch) {
      try {
        await octokit.git.deleteRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${branchName}` });
      } catch {
        // best effort
      }
    }
    const errorMsg = err instanceof Error ? err.message : "Failed to open the unpublish request";
    return { success: false, message: errorMsg };
  }
}



export interface PublishedPostMetadata {
  slug: string;
  vertical: string;
  title: string;
  date: string;
  author: string;
  summary: string;
  coverImage?: string;
  tags?: string[];
  filePath: string;
}

export async function listAllPublishedPostsFromGitHub(
  token: string
): Promise<PublishedPostMetadata[]> {
  const octokit = getOctokit(token);

  try {
    const { data: treeData } = await octokit.git.getTree({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      tree_sha: MAIN_BRANCH,
      recursive: "true",
    });

    if (treeData.truncated) {
      console.warn("GitHub returned a truncated file tree for main: the published-posts list may be incomplete.");
    }
    const postItems = treeData.tree.filter(
      (item) =>
        item.type === "blob" &&
        item.path &&
        (
          (item.path.startsWith("content/verticals/") && item.path.includes("/posts/") && item.path.endsWith(".md")) ||
          (item.path.startsWith("content/club/posts/") && item.path.endsWith(".md"))
        )
    );

    const posts: PublishedPostMetadata[] = await mapWithConcurrency(
      postItems,
      GITHUB_FANOUT_LIMIT,
      async (item) => {
        const filePath = item.path!;
        let vertical = "club";
        if (filePath.startsWith("content/verticals/")) {
          const parts = filePath.split("/");
          vertical = parts[2];
        }

        const fileName = filePath.split("/").pop() || "";
        const slug = fileName.replace(/\.md$/, "");

        try {
          const { data: blob } = await octokit.git.getBlob({
            owner: REPO_OWNER,
            repo: REPO_NAME,
            file_sha: item.sha!,
          });

          const rawContent = Buffer.from(blob.content, "base64").toString("utf-8");
          const { data } = safeMatter(rawContent);

          return {
            slug,
            vertical,
            title: data.title || slug,
            date: normalizeContentDate(data.date),
            author: data.author || "SSN Coding Club Member",
            summary: data.summary || "",
            coverImage: data.coverImage || "",
            tags: Array.isArray(data.tags) ? data.tags : [],
            filePath,
          };
        } catch (blobErr) {
          console.warn(`Could not read ${filePath} from GitHub; listing it by its slug:`, blobErr);
          return {
            slug,
            vertical,
            title: slug,
            date: "",
            author: "SSN Coding Club Member",
            summary: "",
            filePath,
          };
        }
      }
    );

    posts.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    return posts;
  } catch (err) {
    // Surface the failure: returning [] made callers think the repo had no articles.
    console.error("Error fetching published posts tree from GitHub:", err);
    throw err;
  }
}

// -------------------------------------------------------------
// Cross-Device Personal Draft Branch Functions (Zero-DB Cloud Persistence)
// -------------------------------------------------------------

export interface PersonalDraftParams {
  token: string;
  authorUsername: string;
  authorDisplayName: string;
  vertical: string;
  slug: string;
  title: string;
  summary: string;
  coverImage?: string;
  targetPortals?: string[];
  tags: string[];
  markdownBody: string;
  pendingImages?: PendingImage[];
  placement?: Placement | null;
}

export interface PersonalDraftInfo {
  branch: string;
  slug: string;
  vertical: string;
  title: string;
  updatedAt: string;
}

/**
 * Pushes WIP draft directly to a personal Git draft branch without opening a PR.
 * Branch name format: drafts/{authorUsername}/{slug}
 */
export async function savePersonalDraftBranch(params: PersonalDraftParams): Promise<{ branch: string; commitSha: string; unchanged?: boolean }> {
  const octokit = getOctokit(params.token);
  const {
    authorUsername,
    authorDisplayName,
    vertical,
    slug,
    title,
    summary,
    targetPortals,
    tags,
    markdownBody,
    pendingImages,
  } = params;

  if (!ALLOWED_VERTICALS.includes(vertical)) {
    throw new Error(`Invalid technical vertical: '${vertical}'. Must be one of: ${ALLOWED_VERTICALS.join(", ")}`);
  }

  const unresolvedImages = findUnresolvedLocalImageUrls(markdownBody, params.coverImage, pendingImages);
  if (unresolvedImages.length > 0) {
    throw new Error(
      `Some images were never uploaded (${unresolvedImages.length}); they only exist in your browser. ` +
        "Re-add the cover image and any broken inline images, then sync again."
    );
  }

  const cleanSlug = (slug || title || "untitled")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 50);

  const branchName = `drafts/${authorUsername.toLowerCase()}/${cleanSlug}`;

  // 1. Check if branch already exists, or branch off main
  let branchSha: string;
  try {
    const { data: refData } = await octokit.git.getRef({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      ref: `heads/${branchName}`,
    });
    branchSha = refData.object.sha;
  } catch {
    // Branch doesn't exist, branch off main
    const { data: mainRef } = await octokit.git.getRef({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      ref: `heads/${MAIN_BRANCH}`,
    });
    branchSha = mainRef.object.sha;
    await octokit.git.createRef({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      ref: `refs/heads/${branchName}`,
      sha: branchSha,
    });
  }

  // 2. Process and upload pending images on this draft branch
  let processedBody = markdownBody;
  let processedCoverImage = params.coverImage || "";

  if (pendingImages && pendingImages.length > 0) {
    for (const img of pendingImages) {
      if (!isSafePendingImage(img.filename, img.base64)) {
        continue;
      }
      const ext = img.filename.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "png";
      const base = img.filename.replace(/\.[^/.]+$/, "").toLowerCase().replace(/[^a-z0-9_-]/g, "_");
      const cleanImgName = `${Date.now()}-${base}.${ext}`;
      const imgPath = `apps/main-portal/public/uploads/${cleanImgName}`;
      const permanentUrl = `/uploads/${cleanImgName}`;

      await octokit.repos.createOrUpdateFileContents({
        owner: REPO_OWNER,
        repo: REPO_NAME,
        path: imgPath,
        message: `chore(media): save ${cleanImgName} to draft branch`,
        content: img.base64,
        branch: branchName,
      });

      if (img.placeholderUrl) {
        processedBody = processedBody.replaceAll(img.placeholderUrl, permanentUrl);
        if (processedCoverImage === img.placeholderUrl) {
          processedCoverImage = permanentUrl;
        }
      }
    }
  }

  // 3. Prepare markdown frontmatter
  const today = new Date().toISOString().split("T")[0];
  const fileData = {
    title: title || "Untitled Draft",
    date: today,
    author: authorDisplayName || authorUsername,
    authorUsername,
    authorAvatar: `https://github.com/${authorUsername}.png`,
    summary: summary || "",
    targetPortals: resolveTargetPortals(vertical, targetPortals),
    vertical: vertical || "club",
    ...(processedCoverImage ? { coverImage: processedCoverImage } : {}),
    tags: tags && tags.length > 0 ? tags : [vertical],
    ...(vertical !== "club" && params.placement ? { placement: params.placement } : {}),
    isWipDraft: true,
  };

  const fileContent = matter.stringify(processedBody, fileData);
  const contentBase64 = Buffer.from(fileContent, "utf-8").toString("base64");

  const filePath =
    vertical === "club"
      ? `content/club/posts/${cleanSlug}.md`
      : `content/verticals/${vertical}/posts/${cleanSlug}.md`;

  // 4. Get file SHA if it already exists on this draft branch to update it cleanly
  let existingSha: string | undefined;
  try {
    const { data: fileRes } = await octokit.repos.getContent({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      path: filePath,
      ref: branchName,
    });
    if ("sha" in fileRes) {
      existingSha = fileRes.sha;
    }
    // Same text already saved: don't add an empty commit to the draft's history.
    if (!Array.isArray(fileRes) && "content" in fileRes && typeof fileRes.content === "string") {
      if (Buffer.from(fileRes.content, "base64").toString("utf-8") === fileContent) {
        return { branch: branchName, commitSha: branchSha, unchanged: true };
      }
    }
  } catch {
    // File doesn't exist yet
  }

  const { data: commitRes } = await octokit.repos.createOrUpdateFileContents({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    path: filePath,
    message: `draft(${vertical}): update wip draft ${cleanSlug} [skip vercel]`,
    content: contentBase64,
    branch: branchName,
    sha: existingSha,
    author: {
      name: authorDisplayName || authorUsername,
      email: `${authorUsername}@users.noreply.github.com`,
    },
    committer: {
      name: "SSN Coding Club Studio",
      email: "bot@ssncodingclub.org",
    },
  });

  return {
    branch: branchName,
    commitSha: commitRes.commit.sha || "",
  };
}

/**
 * Lists all personal WIP draft branches for a user (drafts/{authorUsername}/*)
 */
export async function listPersonalDraftBranches(token: string, authorUsername: string): Promise<PersonalDraftInfo[]> {
  const octokit = getOctokit(token);
  try {
    const prefix = `drafts/${authorUsername.toLowerCase()}/`;
    // Only this user's refs, with no 100-branch cut-off.
    const refs = await octokit.paginate(octokit.git.listMatchingRefs, {
      owner: REPO_OWNER,
      repo: REPO_NAME,
      ref: `heads/${prefix}`,
      per_page: 100,
    });
    const userDraftBranches = refs.map((r) => ({
      name: r.ref.replace(/^refs\/heads\//, ""),
      commit: { sha: r.object.sha },
    }));
    const results: PersonalDraftInfo[] = [];

    for (const b of userDraftBranches) {
      try {
        const { data: commitData } = await octokit.repos.getCommit({
          owner: REPO_OWNER,
          repo: REPO_NAME,
          ref: b.commit.sha,
        });

        const slug = b.name.replace(prefix, "");
        results.push({
          branch: b.name,
          slug,
          vertical: "unknown",
          title: slug.replace(/-/g, " "),
          updatedAt: commitData.commit.committer?.date || new Date().toISOString(),
        });
      } catch {
        // continue
      }
    }

    return results;
  } catch (err) {
    console.error("Error listing personal draft branches:", err);
    return [];
  }
}

/**
 * Retrieves draft content from a personal draft branch
 */
export async function getPersonalDraftBranch(token: string, branchName: string) {
  const octokit = getOctokit(token);
  try {
    const { data: commit } = await octokit.repos.getCommit({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      ref: branchName,
    });

    // The branch is cut from main, so its tree contains every published post. Only the article
    // this branch actually changed is the draft.
    const { data: comparison } = await octokit.repos.compareCommits({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      base: MAIN_BRANCH,
      head: commit.sha,
    });
    const changed = (comparison.files || []).filter(
      (f) => f.status !== "removed" && /^content\/.+\/posts\/[a-z0-9-]+\.md$/.test(f.filename)
    );
    const postFile = changed.length > 0 ? { path: changed[changed.length - 1].filename, sha: changed[changed.length - 1].sha } : null;

    if (!postFile || !postFile.sha) {
      throw new Error("No article file found in draft branch");
    }

    const { data: blob } = await octokit.git.getBlob({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      file_sha: postFile.sha,
    });

    const rawContent = Buffer.from(blob.content, "base64").toString("utf-8");
    const { data: frontmatter, content: markdownBody } = safeMatter(rawContent);

    return {
      title: frontmatter.title || "",
      vertical: frontmatter.vertical || "club",
      summary: frontmatter.summary || "",
      coverImage: frontmatter.coverImage || "",
      tags: Array.isArray(frontmatter.tags) ? frontmatter.tags : [],
      targetPortals: Array.isArray(frontmatter.targetPortals) ? frontmatter.targetPortals : ["main-portal"],
      placement: parsePlacement(frontmatter.placement),
      markdownBody,
    };
  } catch (err) {
    console.error(`Error loading personal draft branch ${branchName}:`, err);
    throw err;
  }
}



/**
 * A blog being merged may say where it sits in a learning track (frontmatter `placement`). Re-check it
 * against the track on CURRENT main (not the PR's recorded base), so a topic removed after the PR was
 * opened can't leave a dangling placement. Returns a reason to refuse, or null.
 */
export async function placementProblemAtMerge(octokit: Octokit, articlePath: string, headSha: string): Promise<string | null> {
  const { data: file } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path: articlePath, ref: headSha });
  if (Array.isArray(file) || !("content" in file) || typeof file.content !== "string") return null;
  const raw = safeMatter(Buffer.from(file.content, "base64").toString("utf-8")).data.placement;
  if (raw === undefined || raw === null) return null; // a blank `placement:` means none
  const vertical = articlePath.match(/^content\/verticals\/([^/]+)\/posts\//)?.[1];
  if (!vertical) return "Only vertical blogs can be placed in a learning track. Remove the placement.";
  const placement = parsePlacement(raw);
  if (!placement) return "This blog's placement is malformed. Edit the blog and pick its place again (or none).";
  let track: unknown = null;
  try {
    const { data: tf } = await octokit.repos.getContent({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      path: `content/verticals/${vertical}/tracks/${placement.track}.json`,
      ref: MAIN_BRANCH,
    });
    if (!Array.isArray(tf) && "content" in tf && typeof tf.content === "string") {
      const parsed = validateTrack(JSON.parse(Buffer.from(tf.content, "base64").toString("utf-8")), { vertical });
      track = parsed.track;
    }
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status !== 404 && !(err instanceof SyntaxError)) throw err;
  }
  const problems = placementErrors(placement, { vertical, tracks: track ? { [placement.track]: track as Track } : {} });
  if (problems.length === 0) return null;
  const where = [placement.track, placement.topic, placement.subtopic].filter(Boolean).join(" › ");
  return `This blog is placed under "${where}", which doesn't exist on main any more. Edit the blog and pick another place (or none).`;
}

/** One learning track as the CMS pickers need it (no resource items). */
export interface TrackOutline {
  slug: string;
  title: string;
  topics: { id: string; title: string; subtopics: { id: string; title: string }[] }[];
}

/** Valid tracks of a vertical on current main (invalid files are skipped; CI blocks them anyway). */
export async function listTracksOnMain(octokit: Octokit, vertical: string): Promise<{ slug: string; track: Track }[]> {
  if (vertical === "club") return [];
  let listing: unknown;
  try {
    ({ data: listing } = await octokit.repos.getContent({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      path: `content/verticals/${vertical}/tracks`,
      ref: MAIN_BRANCH,
    }));
  } catch (err) {
    if ((err as { status?: number }).status === 404) return [];
    throw err;
  }
  if (!Array.isArray(listing)) return [];
  const files = (listing as { name: string; path: string; type: string }[]).filter(
    (e) => e.type === "file" && e.name.endsWith(".json") && TRACK_SLUG_RE.test(e.name.slice(0, -5))
  );
  const out: { slug: string; track: Track }[] = [];
  for (const entry of files.slice(0, 50)) {
    const { data: file } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path: entry.path, ref: MAIN_BRANCH });
    if (Array.isArray(file) || !("content" in file) || typeof file.content !== "string") continue;
    try {
      const slug = entry.name.slice(0, -5);
      const result = validateTrack(JSON.parse(Buffer.from(file.content, "base64").toString("utf-8")), { vertical, slug });
      if (result.track) out.push({ slug, track: result.track });
    } catch {
      // not JSON: skipped
    }
  }
  return out.sort((a, b) => a.track.title.localeCompare(b.track.title));
}

export function trackOutline(slug: string, track: Track): TrackOutline {
  return {
    slug,
    title: track.title,
    topics: track.topics.map((t) => ({
      id: t.id,
      title: t.title,
      subtopics: (t.subtopics || []).map((s) => ({ id: s.id, title: s.title })),
    })),
  };
}

/**
 * Why a placement can't be used for a new submission (null = fine). Checked against current main.
 */
export async function placementProblemOnSubmit(octokit: Octokit, vertical: string, raw: unknown): Promise<string | null> {
  if (raw === undefined || raw === null) return null;
  if (vertical === "club") return "Club announcements can't be placed in a learning track.";
  const placement = parsePlacement(raw);
  if (!placement) return "That track placement isn't valid. Pick the track, topic and subtopic again.";
  const tracks = Object.fromEntries((await listTracksOnMain(octokit, vertical)).map((t) => [t.slug, t.track]));
  const problems = placementErrors(placement, { vertical, tracks });
  return problems.length ? `${problems[0]} Pick another place for this blog (or none).` : null;
}

/** Placement of an article plus a readable label from the track on main (marked if it no longer exists). */
async function placementInfo(octokit: Octokit, vertical: string, raw: unknown): Promise<{ placement: Placement | null; placementLabel: string | null }> {
  const placement = parsePlacement(raw);
  if (!placement || vertical === "club") return { placement: null, placementLabel: null };
  try {
    const found = (await listTracksOnMain(octokit, vertical)).find((t) => t.slug === placement.track);
    const label = found ? placementLabel(placement, found.track) : null;
    return { placement, placementLabel: label ?? `${[placement.track, placement.topic, placement.subtopic].filter(Boolean).join(" › ")} (no longer exists)` };
  } catch {
    return { placement, placementLabel: [placement.track, placement.topic, placement.subtopic].filter(Boolean).join(" › ") };
  }
}

// ---------------------------------------------------------------------------
// Learning-track pull requests (Phase 3b): one track file per PR on a track/<v>/<slug>-<id> branch.
// ---------------------------------------------------------------------------

function decodeContent(file: unknown): string | null {
  if (!file || Array.isArray(file) || typeof file !== "object" || !("content" in file)) return null;
  const c = (file as { content?: unknown }).content;
  return typeof c === "string" ? Buffer.from(c, "base64").toString("utf-8") : null;
}

async function readTrackAt(octokit: Octokit, path: string, ref: string): Promise<{ raw: string; json: unknown } | null> {
  try {
    const { data } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path, ref });
    const raw = decodeContent(data);
    if (raw === null) return null;
    try {
      return { raw, json: JSON.parse(raw) };
    } catch {
      return { raw, json: undefined };
    }
  } catch (err) {
    if ((err as { status?: number }).status === 404) return null;
    throw err;
  }
}

/**
 * Why the track at `ref` can't be merged (null = fine): schema, and id permanence against current main.
 */
export async function trackProblemAt(octokit: Octokit, path: string, vertical: string, ref: string): Promise<string | null> {
  const slug = path.replace(/^.*\/([a-z0-9-]+)\.json$/, "$1");
  const head = await readTrackAt(octokit, path, ref);
  if (!head) return "The track file is missing from this pull request.";
  if (head.json === undefined) return "The track file isn't valid JSON.";
  const result = validateTrack(head.json, { vertical, slug, bytes: Buffer.byteLength(head.raw) });
  if (!result.track) return `The track has problems: ${result.errors.slice(0, 3).join(" ")}`;
  const onMain = await readTrackAt(octokit, path, MAIN_BRANCH);
  if (onMain?.json !== undefined && onMain) {
    const published = validateTrack(onMain.json, { vertical, slug });
    if (published.track) {
      const problems = trackEditProblems(published.track, result.track);
      if (problems.length) return problems[0];
    }
  }
  return null;
}

/** Review preview of a track PR. */
async function getPRTrackContent(
  octokit: Octokit,
  check: { articlePath: string; vertical: string; articleStatus?: string },
  prData: { head: { sha: string; ref: string }; title: string; user?: { login?: string } | null },
  pullNumber: number
) {
  const slug = check.articlePath.replace(/^.*\/([a-z0-9-]+)\.json$/, "$1");
  const removing = check.articleStatus === "removed";
  // A deletion request shows the track as it is live now.
  const head = await readTrackAt(octokit, check.articlePath, removing ? MAIN_BRANCH : prData.head.sha);
  if (!head) throw new Error("This pull request's track file can't be read.");
  const result =
    head.json === undefined
      ? { track: null, errors: ["The track file isn't valid JSON."] }
      : validateTrack(head.json, { vertical: check.vertical, slug, bytes: Buffer.byteLength(head.raw) });
  return {
    kind: "track" as const,
    /** true when the track already exists on main (an edit or a deletion). */
    isEdit: check.articleStatus === "modified" || removing,
    baseAuthorUsername: "",
    filePath: check.articlePath,
    vertical: check.vertical,
    slug,
    /** null when the file at the PR head is invalid; it can then only be sent back (approve re-checks). */
    track: result.track,
    /** true for a request to delete the whole track. */
    deleting: removing,
    trackErrors: result.errors,
    title: result.track?.title || slug,
    summary: result.track?.summary || "",
    markdownBody: "",
    tags: [] as string[],
    coverImage: "",
    // The PR opener is the track's author (tracks have no byline).
    author: prData.user?.login || "unknown",
    authorUsername: "",
    branch: prData.head.ref,
    headSha: prData.head.sha,
    pullNumber,
    placement: null,
    placementLabel: null,
  };
}

export interface TrackSubmitParams {
  token: string;
  authorUsername: string;
  authorDisplayName: string;
  vertical: string;
  slug: string;
  /** Already validated with validateTrack by the route. */
  track: Track;
  mode: "create" | "edit" | "delete";
  pullNumber?: number;
  expectedHeadSha?: string;
}

function trackPrBody(p: TrackSubmitParams, isNew: boolean) {
  const topics = p.track.topics.length;
  const items = p.track.topics.reduce((n, t) => n + (t.items?.length || 0) + (t.subtopics || []).reduce((m, s) => m + (s.items?.length || 0), 0), 0);
  return `## Learning track ${isNew ? "proposal" : "update"}

- **Track:** ${p.track.title.replace(/[\r\n]+/g, " ")} (\`${p.slug}\`)
- **Vertical:** ${p.vertical}
- **Proposed by:** ${p.authorDisplayName} (@${p.authorUsername})
- **Contents:** ${topics} topic${topics === 1 ? "" : "s"}, ${items} resource${items === 1 ? "" : "s"}

## Editorial Governance
- [x] Validated against the shared track schema
- [x] Isolated track branch created
- [ ] Awaiting publish by the vertical's Head or a Superadmin into \`${MAIN_BRANCH}\``;
}

/**
 * Create or update a learning-track PR. Throws an Error with `status` for user-facing failures.
 */
export async function submitTrackPullRequest(p: TrackSubmitParams): Promise<DraftResult> {
  const octokit = getOctokit(p.token);
  const path = `content/verticals/${p.vertical}/tracks/${p.slug}.json`;
  const content = Buffer.from(JSON.stringify(p.track, null, 2) + "\n", "utf-8").toString("base64");
  const fail = (message: string, status: number) => Object.assign(new Error(message), { status });

  const onMain = await readTrackAt(octokit, path, MAIN_BRANCH);
  if (p.mode === "delete") return requestTrackDeletion(octokit, p, path, onMain !== null);
  if (!p.pullNumber) {
    if (p.mode === "create" && onMain) throw fail(`A track called "${p.slug}" already exists in ${p.vertical}. Pick another name, or edit it instead.`, 409);
    if (p.mode === "edit" && !onMain) throw fail(`There is no published track "${p.slug}" in ${p.vertical} to edit.`, 404);
  }
  if (onMain && onMain.json !== undefined) {
    const published = validateTrack(onMain.json, { vertical: p.vertical, slug: p.slug });
    if (published.track) {
      const problems = trackEditProblems(published.track, p.track);
      if (problems.length) throw fail(problems[0], 400);
    }
  }

  let branch: string;
  let existingSha: string | undefined;
  if (p.pullNumber) {
    const { data: pr } = await octokit.pulls.get({ owner: REPO_OWNER, repo: REPO_NAME, pull_number: p.pullNumber });
    if (pr.state !== "open") throw fail(`PR #${p.pullNumber} is not open.`, 400);
    if (pr.base.ref !== MAIN_BRANCH || pr.head.repo?.full_name !== `${REPO_OWNER}/${REPO_NAME}`) {
      throw fail(`PR #${p.pullNumber} can't be updated from the Studio.`, 400);
    }
    if (!pr.head.ref.startsWith(`track/${p.vertical}/`) || !REVIEWABLE_BRANCH_RE.test(pr.head.ref)) {
      throw fail(`PR #${p.pullNumber} is not a learning-track proposal for ${p.vertical}.`, 400);
    }
    if (!p.expectedHeadSha || pr.head.sha !== p.expectedHeadSha) {
      throw fail(`PR #${p.pullNumber} changed since you opened it. Reload it before saving.`, 409);
    }
    const files = await octokit.paginate(octokit.pulls.listFiles, { owner: REPO_OWNER, repo: REPO_NAME, pull_number: p.pullNumber, per_page: 100 });
    const listingError = assertCompletePRListing(pr, files.length);
    if (listingError) throw fail(listingError, 400);
    const check = validateArticlePRFiles(files);
    if (!check.ok || check.kind !== "track" || check.articlePath !== path) {
      throw fail(`PR #${p.pullNumber} changes a different file, so this track can't be saved into it.`, 400);
    }
    if (check.articleStatus === "removed") {
      throw fail(`PR #${p.pullNumber} is a request to delete this track. Withdraw it instead of editing it.`, 400);
    }
    branch = pr.head.ref;
    const { data: current } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path, ref: branch });
    existingSha = !Array.isArray(current) && "sha" in current ? current.sha : undefined;
  } else {
    const { data: refData } = await octokit.git.getRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${MAIN_BRANCH}` });
    branch = `track/${p.vertical}/${p.slug}-${Date.now().toString().slice(-5)}`;
    await octokit.git.createRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `refs/heads/${branch}`, sha: refData.object.sha });
    if (onMain) {
      try {
        const { data: current } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path, ref: branch });
        existingSha = !Array.isArray(current) && "sha" in current ? current.sha : undefined;
      } catch (err) {
        await deleteBranchQuietly(octokit, branch);
        throw err;
      }
    }
  }

  // A branch this request created is removed again if a later step fails; an existing PR's branch is never touched.
  const createdBranch = !p.pullNumber;
  try {
  await octokit.repos.createOrUpdateFileContents({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    path,
    branch,
    sha: existingSha,
    content,
    message: p.pullNumber ? `fix(${p.vertical}): update track ${p.slug} [skip vercel]` : `feat(${p.vertical}): track ${p.slug} [skip vercel]`,
    author: { name: p.authorDisplayName || p.authorUsername, email: `${p.authorUsername}@users.noreply.github.com` },
    committer: { name: "SSN Coding Club Studio", email: "bot@ssncodingclub.org" },
  });

  if (p.pullNumber) {
    const { data: pr } = await octokit.pulls.get({ owner: REPO_OWNER, repo: REPO_NAME, pull_number: p.pullNumber });
    await octokit.issues.createComment({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      issue_number: p.pullNumber,
      body: `### 🚀 Track updated by @${p.authorUsername}\nThe learning track has been revised and is ready for re-review.`,
    });
    return { pullNumber: p.pullNumber, prUrl: pr.html_url, branch };
  }

  const title = p.track.title.replace(/[\r\n]+/g, " ").trim();
  const { data: pr } = await octokit.pulls.create({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    title: `feat(${p.vertical}): track ${title}`,
    head: branch,
    base: MAIN_BRANCH,
    body: trackPrBody(p, !onMain),
  });
  return { pullNumber: pr.number, prUrl: pr.html_url, branch };
  } catch (err) {
    if (createdBranch) await deleteBranchQuietly(octokit, branch);
    throw err;
  }
}

/** Best-effort removal of a branch this request created, so a failed step leaves nothing behind. */
export async function deleteBranchQuietly(octokit: Octokit, branch: string): Promise<void> {
  try {
    await octokit.git.deleteRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${branch}` });
  } catch {
    // best effort
  }
}

/** How many published blogs are placed in each section of a track: { "<topicId>" | "<topicId>/<subId>": n }. */
export async function placedCountsOnMain(octokit: Octokit, vertical: string, trackSlug: string): Promise<Record<string, number>> {
  const { data: ref } = await octokit.git.getRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${MAIN_BRANCH}` });
  const { data: tree } = await octokit.git.getTree({ owner: REPO_OWNER, repo: REPO_NAME, tree_sha: ref.object.sha, recursive: "true" });
  const prefix = `content/verticals/${vertical}/posts/`;
  const posts = (tree.tree || []).filter((e) => e.type === "blob" && e.path?.startsWith(prefix) && e.path.endsWith(".md") && e.sha);
  if (tree.truncated) console.warn("GitHub returned a truncated file tree for main: placement counts may be incomplete.");
  const counts: Record<string, number> = {};
  const placements = await mapWithConcurrency(posts, GITHUB_FANOUT_LIMIT, async (post) => {
    const { data: blob } = await octokit.git.getBlob({ owner: REPO_OWNER, repo: REPO_NAME, file_sha: post.sha! });
    return parsePlacement(safeMatter(Buffer.from(blob.content, "base64").toString("utf-8")).data.placement);
  });
  for (const placement of placements) {
    if (!placement || placement.track !== trackSlug) continue;
    const key = placement.subtopic ? `${placement.topic}/${placement.subtopic}` : placement.topic;
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}


// ---------------------------------------------------------------------------
// Mistake recovery: stale-change guard, withdraw, restore, track deletion.
// ---------------------------------------------------------------------------

async function blobShaAt(octokit: Octokit, path: string, ref: string): Promise<string | null> {
  try {
    const { data } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path, ref });
    return !Array.isArray(data) && "sha" in data ? data.sha : null;
  } catch (err) {
    if ((err as { status?: number }).status === 404) return null;
    throw err;
  }
}

/**
 * Refuse to merge if the file this PR changes was changed on main after the PR's branch was made
 * (another edit, unpublish or track change merged meanwhile). Git could otherwise combine or silently
 * overwrite the two changes. Returns a reason, or null.
 */
export async function changedOnMainSinceBranching(octokit: Octokit, path: string, headSha: string): Promise<string | null> {
  const { data: cmp } = await octokit.repos.compareCommits({ owner: REPO_OWNER, repo: REPO_NAME, base: MAIN_BRANCH, head: headSha });
  const mergeBase = cmp.merge_base_commit?.sha;
  if (!mergeBase) return "Couldn't compare this pull request with main. Try again.";
  const [atBase, onMain] = await Promise.all([blobShaAt(octokit, path, mergeBase), blobShaAt(octokit, path, MAIN_BRANCH)]);
  if (atBase === onMain) return null;
  return "This page was changed on the live site after this request was opened (another change to it was merged). Ask the author to withdraw this request and redo the change on the latest version.";
}

/**
 * Like changedOnMainSinceBranching for many files: ONE comparison finds the merge base, then each file is read
 * a few at a time. Returns the first (in the given order) file changed on main, with the reason, or null.
 */
export async function changedOnMainSinceBranchingMany(octokit: Octokit, paths: string[], headSha: string): Promise<{ path: string; message: string } | null> {
  if (paths.length === 0) return null;
  const { data: cmp } = await octokit.repos.compareCommits({ owner: REPO_OWNER, repo: REPO_NAME, base: MAIN_BRANCH, head: headSha });
  const mergeBase = cmp.merge_base_commit?.sha;
  if (!mergeBase) return { path: paths[0], message: "Couldn't compare this pull request with main. Try again." };
  const moved = await mapWithConcurrency(paths, GITHUB_FANOUT_LIMIT, async (path) => {
    const [atBase, onMain] = await Promise.all([blobShaAt(octokit, path, mergeBase), blobShaAt(octokit, path, MAIN_BRANCH)]);
    return atBase !== onMain;
  });
  const i = moved.findIndex(Boolean);
  return i < 0
    ? null
    : { path: paths[i], message: "This page was changed on the live site after this request was opened (another change to it was merged). Ask the author to withdraw this request and redo the change on the latest version." };
}

/**
 * Close the caller's own pending CMS pull request (or any, for a Superadmin) and delete its branch.
 * Nothing reaches main, so no approval is needed.
 */
export async function withdrawPullRequest(
  token: string,
  pullNumber: number,
  login: string,
  /** Superadmin, or Head of the PR's vertical (taken from its branch) — full control there. */
  managesVertical: (vertical: string) => boolean
): Promise<{ status: number; message: string }> {
  const octokit = getOctokit(token);
  const { data: pr } = await octokit.pulls.get({ owner: REPO_OWNER, repo: REPO_NAME, pull_number: pullNumber });
  if (pr.state !== "open") return { status: 400, message: `PR #${pullNumber} is already closed.` };
  if (pr.base.ref !== MAIN_BRANCH || pr.head.repo?.full_name !== `${REPO_OWNER}/${REPO_NAME}` || !REVIEWABLE_BRANCH_RE.test(pr.head.ref)) {
    return { status: 400, message: `PR #${pullNumber} wasn't made by the Studio, so it can't be withdrawn here.` };
  }
  const isAuthor = (pr.user?.login || "").toLowerCase() === login.toLowerCase();
  if (!isAuthor) {
    // The vertical comes from the files the PR changes (never from its branch name, which anyone can choose).
    const files = await octokit.paginate(octokit.pulls.listFiles, { owner: REPO_OWNER, repo: REPO_NAME, pull_number: pullNumber, per_page: 100 });
    const check = validateArticlePRFiles(files);
    if (!check.ok || !managesVertical(check.vertical)) {
      return { status: 403, message: "You can only withdraw your own submissions (Heads: any in their vertical)." };
    }
  }
  await octokit.issues.createComment({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    issue_number: pullNumber,
    body: `### ↩️ Withdrawn by @${login}\nThis request was withdrawn in CMS Studio. Nothing was published.`,
  });
  await octokit.pulls.update({ owner: REPO_OWNER, repo: REPO_NAME, pull_number: pullNumber, state: "closed" });
  try {
    await octokit.git.deleteRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${pr.head.ref}` });
  } catch (err) {
    console.warn(`Could not delete branch ${pr.head.ref}:`, err);
  }
  return { status: 200, message: `PR #${pullNumber} withdrawn.` };
}

export interface UnpublishedPost {
  vertical: string;
  slug: string;
  title: string;
  /** Commit whose parent still has the article. */
  removedIn: string;
  removedAt: string;
}

const UNPUBLISH_SUBJECT_RE = /^chore\(([a-z0-9-]+)\): unpublish ([a-z0-9]+(?:-[a-z0-9]+)*) \(#\d+\)$/;

/** Articles unpublished through the Studio (recent history of main) that aren't live again. */
export async function listRecentlyUnpublished(token: string, limit = 200): Promise<UnpublishedPost[]> {
  const octokit = getOctokit(token);
  const { data: commits } = await octokit.repos.listCommits({ owner: REPO_OWNER, repo: REPO_NAME, sha: MAIN_BRANCH, per_page: Math.min(limit, 100) });
  const seen = new Set<string>();
  const out: UnpublishedPost[] = [];
  for (const c of commits) {
    const m = UNPUBLISH_SUBJECT_RE.exec((c.commit.message || "").split("\n")[0]);
    if (!m || !c.parents?.[0]) continue;
    const [, vertical, slug] = m;
    if (!ALLOWED_VERTICALS.includes(vertical) || seen.has(`${vertical}/${slug}`)) continue;
    seen.add(`${vertical}/${slug}`);
    const path = vertical === "club" ? `content/club/posts/${slug}.md` : `content/verticals/${vertical}/posts/${slug}.md`;
    if ((await blobShaAt(octokit, path, MAIN_BRANCH)) !== null) continue; // already live again
    let title = slug;
    try {
      const { data } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path, ref: c.parents[0].sha });
      if (!Array.isArray(data) && "content" in data && typeof data.content === "string") {
        title = String(safeMatter(Buffer.from(data.content, "base64").toString("utf-8")).data.title || slug);
      }
    } catch {
      continue;
    }
    out.push({ vertical, slug, title, removedIn: c.sha, removedAt: c.commit.committer?.date || c.commit.author?.date || "" });
  }
  return out;
}

/**
 * Open a PR that puts an unpublished article back exactly as it was (same slug, byline, date, placement,
 * so its comment thread and readers' progress return). Reviewed like any article by its requester.
 */
export async function restoreUnpublishedPost(token: string, vertical: string, slug: string, login: string): Promise<DraftResult> {
  const fail = (message: string, status: number) => Object.assign(new Error(message), { status });
  if (!ALLOWED_VERTICALS.includes(vertical) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw fail("Invalid article.", 400);
  const octokit = getOctokit(token);
  const found = (await listRecentlyUnpublished(token)).find((p) => p.vertical === vertical && p.slug === slug);
  if (!found) throw fail(`"${slug}" isn't in the recently unpublished list (or it is already live).`, 404);
  const path = vertical === "club" ? `content/club/posts/${slug}.md` : `content/verticals/${vertical}/posts/${slug}.md`;
  const { data: commit } = await octokit.repos.getCommit({ owner: REPO_OWNER, repo: REPO_NAME, ref: found.removedIn });
  const parent = commit.parents?.[0]?.sha;
  if (!parent) throw fail("Couldn't find the version before it was unpublished.", 404);
  const { data: old } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path, ref: parent });
  if (Array.isArray(old) || !("content" in old) || typeof old.content !== "string") throw fail("Couldn't read the unpublished article.", 404);

  const { data: refData } = await octokit.git.getRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${MAIN_BRANCH}` });
  const branch = `draft/${vertical}/restore-${slug}-${Date.now().toString().slice(-5)}`;
  await octokit.git.createRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `refs/heads/${branch}`, sha: refData.object.sha });
  try {
    await octokit.repos.createOrUpdateFileContents({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      path,
      branch,
      content: old.content.replace(/\n/g, ""),
      message: `feat(${vertical}): restore ${slug} [skip vercel]`,
      committer: { name: "SSN Coding Club Studio", email: "bot@ssncodingclub.org" },
    });
    const { data: pr } = await octokit.pulls.create({
      owner: REPO_OWNER,
      repo: REPO_NAME,
      title: `feat(${vertical}): restore ${found.title.replace(/[\r\n]+/g, " ")}`,
      head: branch,
      base: MAIN_BRANCH,
      body: `## Restore request\n\n@${login} asked to put \`${path}\` back on the website exactly as it was before it was unpublished (same address, byline and date).\n\nIt goes live only after this request is approved in CMS Studio review.`,
    });
    return { pullNumber: pr.number, prUrl: pr.html_url, branch };
  } catch (err) {
    try {
      await octokit.git.deleteRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${branch}` });
    } catch {
      // best effort
    }
    throw err;
  }
}

/** A PR that removes a whole track (Head/Superadmin, who may publish it themselves). Placed blogs stay published. */
async function requestTrackDeletion(octokit: Octokit, p: TrackSubmitParams, path: string, exists: boolean): Promise<DraftResult> {
  const fail = (message: string, status: number) => Object.assign(new Error(message), { status });
  if (p.pullNumber) throw fail("A deletion request can't be combined with an existing proposal. Withdraw it first.", 400);
  if (!exists) throw fail(`There is no published track "${p.slug}" in ${p.vertical} to delete.`, 404);
  const { data: refData } = await octokit.git.getRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `heads/${MAIN_BRANCH}` });
  const branch = `track/${p.vertical}/remove-${p.slug}-${Date.now().toString().slice(-5)}`.slice(0, 120);
  await octokit.git.createRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: `refs/heads/${branch}`, sha: refData.object.sha });
  try {
  const { data: current } = await octokit.repos.getContent({ owner: REPO_OWNER, repo: REPO_NAME, path, ref: branch });
  const sha = !Array.isArray(current) && "sha" in current ? current.sha : undefined;
  if (!sha) throw fail("Couldn't read the track to delete.", 404);
  await octokit.repos.deleteFile({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    path,
    sha,
    branch,
    message: `chore(${p.vertical}): remove track ${p.slug} [skip vercel]`,
    author: { name: p.authorDisplayName || p.authorUsername, email: `${p.authorUsername}@users.noreply.github.com` },
    committer: { name: "SSN Coding Club Studio", email: "bot@ssncodingclub.org" },
  });
  const counts = await placedCountsOnMain(octokit, p.vertical, p.slug);
  const placed = Object.values(counts).reduce((a, b) => a + b, 0);
  const { data: pr } = await octokit.pulls.create({
    owner: REPO_OWNER,
    repo: REPO_NAME,
    title: `chore(${p.vertical}): remove track ${p.slug}`,
    head: branch,
    base: MAIN_BRANCH,
    body: `## Delete learning track\n\n@${p.authorUsername} asked to remove the track \`${p.slug}\` from ${p.vertical}.\n\n${placed ? `**${placed} published blog${placed === 1 ? " is" : "s are"} placed in it.** ${placed === 1 ? "It stays published as a normal blog but leaves the track." : "They stay published as normal blogs but leave the track."}` : "No published blogs are placed in it."}\n\nThe track stays live until this request is published by the vertical's Head or a Superadmin.`,
  });
  return { pullNumber: pr.number, prUrl: pr.html_url, branch };
  } catch (err) {
    await deleteBranchQuietly(octokit, branch);
    throw err;
  }
}

/** Name of the required CI check on main's ruleset. */
export const REQUIRED_CHECK = "Validate Content & Build Apps";

/** Why a commit can't be published yet because of CI, or null when its required check passed. */
export async function ciProblem(octokit: Octokit, sha: string, opts: { requireSuccess?: boolean } = {}): Promise<string | null> {
  const { data } = await octokit.checks.listForRef({ owner: REPO_OWNER, repo: REPO_NAME, ref: sha, check_name: REQUIRED_CHECK, per_page: 20 });
  const runs = data.check_runs || [];
  if (runs.length === 0) return "The site checks haven't started for this version yet. Try again in a minute.";
  if (runs.some((r) => r.status !== "completed")) return "The site checks are still running for this version (about 2 minutes). Try again shortly.";
  if (runs.every((r) => r.conclusion === "cancelled")) {
    return "The site checks were cancelled for this version (usually because a newer change started them again). Re-run them on GitHub, then try again.";
  }
  const passed = (c: string | null) => c === "success" || (!opts.requireSuccess && (c === "skipped" || c === "neutral"));
  if (runs.some((r) => !passed(r.conclusion))) {
    return "The site checks failed for this version, so it can't be published. Open it on GitHub to see what failed, fix it, then try again.";
  }
  return null;
}

export type OpenPull = Awaited<ReturnType<ReturnType<typeof getOctokit>["pulls"]["list"]>>["data"][number];

/** Every open pull request against main: ONE paginated list that the article, track and section watchers share. */
export async function listOpenPulls(token: string): Promise<OpenPull[]> {
  const octokit = getOctokit(token);
  return octokit.paginate(octokit.pulls.list, { owner: REPO_OWNER, repo: REPO_NAME, state: "open", base: MAIN_BRANCH, per_page: 100 });
}

/** An open article or learning-track request and the state of its site checks (counts-only watcher). */
export interface CheckWatchEntry {
  pullNumber: number;
  kind: "article" | "track";
  vertical: string;
  title: string;
  mine: boolean;
  ci: "ready" | "waiting" | "failed";
}

/**
 * Open article / track requests the user opened, plus ones they could publish (`canPublish(vertical)`),
 * each with the state of the required site check on its current version. One list call plus one check read
 * per request; nothing is written.
 */
export async function listCheckWatchEntries(
  token: string,
  login: string,
  canPublish: (vertical: string) => boolean,
  /** The open pull requests, when the caller already read them (so one list call serves every watcher). */
  openPulls?: OpenPull[]
): Promise<CheckWatchEntry[]> {
  const octokit = getOctokit(token);
  const pulls = openPulls ?? (await listOpenPulls(token));
  const wanted: { pr: (typeof pulls)[number]; kind: "article" | "track"; vertical: string; mine: boolean }[] = [];
  for (const pr of pulls) {
    const m = /^(draft|track)\/([a-z0-9-]+)\//.exec(pr.head.ref);
    if (!m || pr.head.repo?.full_name !== `${REPO_OWNER}/${REPO_NAME}`) continue;
    const mine = (pr.user?.login || "").toLowerCase() === login.toLowerCase();
    if (!mine && !canPublish(m[2])) continue;
    wanted.push({ pr, kind: m[1] === "track" ? "track" : "article", vertical: m[2], mine });
  }
  return mapWithConcurrency(wanted, GITHUB_FANOUT_LIMIT, async ({ pr, kind, vertical, mine }) => {
    let message: string | null;
    try {
      message = await ciProblem(octokit, pr.head.sha);
    } catch {
      message = "The site checks haven't started for this version yet. Try again in a minute.";
    }
    const ci: CheckWatchEntry["ci"] = message === null ? "ready" : /failed|cancelled/.test(message) ? "failed" : "waiting";
    return { pullNumber: pr.number, kind, vertical, title: pr.title.replace(/^\[.*?\]\s*/, ""), mine, ci };
  });
}
