import fs from "fs";
import path from "path";
import { safeMatter } from "@coding-club/content-schema/frontmatter";
import { remark } from "remark";
import html from "remark-html";
import { extractEmbeds, injectEmbeds } from "@coding-club/content-render";
import { extractMath, injectMath } from "@coding-club/content-render/math";
import { parsePlacement, type Placement } from "@coding-club/content-schema/tracks";
import { authorPicture } from "@coding-club/content-schema/author";
import portalConfig from "../../portal.config.json";

export interface PortalPostSummary {
  slug: string;
  vertical: string;
  title: string;
  date: string;
  author: string;
  /** GitHub login and picture for the byline (none: the byline shows initials). */
  authorUsername?: string;
  authorAvatar?: string;
  summary: string;
  coverImage?: string;
  tags: string[];
  readMinutes: number;
  /** Where this blog sits in a learning track (frontmatter `placement`), if anywhere. */
  placement: Placement | null;
}

export interface PortalPostDetail extends PortalPostSummary {
  contentHtml: string;
}

/**
 * gray-matter parses unquoted YAML dates (`date: 2026-10-10`) into JS Date
 * objects. Normalize both Date and string values to `YYYY-MM-DD`.
 */
export function normalizeDate(d: unknown): string {
  if (d === null || d === undefined || d === "") return "";
  if (d instanceof Date) {
    return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
  }
  return String(d).slice(0, 10);
}

function estimateReadMinutes(markdown: string): number {
  const words = markdown.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

const SAFE_SLUG = /^[a-z0-9-]+$/;

/** Visible when the post names no portals, or names this portal (or a wildcard). */
function isVisibleOnThisPortal(rawTargetPortals: unknown): boolean {
  const targetPortals: string[] = Array.isArray(rawTargetPortals) ? rawTargetPortals : [];
  return (
    targetPortals.length === 0 ||
    targetPortals.includes(portalConfig.portalId) ||
    targetPortals.includes("*") ||
    targetPortals.includes("all")
  );
}

export function resolveContentDir(): string {
  const monorepoContent = path.resolve(process.cwd(), "../../content");
  if (fs.existsSync(/* turbopackIgnore: true */ monorepoContent)) {
    return monorepoContent;
  }

  const rootContent = path.resolve(process.cwd(), "content");
  if (fs.existsSync(/* turbopackIgnore: true */ rootContent)) {
    return rootContent;
  }

  return monorepoContent;
}

export function getPortalPosts(): PortalPostSummary[] {
  const contentDir = resolveContentDir();
  const verticalSlug = portalConfig.verticalSlug;
  const postsDir = path.join(contentDir, "verticals", verticalSlug, "posts");
  const posts: PortalPostSummary[] = [];

  if (!fs.existsSync(postsDir)) {
    return posts;
  }

  const files = fs.readdirSync(postsDir);
  for (const file of files) {
    if (file.endsWith(".md") && SAFE_SLUG.test(file.replace(/\.md$/, ""))) {
      const filePath = path.join(postsDir, file);
      const raw = fs.readFileSync(filePath, "utf8");
      let parsed: ReturnType<typeof safeMatter>;
      try {
        parsed = safeMatter(raw);
      } catch (error) {
        // One malformed post must not take the whole portal build down.
        console.warn(`Skipping ${file}: could not parse its frontmatter (${error instanceof Error ? error.message : String(error)})`);
        continue;
      }
      const { data, content } = parsed;
      const slug = file.replace(/\.md$/, "");

      if (isVisibleOnThisPortal(data.targetPortals)) {
        posts.push({
          slug,
          vertical: verticalSlug,
          title: data.title || slug,
          date: normalizeDate(data.date),
          author: data.author || "Contributor",
          ...authorPicture(data),
          summary: data.summary || "",
          coverImage: data.coverImage || "",
          tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
          readMinutes: estimateReadMinutes(content),
          placement: parsePlacement(data.placement),
        });
      }
    }
  }

  return posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));
}

export async function getPortalPost(slug: string): Promise<PortalPostDetail | null> {
  if (!SAFE_SLUG.test(slug)) {
    return null;
  }

  const contentDir = resolveContentDir();
  const verticalSlug = portalConfig.verticalSlug;
  const filePath = path.join(contentDir, "verticals", verticalSlug, "posts", `${slug}.md`);

  if (!fs.existsSync(filePath)) {
    return null;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  let parsed: ReturnType<typeof safeMatter>;
  try {
    parsed = safeMatter(raw);
  } catch {
    return null;
  }
  const { data, content } = parsed;

  if (!isVisibleOnThisPortal(data.targetPortals)) {
    return null;
  }

  // YouTube links alone on a line become players; the iframe is added only after remark-html sanitizes.
  const { markdown: withoutEmbeds, embeds } = extractEmbeds(content);
  // $...$ and $...$ become KaTeX equations, added after sanitizing like the players.
  const { markdown: renderable, math } = extractMath(withoutEmbeds);
  const processed = await remark().use(html).process(renderable);

  return {
    slug,
    vertical: verticalSlug,
    title: data.title || slug,
    date: normalizeDate(data.date),
    author: data.author || "Contributor",
    ...authorPicture(data),
    summary: data.summary || "",
    coverImage: data.coverImage || "",
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    readMinutes: estimateReadMinutes(content),
    placement: parsePlacement(data.placement),
    contentHtml: injectMath(injectEmbeds(processed.toString(), embeds), math),
  };
}
