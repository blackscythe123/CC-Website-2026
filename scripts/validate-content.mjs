import fs from "node:fs";
import path from "node:path";
import { safeMatter } from "../packages/content-schema/src/frontmatter.mjs";
import { z } from "zod";
import { TRACK_VERTICALS, validateTrack, parsePlacement, placementErrors } from "../packages/content-schema/src/tracks.mjs";
import { parseCommentsConfig } from "../packages/content-schema/src/comments.mjs";
import { validateRolesJson } from "../packages/content-schema/src/roles.mjs";
import {
  SECTION_TYPES,
  CLUB_CONFIG_PATH,
  parseSectionPath,
  validateItem,
  validateJsonSection,
  validateSectionsConfig,
  validateCustomSections,
  customSectionsPath,
  isCustomSectionType,
  validateHallOfFameCollection,
} from "../packages/content-schema/src/sections.mjs";

const ROOT_DIR = process.cwd();
// apps/ is code, so it is looked up beside this script (tests run the script against a temp copy of content/).
const CODE_ROOT = path.resolve(import.meta.dirname, "..");
const CONTENT_DIR = path.join(ROOT_DIR, "content");
const PORTALS_FILE = path.join(CONTENT_DIR, "club", "portals.json");

console.log("\n=======================================================");
console.log("🔍 SSN CODING CLUB - CONTENT CI VALIDATION SUITE");
console.log("=======================================================\n");

let hasErrors = false;
let validatedCount = 0;
const errors = [];

// 1. Validate Portals Registry
if (!fs.existsSync(PORTALS_FILE)) {
  console.error("❌ FATAL: portals.json not found at " + PORTALS_FILE);
  process.exit(1);
}

let registeredPortals = [];
try {
  registeredPortals = JSON.parse(fs.readFileSync(PORTALS_FILE, "utf-8"));
  console.log(`✓ Loaded Portals Registry: ${registeredPortals.length} portals registered.`);
  for (const portal of registeredPortals) {
    console.log(`   • [${portal.id}] -> ${portal.name} (${portal.domain})`);
  }
} catch (err) {
  console.error("❌ FATAL: Failed to parse portals.json:", err.message);
  process.exit(1);
}

const validPortalIds = new Set(registeredPortals.map((p) => p.id));
validPortalIds.add("*");
validPortalIds.add("all");

// Single source of truth: packages/content-schema (the club partition is the only addition).
const VALID_VERTICALS = [...TRACK_VERTICALS, "club"];

// 1b. Portal entry shape: every entry needs id/name/domain; vertical portals need a vertical and an appDir that exists.
const portalErrors = [];
if (!Array.isArray(registeredPortals)) {
  portalErrors.push("portals.json must be an array of portal entries.");
} else {
  const seenIds = new Set();
  for (const [i, p] of registeredPortals.entries()) {
    const label = `portals.json[${i}]${p && p.id ? ` (${p.id})` : ""}`;
    if (!p || typeof p !== "object") {
      portalErrors.push(`${label} must be an object.`);
      continue;
    }
    for (const key of ["id", "name", "domain", "vertical"]) {
      if (typeof p[key] !== "string" || !p[key].trim()) portalErrors.push(`${label} is missing a non-empty "${key}".`);
    }
    if (typeof p.id === "string") {
      if (seenIds.has(p.id)) portalErrors.push(`${label} has a duplicate id.`);
      seenIds.add(p.id);
    }
    if (typeof p.domain === "string" && !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(p.domain)) {
      portalErrors.push(`${label} domain "${p.domain}" must be a bare hostname (no scheme or path).`);
    }
    if (typeof p.vertical === "string" && p.vertical !== "all" && !TRACK_VERTICALS.includes(p.vertical)) {
      portalErrors.push(`${label} has unknown vertical "${p.vertical}". Must be "all" or one of: [${TRACK_VERTICALS.join(", ")}].`);
    }
    const isVerticalPortal = TRACK_VERTICALS.includes(p.vertical);
    if (isVerticalPortal && !p.appDir) portalErrors.push(`${label} is a vertical portal but has no "appDir".`);
    if (p.appDir !== undefined) {
      const dir = typeof p.appDir === "string" ? p.appDir : "";
      if (!/^apps\/[a-z0-9-]+$/.test(dir) || !fs.existsSync(path.join(CODE_ROOT, dir, "package.json"))) {
        portalErrors.push(`${label} appDir "${p.appDir}" does not exist (expected apps/<name> with a package.json).`);
      }
    }
  }
  for (const v of TRACK_VERTICALS) {
    if (!registeredPortals.some((p) => p && p.vertical === v)) portalErrors.push(`portals.json has no portal for vertical "${v}".`);
  }
}
for (const issue of portalErrors) {
  hasErrors = true;
  errors.push({ file: "content/club/portals.json", issue });
}

// 1c. Roles (governance) shape: a typo here is silently dropped by the CMS at runtime, so catch it in CI.
const ROLES_FILE = path.join(CONTENT_DIR, "club", "roles.json");
if (!fs.existsSync(ROLES_FILE)) {
  hasErrors = true;
  errors.push({ file: "content/club/roles.json", issue: "roles.json is missing." });
} else {
  let rolesJson;
  try {
    rolesJson = JSON.parse(fs.readFileSync(ROLES_FILE, "utf8"));
  } catch (e) {
    hasErrors = true;
    errors.push({ file: "content/club/roles.json", issue: `Not valid JSON: ${e.message}` });
  }
  if (rolesJson !== undefined) {
    for (const issue of validateRolesJson(rolesJson, TRACK_VERTICALS)) {
      hasErrors = true;
      errors.push({ file: "content/club/roles.json", issue });
    }
  }
}

// 1d. Site config (repo + CMS URL): the single source of truth every app and the Studio read.
{
  const SITE_FILE = path.join(CONTENT_DIR, "club", "site.json");
  const fail = (issue) => {
    hasErrors = true;
    errors.push({ file: "content/club/site.json", issue });
  };
  if (!fs.existsSync(SITE_FILE)) {
    fail("site.json is missing.");
  } else {
    let siteJson;
    try {
      siteJson = JSON.parse(fs.readFileSync(SITE_FILE, "utf8"));
    } catch (e) {
      fail(`Not valid JSON: ${e.message}`);
    }
    if (siteJson !== undefined) {
      const seg = /^[A-Za-z0-9._-]+$/;
      const r = siteJson?.repo;
      if (!r || typeof r !== "object") fail("repo must be an object with owner, name and branch.");
      else {
        for (const k of ["owner", "name", "branch"]) {
          if (typeof r[k] !== "string" || !seg.test(r[k])) fail(`repo.${k} must be a non-empty string of letters, digits, dot, dash or underscore.`);
        }
      }
      if (typeof siteJson?.cmsUrl !== "string" || !/^https:\/\/[^\s/]+$/.test(siteJson.cmsUrl)) {
        fail("cmsUrl must be an https origin with no trailing slash or path (for example https://studio.example.org).");
      }
    }
  }
}

// 2. Frontmatter Validation Schemas
const PostSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  date: z
    .union([
      z.string().regex(/^\d{4}-\d{2}-\d{2}/, "Date must follow YYYY-MM-DD format"),
      z.date(),
    ])
    .transform((val) => (val instanceof Date ? val.toISOString().split("T")[0] : val)),
  author: z.string().min(2, "Author must be at least 2 characters"),
  summary: z.string().optional().default(""),
  vertical: z.enum(VALID_VERTICALS).optional(),
  targetPortals: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  coverImage: z.string().optional(),
  authorAvatar: z.string().optional(),
});

// Image URLs must be root-relative (e.g. /uploads/x.png) or absolute https.
// blob:/data: URLs are browser-local leftovers from CMS Studio and never resolve.
function isAllowedImageUrl(value) {
  const v = String(value).trim();
  if (v.startsWith("//")) return false;
  return v.startsWith("/uploads/") || v.startsWith("/") || v.startsWith("https://");
}
const EPHEMERAL_URL = /^\s*(blob:|data:)/i;
const MD_IMAGE_LINK = /!\[[^\]]*\]\(\s*<?\s*([^)\s>]+)/g;
const HTML_IMG_SRC = /<img\b[^>]*\bsrc\s*=\s*["']?\s*([^"'\s>]+)/gi;

// Section item folders (events, projects, hall-of-fame, resources, people): validated by the shared section
// schema, not as posts. The old top-level content/events/ folder is no longer read by anything.
const itemDirsFor = (scope) => Object.values(SECTION_TYPES).filter((d) => d.kind === "items" && d.scopes.includes(scope)).map((d) => d.dir);
const SECTION_ITEM_DIR = new RegExp(`^content/(verticals/[^/]+/(${itemDirsFor("vertical").join("|")})|club/(${itemDirsFor("club").join("|")}))/`);
const LEGACY_EVENTS_PATH = /^content\/events\//;
const SYNDICATION_PATH = /^content\/syndication\//;
const POSTS_DIR_PATH = /^content\/(verticals\/[^/]+\/|club\/)?posts\//;
const KNOWN_MARKDOWN_PATH = new RegExp(`${POSTS_DIR_PATH.source}|${SYNDICATION_PATH.source}`);

const SyndicationSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  sourceSlug: z.string().min(1, "sourceSlug is required"),
  author: z.string().min(2, "Author must be at least 2 characters"),
  date: z
    .union([
      z.string().regex(/^\d{4}-\d{2}-\d{2}/, "Date must follow YYYY-MM-DD format"),
      z.date(),
    ])
    .transform((val) => (val instanceof Date ? val.toISOString().split("T")[0] : val)),
  vertical: z.enum(VALID_VERTICALS).optional(),
  canonicalUrl: z.string().url().optional(),
  status: z.enum(["draft", "scheduled", "published"]).optional(),
  platforms: z.array(z.string()).optional(),
});

// Helper to recursively find all markdown files in content directory
function findMarkdownFiles(dir) {
  let results = [];
  if (!fs.existsSync(dir)) return results;
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      results = results.concat(findMarkdownFiles(fullPath));
    } else if (file.endsWith(".md") || file.endsWith(".mdx")) {
      results.push(fullPath);
    }
  }
  return results;
}

const allPostFiles = findMarkdownFiles(CONTENT_DIR);
console.log(`\nDiscovered ${allPostFiles.length} markdown post files in content/ directory.\n`);

const seenSlugsByVertical = new Map();

// Every folder under content/verticals must be a registered technical vertical.
const VERTICALS_DIR = path.join(CONTENT_DIR, "verticals");
const TECH_VERTICALS = VALID_VERTICALS.filter((v) => v !== "club");
if (fs.existsSync(VERTICALS_DIR)) {
  for (const entry of fs.readdirSync(VERTICALS_DIR, { withFileTypes: true })) {
    if (entry.isDirectory() && !TECH_VERTICALS.includes(entry.name)) {
      hasErrors = true;
      errors.push({
        file: `content/verticals/${entry.name}`,
        issue: `Unknown vertical folder '${entry.name}'. Must be one of: [${TECH_VERTICALS.join(", ")}]`,
      });
    }
  }
}

const hallCollections = new Map();
for (const filePath of allPostFiles) {
  validatedCount++;
  const relativePath = path.relative(ROOT_DIR, filePath).split(path.sep).join("/");
  const fileName = path.basename(filePath);
  const slug = fileName.replace(/\.mdx?$/, "");

  // Filename format check (kebab-case)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    hasErrors = true;
    errors.push({
      file: relativePath,
      issue: `Invalid filename format '${fileName}'. Slugs must be lowercase kebab-case (e.g. my-post-title.md).`,
    });
  }

  // Portals only read .md from posts directories; .mdx would be silently dropped.
  if (fileName.endsWith(".mdx") && POSTS_DIR_PATH.test(relativePath)) {
    hasErrors = true;
    errors.push({
      file: relativePath,
      issue: "'.mdx' files are not rendered by the portals. Rename to '.md'.",
    });
  }

  // Markdown is only read from posts/ folders, the section item folders and content/syndication/. Anything else
  // would be validated here but never published, so reject it with a pointer to where it should live.
  if (!KNOWN_MARKDOWN_PATH.test(relativePath) && !SECTION_ITEM_DIR.test(relativePath) && !LEGACY_EVENTS_PATH.test(relativePath)) {
    hasErrors = true;
    errors.push({
      file: relativePath,
      issue:
        `Markdown is not allowed here: nothing reads it. Use content/(club|verticals/<vertical>)/posts/, content/verticals/<vertical>/(${itemDirsFor("vertical").join("|")})/, content/club/(${itemDirsFor("club").join("|")})/ or content/syndication/.`,
    });
    continue;
  }

  // CMS-managed section items (design docs/designs/vertical-sections.md)
  if (SECTION_ITEM_DIR.test(relativePath) || LEGACY_EVENTS_PATH.test(relativePath)) {
    const where = parseSectionPath(relativePath);
    if (!where || !where.slug) {
      hasErrors = true;
      errors.push({
        file: relativePath,
        issue: LEGACY_EVENTS_PATH.test(relativePath)
          ? "content/events/ is no longer used. Events live in content/club/events/ or content/verticals/<v>/events/ (managed in the CMS)."
          : "Not a valid section item path (one <slug>.md per item; people go in content/club/people/<team>/).",
      });
      continue;
    }
    let item;
    try {
      const raw = fs.readFileSync(filePath, "utf-8");
      item = { raw, ...safeMatter(raw) };
    } catch (err) {
      hasErrors = true;
      errors.push({ file: relativePath, issue: `Failed to parse frontmatter: ${err.message}` });
      continue;
    }
    const result = validateItem(where.type, where.slug, item.data, item.content, { bytes: Buffer.byteLength(item.raw) });
    if(where.type === "hall-of-fame" && result.ok) {
      const collection = hallCollections.get(where.scope) || [];
      collection.push(result.item);
      hallCollections.set(where.scope,collection);
    }
    for (const issue of result.errors) {
      hasErrors = true;
      errors.push({ file: relativePath, issue });
    }
    continue;
  }

  // Parse file content
  let rawContent;
  let parsed;
  try {
    rawContent = fs.readFileSync(filePath, "utf-8");
    parsed = safeMatter(rawContent);
  } catch (err) {
    hasErrors = true;
    errors.push({
      file: relativePath,
      issue: `Failed to parse frontmatter or markdown: ${err.message}`,
    });
    continue;
  }

  // Schema Validation based on content type
  const isSyndication = SYNDICATION_PATH.test(relativePath);
  const schemaResult = isSyndication
    ? SyndicationSchema.safeParse(parsed.data)
    : PostSchema.safeParse(parsed.data);

  if (!schemaResult.success) {
    hasErrors = true;
    for (const err of schemaResult.error.errors) {
      errors.push({
        file: relativePath,
        issue: `Frontmatter error at '${err.path.join(".")}': ${err.message}`,
      });
    }
  } else if (!isSyndication) {
    const data = schemaResult.data;

    // Image URL validation (coverImage, authorAvatar)
    for (const field of ["coverImage", "authorAvatar"]) {
      const value = data[field];
      if (value === undefined || value === null || String(value).trim() === "") continue;
      if (EPHEMERAL_URL.test(String(value)) || !isAllowedImageUrl(value)) {
        hasErrors = true;
        errors.push({
          file: relativePath,
          issue: `Invalid ${field} '${String(value).slice(0, 80)}'. Must start with '/uploads/', '/' (root-relative) or 'https://'; blob:/data: URLs are not allowed.`,
        });
      }
    }

    // Target Portals Validation
    if (data.targetPortals && data.targetPortals.length > 0) {
      for (const portalTarget of data.targetPortals) {
        if (!validPortalIds.has(portalTarget)) {
          hasErrors = true;
          errors.push({
            file: relativePath,
            issue: `Invalid targetPortal '${portalTarget}'. Must match one of: [${Array.from(validPortalIds).join(", ")}] defined in portals.json`,
          });
        }
      }
    }

    // Slug collision check within vertical
    const folderMatch = relativePath.match(/^content\/verticals\/([^/]+)\//);
    const verticalKey = folderMatch ? folderMatch[1] : relativePath.startsWith("content/club/") ? "club" : "global";
    if (data.vertical && data.vertical !== verticalKey) {
      hasErrors = true;
      errors.push({
        file: relativePath,
        issue: `Frontmatter vertical '${data.vertical}' does not match its folder '${verticalKey}'.`,
      });
    }
    if (!seenSlugsByVertical.has(verticalKey)) {
      seenSlugsByVertical.set(verticalKey, new Set());
    }
    const slugsInVertical = seenSlugsByVertical.get(verticalKey);
    if (slugsInVertical.has(slug)) {
      hasErrors = true;
      errors.push({
        file: relativePath,
        issue: `Duplicate post slug '${slug}' detected in vertical '${verticalKey}'.`,
      });
    } else {
      slugsInVertical.add(slug);
    }
  }

  // Body image links must not be browser-local blob:/data: URLs
  const body = parsed.content || "";
  for (const re of [MD_IMAGE_LINK, HTML_IMG_SRC]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(body)) !== null) {
      if (EPHEMERAL_URL.test(m[1])) {
        hasErrors = true;
        errors.push({
          file: relativePath,
          issue: `Body image uses a blob:/data: URL ('${m[1].slice(0, 60)}'). Upload the image so it resolves to /uploads/...`,
        });
      }
    }
  }

  // Content body check
  if (!parsed.content || parsed.content.trim().length === 0) {
    hasErrors = true;
    errors.push({
      file: relativePath,
      issue: "Markdown body content is empty.",
    });
  }
}

// 2b. Learning tracks: content/verticals/<vertical>/tracks/<slug>.json (schema shared with portals + CMS)
let trackCount = 0;
const tracksByVertical = {};
if (fs.existsSync(VERTICALS_DIR)) {
  for (const vertical of TECH_VERTICALS) {
    const tracksDir = path.join(VERTICALS_DIR, vertical, "tracks");
    if (!fs.existsSync(tracksDir)) continue;
    const tracksOfVertical = (tracksByVertical[vertical] = {});
    for (const file of fs.readdirSync(tracksDir)) {
      const rel = `content/verticals/${vertical}/tracks/${file}`;
      if (!file.endsWith(".json") || fs.statSync(path.join(tracksDir, file)).isDirectory()) {
        hasErrors = true;
        errors.push({ file: rel, issue: "Only <track-slug>.json files are allowed in a tracks/ folder." });
        continue;
      }
      trackCount++;
      const raw = fs.readFileSync(path.join(tracksDir, file), "utf8");
      let json;
      try {
        json = JSON.parse(raw);
      } catch (e) {
        hasErrors = true;
        errors.push({ file: rel, issue: `Not valid JSON: ${e.message}` });
        continue;
      }
      const result = validateTrack(json, {
        vertical,
        slug: file.slice(0, -5),
        bytes: Buffer.byteLength(raw),
      });
      for (const issue of result.errors) {
        hasErrors = true;
        errors.push({ file: rel, issue });
      }
      if (result.track) tracksOfVertical[file.slice(0, -5)] = result.track;
    }
  }
}
console.log(`Validated ${trackCount} learning track file(s).`);

// 2b'. Portal sections: sections.json, leaderboard.json and roadmap.json per vertical, and the club roadmap.
//   Item folders may only hold <slug>.md files (checked above); stray files are reported here.
const sectionFile = (rel, type, abs) => {
  const raw = fs.readFileSync(abs, "utf8");
  let json;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    hasErrors = true;
    errors.push({ file: rel, issue: `Not valid JSON: ${e.message}` });
    return;
  }
  const result =
    type === "sections" ? validateSectionsConfig(json) : type === "club-sections" ? validateSectionsConfig(json, "club") : validateJsonSection(type, json, { bytes: Buffer.byteLength(raw) });
  for (const issue of result.errors) {
    hasErrors = true;
    errors.push({ file: rel, issue });
  }
};
/** Custom block types a portal app declares (apps/<portal>/custom-sections.json); [] when it has none. */
function customSectionsOf(appDir) {
  const file = path.join(CODE_ROOT, customSectionsPath(appDir));
  if (!fs.existsSync(file)) return [];
  try { return validateCustomSections(JSON.parse(fs.readFileSync(file, "utf8"))).sections.map((s) => s.type); } catch { return []; }
}
// Every portal's custom-sections.json must itself be valid.
for (const p of registeredPortals) {
  if (!p || typeof p.appDir !== "string" || !/^apps\/[a-z0-9-]+$/.test(p.appDir)) continue;
  const file = path.join(CODE_ROOT, customSectionsPath(p.appDir));
  if (!fs.existsSync(file)) continue;
  let result;
  try { result = validateCustomSections(JSON.parse(fs.readFileSync(file, "utf8"))); } catch (e) { result = { errors: [`Not valid JSON: ${e.message}`] }; }
  for (const issue of result.errors) {
    hasErrors = true;
    errors.push({ file: customSectionsPath(p.appDir), issue });
  }
}
const itemDirs = Object.values(SECTION_TYPES).filter((d) => d.kind === "items" && !d.teamDirs).map((d) => d.dir);
const SECTION_ITEM_TEAM_DIRS = Object.values(SECTION_TYPES).filter((d) => d.kind === "items" && d.teamDirs).map((d) => d.dir);
for (const vertical of TECH_VERTICALS) {
  const base = path.join(VERTICALS_DIR, vertical);
  for(const issue of validateHallOfFameCollection(hallCollections.get(vertical) || [],vertical).errors) {
    hasErrors = true;
    errors.push({file:`content/verticals/${vertical}/hall-of-fame/`,issue});
  }
  if (!fs.existsSync(base)) continue;
  // A "custom-…" entry must be a block this vertical's own portal declares in apps/<portal>/custom-sections.json.
  const configFile = path.join(base, "sections.json");
  if (fs.existsSync(configFile)) {
    let listed = [];
    try { listed = (JSON.parse(fs.readFileSync(configFile, "utf8")).sections || []).map((s) => s && s.type).filter(isCustomSectionType); } catch { listed = []; }
    if (listed.length) {
      const appDir = registeredPortals.find((p) => p && p.vertical === vertical)?.appDir;
      const declared = appDir ? customSectionsOf(appDir) : [];
      for (const type of listed.filter((t) => !declared.includes(t))) {
        hasErrors = true;
        errors.push({ file: `content/verticals/${vertical}/sections.json`, issue: `"${type}" is not declared in ${appDir ? customSectionsPath(appDir) : "this vertical's portal"}.` });
      }
    }
  }
  for (const [file, type] of [["sections.json", "sections"], ["leaderboard.json", "leaderboard"], ["roadmap.json", "roadmap"], ["q-and-a.json", "q-and-a"], ["about.json", "about"]]) {
    if (fs.existsSync(path.join(base, file))) sectionFile(`content/verticals/${vertical}/${file}`, type, path.join(base, file));
  }
  for (const dir of itemDirs) {
    const d = path.join(base, dir);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) {
      if (!f.endsWith(".md")) {
        hasErrors = true;
        errors.push({ file: `content/verticals/${vertical}/${dir}/${f}`, issue: `Only <slug>.md files are allowed in a ${dir}/ folder.` });
      }
    }
  }
}
// The Club's own sections (main site): content/club/sections.json (club types, no blogs), its JSON sections and
// item folders. Folder and file lists come from the section registry.
{
  const clubBase = path.join(CONTENT_DIR, "club");
  if (fs.existsSync(path.join(clubBase, "sections.json"))) sectionFile(CLUB_CONFIG_PATH, "club-sections", path.join(clubBase, "sections.json"));
  for (const def of Object.entries(SECTION_TYPES).filter(([, d]) => d.kind === "json" && d.scopes.includes("club"))) {
    const [type, { file }] = def;
    if (fs.existsSync(path.join(clubBase, file))) sectionFile(`content/club/${file}`, type, path.join(clubBase, file));
  }
  for (const issue of validateHallOfFameCollection(hallCollections.get("club") || []).errors) {
    hasErrors = true;
    errors.push({ file: "content/club/hall-of-fame/", issue });
  }
  const strayIn = (rel) => {
    const d = path.join(clubBase, rel);
    if (!fs.existsSync(d)) return;
    for (const f of fs.readdirSync(d)) {
      if (!f.endsWith(".md")) {
        hasErrors = true;
        errors.push({ file: `content/club/${rel}/${f}`, issue: `Only <slug>.md files are allowed in a ${rel}/ folder.` });
      }
    }
  };
  for (const dir of itemDirsFor("club")) {
    if (!SECTION_ITEM_TEAM_DIRS.includes(dir)) strayIn(dir);
    else if (fs.existsSync(path.join(clubBase, dir))) for (const team of fs.readdirSync(path.join(clubBase, dir))) strayIn(`${dir}/${team}`);
  }
}

// 2c. Blog placements (frontmatter `placement: { track, topic, subtopic? }`).
//   - malformed placement, a placement on a club post, or a placed post hidden from its own portal → error
//   - a placement whose track/topic/subtopic doesn't exist → WARNING only, so a Head can still remove a
//     topic; such blogs just drop out of the tree until they are moved (readers ignore them).
const warnings = [];
for (const filePath of allPostFiles) {
  const rel = path.relative(ROOT_DIR, filePath).split(path.sep).join("/");
  let data;
  try {
    ({ data } = safeMatter(fs.readFileSync(filePath, "utf8")));
  } catch {
    continue; // already reported by the post checks above
  }
  if (data.placement === undefined || data.placement === null) continue; // a blank `placement:` means none
  const m = rel.match(/^content\/verticals\/([^/]+)\/posts\//);
  if (!m) {
    hasErrors = true;
    errors.push({ file: rel, issue: "Only vertical blogs can have a placement (club posts and other content can't)." });
    continue;
  }
  const vertical = m[1];
  const placement = parsePlacement(data.placement);
  if (!placement) {
    hasErrors = true;
    errors.push({
      file: rel,
      issue: "placement must be exactly { track, topic, subtopic? } with kebab-case values (topic ids start with a letter).",
    });
    continue;
  }
  const ownPortal = registeredPortals.find((p) => p.vertical === vertical)?.id;
  const targets = Array.isArray(data.targetPortals) ? data.targetPortals : [];
  if (ownPortal && targets.length > 0 && !targets.some((t) => t === ownPortal || t === "*" || t === "all")) {
    hasErrors = true;
    errors.push({
      file: rel,
      issue: `This blog is placed in a track but targetPortals doesn't include "${ownPortal}", so it would never show in the track.`,
    });
  }
  for (const w of placementErrors(placement, { vertical, tracks: tracksByVertical[vertical] || {} })) {
    warnings.push({ file: rel, issue: `${w} The blog won't appear in any track until its placement is fixed.` });
  }
}
for (const w of warnings) {
  console.warn(`⚠️  [${w.file}] ${w.issue}`);
}

// 2d. Reader comments: content/club/comments.json must be valid, and giscus.json (repo root) must allow
// every portal domain, or giscus refuses to load the widget there.
const COMMENTS_FILE = path.join(CONTENT_DIR, "club", "comments.json");
if (fs.existsSync(COMMENTS_FILE)) {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(COMMENTS_FILE, "utf8"));
  } catch (e) {
    hasErrors = true;
    errors.push({ file: "content/club/comments.json", issue: `Not valid JSON: ${e.message}` });
  }
  if (raw !== undefined) {
    const { config, errors: problems } = parseCommentsConfig(raw);
    for (const issue of problems) {
      hasErrors = true;
      errors.push({ file: "content/club/comments.json", issue });
    }
    if (config?.enabled) {
      const giscusFile = path.join(ROOT_DIR, "giscus.json");
      let origins = [];
      try {
        origins = JSON.parse(fs.readFileSync(giscusFile, "utf8")).origins || [];
      } catch {
        origins = [];
      }
      for (const portal of registeredPortals) {
        if (!origins.includes(`https://${portal.domain}`)) {
          hasErrors = true;
          errors.push({
            file: "giscus.json",
            issue: `Comments are enabled but "https://${portal.domain}" (${portal.id}) is not in giscus.json origins, so comments wouldn't load there.`,
          });
        }
      }
    }
  }
}

// 3. Final Test Output
if (hasErrors) {
  console.error("❌ CI CONTENT VALIDATION FAILED WITH ERRORS:\n");
  for (const err of errors) {
    console.error(`  • [${err.file}]`);
    console.error(`    ↳ Error: ${err.issue}\n`);
  }
  console.error(`Failed ${errors.length} validation rule(s) across ${validatedCount} content files.`);
  process.exit(1);
} else {
  console.log("=======================================================");
  console.log(`✅ ALL CONTENT CI TESTS PASSED! (${validatedCount} files verified)`);
  console.log("✓ Frontmatter schema conforms to strict specification.");
  console.log("✓ Target portals correctly mapped to registry.");
  console.log("✓ Slugs follow lowercase kebab-case naming standard.");
  console.log("✓ No duplicate slugs or conflicting routes found.");
  console.log("=======================================================\n");
  process.exit(0);
}
