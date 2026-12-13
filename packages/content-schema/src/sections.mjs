// Portal sections (design docs/designs/vertical-sections.md v1.1): the single registry of section types and
// their schemas, used by CI (scripts/validate-content.mjs), the portals (loaders + renderers) and CMS Studio
// (forms, publish checks). Plain ESM so Node scripts import it directly.
//
// Every portal feature must be manageable from the CMS. To add a section type: add it to SECTION_TYPES
// (schema + fields), give it a renderer in packages/scrapbook-ui, and register its CMS form. The registry
// test (scripts/__tests__/sections.test.mjs) fails if any of those is missing.
import { z } from "zod";
import { TRACK_VERTICALS } from "./tracks.mjs";

export const ITEM_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ITEM_SLUG_MAX = 60;
export const ENTRY_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_ITEM_FILE_BYTES = 40 * 1024;
export const MAX_LEADERBOARD_BYTES = 100 * 1024;
export const CLUB_TEAMS = ["office-bearers", "pr"];
/** People teams: the two club wings plus every vertical. */
export const PEOPLE_TEAMS = [...CLUB_TEAMS, ...TRACK_VERTICALS];

function isHttpsUrl(v) {
  if (typeof v !== "string" || v.length > 500) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
/** An image: an https URL or a file already in the main portal's public uploads/images. */
function isImageRef(v) {
  if (typeof v !== "string") return false;
  if (/^\/(?:uploads|images)\/[A-Za-z0-9/_.-]+\.(?:png|jpe?g|webp|gif)$/.test(v) && !v.includes("..")) return true;
  return isHttpsUrl(v) && /\.(?:png|jpe?g|webp|gif)(?:\?.*)?$/i.test(v);
}

const text = (max, label = "") =>
  z.string().trim().min(1, `${label}can't be empty`.trim()).max(max, `is longer than ${max} characters`);
const optText = (max) => z.string().trim().max(max, `is longer than ${max} characters`).optional();
const https = z.string().refine(isHttpsUrl, "must be an https:// link");
const image = z.string().refine(isImageRef, "must be an https image link (.png/.jpg/.webp/.gif) or a /uploads/... file");
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date like 2026-12-01")
  .refine((d) => { const stamp = Date.parse(`${d}T00:00:00Z`); return !Number.isNaN(stamp) && new Date(stamp).toISOString().slice(0, 10) === d; }, "isn't a real date");
const list = (itemMax, count) => z.array(z.string().trim().min(1).max(itemMax)).max(count).default([]);

const EventSchema = z
  .object({
    title: text(120),
    date: isoDate,
    endDate: isoDate.optional(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be 24-hour time like 17:30").optional(),
    venue: text(120),
    kind: z.enum(["workshop", "talk", "design", "hackathon", "competition", "community"]),
    summary: text(240),
    registrationUrl: https.optional(),
    poster: image.optional(),
  })
  .strict()
  .refine((e) => !e.endDate || e.endDate >= e.date, { message: "endDate must be on or after date", path: ["endDate"] });

const ProjectSchema = z
  .object({
    title: text(80),
    tagline: text(90),
    summary: text(300),
    features: list(90, 8),
    stack: list(40, 12),
    note: optText(60),
    url: https.optional(),
    status: z.enum(["active", "completed"]).default("active"),
    /** Also show this vertical's project on the main site (absent = yes). The club's own projects always show there. */
    mainSite: z.boolean().optional(),
  })
  .strict();

/** Whether a project appears on the main site's Projects (owner decision 2026-12-03: each vertical project chooses). */
export function showsOnMainSite(p) {
  return p.scope === "club" || p.mainSite !== false;
}

const HallOfFameSchema = z
  .object({
    team: optText(80),
    people: z.array(z.object({ name: text(60), photo: image.optional() }).strict()).min(1, "needs at least one person").max(8),
    featured: z.boolean().default(false),
    result: text(40),
    event: text(80),
    year: z.string().regex(/^\d{4}$/, "must be a year like 2026"),
    order: z.number().int().min(0).max(999).default(100),
    summary: text(300),
  })
  .strict();

const QuestionsSchema = z.object({
  version: z.literal(1),
  introduction: text(300),
  guidance: optText(240),
}).strict();

const plain = (schema) => schema.refine((s) => !/[<>]/.test(s), "must be plain text (no < or >)");
/** A vertical's (or the Club's) About (owner requests 2026-12-02): the short tagline shown on its sticky note, the
 * card that opens its site and the People page, plus an optional heading and plain-text intro for the About section. */
const AboutSchema = z.object({
  version: z.literal(1),
  tagline: plain(text(120, "Tagline ")).refine((s) => s.split(/\n/).length <= 4, "has more than 4 lines").optional(),
  heading: optText(80),
  intro: plain(text(1500, "Introduction ")).optional(),
}).strict().refine((a) => a.tagline || a.intro, "needs a tagline or an introduction");

const ResourceSchema = z
  .object({
    title: text(100),
    url: https,
    thumbnail: image.optional(),
    description: text(240),
    type: z.enum(["article", "video"]).default("article"),
    level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
    source: text(60),
  })
  .strict();

const HackathonSchema = z.object({
 title:text(120),date:isoDate,endDate:isoDate.optional(),registrationStartDate:isoDate.optional(),registrationDeadline:isoDate.optional(),duration:z.number().finite().positive().optional(),durationUnit:z.enum(["hours","days"]).optional(),organiser:text(100),url:https,description:optText(300),
}).strict().refine(e=>!e.endDate||e.endDate>=e.date,{message:"endDate must be on or after date",path:["endDate"]}).refine(e=>!e.registrationStartDate||!e.registrationDeadline||e.registrationDeadline>=e.registrationStartDate,{message:"Registration deadline must be on or after registration opening date",path:["registrationDeadline"]}).refine(e=>(e.duration===undefined)===(e.durationUnit===undefined),{message:"Enter a duration and choose hours or days, or leave both blank",path:["duration"]});
const SeniorTapeSchema = z.object({
 title:text(100),url:https,thumbnail:image.optional(),description:text(240),source:text(60),
 type:z.enum(["article","video"]).default("video"),order:z.number().int().min(0).max(999).default(100),
}).strict();
const FindPeopleSchema = z.object({
 title:text(120),description:text(300),url:https,buttonLabel:text(60),order:z.number().int().min(0).max(999).default(100),
}).strict();

const PersonSchema = z
  .object({
    name: text(60),
    role: text(60),
    github: z.string().regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/, "must be a GitHub username").optional(),
    photo: image.optional(),
    order: z.number().int().min(0).max(999).default(100),
  })
  .strict();

const LeaderboardSchema = z
  .object({
    version: z.literal(1),
    boards: z
      .array(
        z
          .object({
            id: z.string().regex(ENTRY_ID_RE, "must be kebab-case").max(40),
            title: text(80),
            period: text(40),
            unit: z.string().trim().min(1).max(20).default("points"),
            status: z.enum(["active", "archived"]).default("active"),
            entries: z
              .array(
                z
                  .object({
                    id: z.string().regex(ENTRY_ID_RE, "must be kebab-case").max(40),
                    name: text(60),
                    score: z.number().finite().min(-1e9).max(1e9),
                    github: z.string().regex(/^[A-Za-z0-9-]{1,39}$/, "must be a GitHub username").optional(),
                    note: optText(120),
                  })
                  .strict()
              )
              .max(200),
          })
          .strict()
      )
      .max(12),
  })
  .strict();

export const ROADMAP_STOPS = 5;
const RoadmapSchema = z
  .object({
    version: z.literal(1),
    mode: z.enum(["road", "sea", "rail"]),
    name: text(60),
    guideResource: z.string().max(60).regex(ITEM_SLUG_RE).optional(),
    stops: z
      .array(
        z
          .object({
            title: text(60),
            summary: text(300),
            practice: text(300),
            prerequisites: text(160),
            trackSlug: z.string().max(60).regex(ITEM_SLUG_RE).optional(),
            resourceSlugs: z.array(z.string().max(60).regex(ITEM_SLUG_RE)).max(12).optional(),
          })
          .strict()
      )
      .length(ROADMAP_STOPS, `needs exactly ${ROADMAP_STOPS} stops`),
  })
  .strict();

/**
 * The registry. `kind: "items"` = one markdown file per item in `dir` (frontmatter = schema, body = longer
 * text); `kind: "json"` = one file; (no other kinds).
 * `scopes`: where the type may be used ("vertical" folders, "club" folder).
 */
export const SECTION_TYPES = Object.freeze(Object.assign(Object.create(null), {
  events: { kind: "items", dir: "events", label: "Events", scopes: ["vertical", "club"], schema: EventSchema, body: "story" },
  projects: { kind: "items", dir: "projects", label: "Projects", scopes: ["vertical", "club"], schema: ProjectSchema, body: "details" },
  "hall-of-fame": { kind: "items", dir: "hall-of-fame", label: "Hall of Fame", scopes: ["vertical", "club"], schema: HallOfFameSchema, body: "detail" },
  "hackathon-calendar": {kind:"items",dir:"hackathon-calendar",label:"Hackathon Calendar",scopes:["vertical","club"],schema:HackathonSchema,body:null},
  "senior-tapes": {kind:"items",dir:"senior-tapes",label:"Senior Tapes",scopes:["vertical","club"],schema:SeniorTapeSchema,body:null},
  "find-people": {kind:"items",dir:"find-people",label:"Find Your People",scopes:["vertical","club"],schema:FindPeopleSchema,body:null},
  "q-and-a": { kind: "json", file: "q-and-a.json", label: "Q&A", scopes: ["vertical", "club"], schema: QuestionsSchema },
  resources: { kind: "items", dir: "resources", label: "Resources", scopes: ["vertical", "club"], schema: ResourceSchema, body: null },
  leaderboard: { kind: "json", file: "leaderboard.json", label: "Leaderboard", scopes: ["vertical", "club"], schema: LeaderboardSchema, live: true },
  roadmap: { kind: "json", file: "roadmap.json", label: "Roadmap", scopes: ["vertical", "club"], schema: RoadmapSchema },
  about: { kind: "json", file: "about.json", label: "About", scopes: ["vertical", "club"], schema: AboutSchema },
  people: { kind: "items", dir: "people", label: "People", scopes: ["club"], schema: PersonSchema, body: null, teamDirs: true },
}));
/** Section types a vertical can switch on in sections.json (people is a club section). */
export const VERTICAL_SECTION_TYPES = Object.keys(SECTION_TYPES).filter((t) => SECTION_TYPES[t].scopes.includes("vertical"));

export const CONFIG_SECTION_TYPES = ["blogs",...VERTICAL_SECTION_TYPES];
/** Section types the Club (main site) can switch on in content/club/sections.json: every type usable at club scope. */
export const CLUB_SECTION_TYPES = Object.keys(SECTION_TYPES).filter((t) => SECTION_TYPES[t].scopes.includes("club"));
/** Where the Club's own sections config lives (owner decision 2026-12-01). */
export const CLUB_CONFIG_PATH = "content/club/sections.json";
/**
 * A vertical's own custom blocks (owner decision 2026-12-02). A portal app may build features of its own (the AR/VR
 * viewers) and declare them in apps/<portal>/custom-sections.json with the same {type, title} entries as
 * sections.json, each type named "custom-<id>". Once declared, the vertical's Head can switch them on/off and move
 * them in CMS Studio → Sections like any other section; their content stays in the app's code. Club scope has none.
 */
export const CUSTOM_SECTION_RE = /^custom-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_CUSTOM_SECTIONS = 8;
export const isCustomSectionType = (type) => typeof type === "string" && CUSTOM_SECTION_RE.test(type) && type.length <= 40;
const customType = z.string().max(40, "is longer than 40 characters").regex(CUSTOM_SECTION_RE, 'must look like "custom-my-feature"');
/** "<scope>/<slug>" of a published post (scope: club or a vertical). */
const PIN_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_PINNED_POSTS = 6;
const configSchema = (types, allowCustom, club = false) =>
  z
    .object({
      version: z.literal(1),
      // Club only: blogs shown first on the main page, in this order (owner decision 2026-12-03).
      ...(club ? { pinnedPosts: z.array(z.string().regex(PIN_RE, "must be <scope>/<slug>")).max(MAX_PINNED_POSTS).optional() } : {}),
      sections: z
        .array(
          z
            .object({
              type: allowCustom ? z.union([z.enum(types), customType]) : z.enum(types),
              title: optText(40),
              heading: optText(80),
            })
            .strict()
        )
        .max(types.length + (allowCustom ? MAX_CUSTOM_SECTIONS : 0)),
    })
    .strict()
    .refine((c) => new Set(c.sections.map((s) => s.type)).size === c.sections.length, "a section type can only be listed once")
    .refine((c) => !c.pinnedPosts || new Set(c.pinnedPosts).size === c.pinnedPosts.length, "a post can only be pinned once");
const SectionsConfigSchema = configSchema(CONFIG_SECTION_TYPES, true);
// The Club never lists "blogs": the main site has its own blog.
const ClubSectionsConfigSchema = configSchema(CLUB_SECTION_TYPES, false, true);

/** Pinned posts first in their pinned order (pins to missing posts are skipped), then the rest in their given order. */
export function orderPinned(posts, pinned) {
  const key = (p) => `${p.vertical}/${p.slug}`;
  const byKey = new Map(posts.map((p) => [key(p), p]));
  const first = (pinned ?? []).map((k) => byKey.get(k)).filter(Boolean);
  const taken = new Set(first.map(key));
  return [...first, ...posts.filter((p) => !taken.has(key(p)))];
}

function issues(err) {
  return err.issues.map((i) => `${i.path.length ? i.path.join(".") + " " : ""}${i.message}`);
}

/** Validate content/verticals/<v>/sections.json. */
/** scope "club" validates content/club/sections.json (club types, no blogs); anything else a vertical config. */
export function validateSectionsConfig(json, scope) {
  const r = (scope === "club" ? ClubSectionsConfigSchema : SectionsConfigSchema).safeParse(json);
  return r.success ? { ok: true, errors: [], config: r.data } : { ok: false, errors: issues(r.error), config: null };
}

/** Where a portal app declares its custom blocks (appDir from content/club/portals.json, e.g. "apps/ar-vr-portal"). */
export const customSectionsPath = (appDir) => `${appDir.replace(/\/$/, "")}/custom-sections.json`;
const CustomSectionsSchema = z
  .object({
    $comment: z.union([z.string(), z.array(z.string())]).optional(),
    version: z.literal(1),
    sections: z.array(z.object({ type: customType, title: text(40, "Title ") }).strict()).max(MAX_CUSTOM_SECTIONS),
  })
  .strict()
  .refine((c) => new Set(c.sections.map((s) => s.type)).size === c.sections.length, "a custom section can only be listed once");
/** Validate apps/<portal>/custom-sections.json. */
export function validateCustomSections(json) {
  const r = CustomSectionsSchema.safeParse(json);
  return r.success ? { ok: true, errors: [], sections: r.data.sections } : { ok: false, errors: issues(r.error), sections: [] };
}

/**
 * Validate one item file's parsed frontmatter (+ body) for a type. `slug` is the file name without .md.
 * Returns the normalised item: { slug, ...frontmatter, body }.
 */
export function validateItem(type, slug, frontmatter, body = "", ctx = {}) {
  const def = SECTION_TYPES[type];
  const errors = [];
  if (!def || def.kind !== "items") return { ok: false, errors: [`Unknown item section type "${type}".`], item: null };
  if (!ITEM_SLUG_RE.test(slug) || slug.length > ITEM_SLUG_MAX) errors.push(`File name "${slug}" must be kebab-case, at most ${ITEM_SLUG_MAX} characters.`);
  if (ctx.bytes !== undefined && ctx.bytes > MAX_ITEM_FILE_BYTES) errors.push(`File is larger than ${MAX_ITEM_FILE_BYTES / 1024} KB.`);
  // YAML turns unquoted dates into Date objects; accept them as YYYY-MM-DD.
  const fm = {};
  for (const [k, v] of Object.entries(frontmatter || {})) fm[k] = v instanceof Date ? v.toISOString().slice(0, 10) : v;
  const r = def.schema.safeParse(fm);
  if (!r.success) errors.push(...issues(r.error));
  if (typeof body !== "string" || body.length > 20000) errors.push("The text below the fields is too long.");
  if (errors.length) return { ok: false, errors, item: null };
  return { ok: true, errors: [], item: { slug, ...r.data, body: (body || "").trim() } };
}

export const MAX_FEATURED_PEOPLE = 3;
/** Count portraits, not entries. Callers validate every item before checking the whole collection. */
export function validateHallOfFameCollection(items, scope) {
  const limit = scope === "open-source" ? 1 : MAX_FEATURED_PEOPLE;
  const featuredPeople = items.reduce((n, item) => n + (item.featured ? item.people.length : 0), 0);
  const errors = featuredPeople > limit
    ? [`Hall of Fame can feature at most ${limit} ${limit === 1 ? "person" : "people"} across the collection; these entries feature ${featuredPeople}. Unfeature people or entries in the same request.`]
    : [];
  return { ok: errors.length === 0, errors, featuredPeople };
}

/** Validate content/verticals/<v>/leaderboard.json. */
export function validateLeaderboard(json, ctx = {}) {
  const errors = [];
  if (ctx.bytes !== undefined && ctx.bytes > MAX_LEADERBOARD_BYTES) errors.push(`Leaderboard file is larger than ${MAX_LEADERBOARD_BYTES / 1024} KB.`);
  const r = LeaderboardSchema.safeParse(json);
  if (!r.success) return { ok: false, errors: [...errors, ...issues(r.error)], leaderboard: null };
  const boardIds = new Set();
  for (const b of r.data.boards) {
    if (boardIds.has(b.id)) errors.push(`Board id "${b.id}" is used twice.`);
    boardIds.add(b.id);
    const ids = new Set();
    for (const e of b.entries) {
      if (ids.has(e.id)) errors.push(`Entry id "${e.id}" is used twice in board "${b.id}".`);
      ids.add(e.id);
    }
  }
  return errors.length ? { ok: false, errors, leaderboard: null } : { ok: true, errors: [], leaderboard: r.data };
}

/** Validate content/verticals/<v>/roadmap.json. */
export function validateRoadmap(json) {
  const r = RoadmapSchema.safeParse(json);
  return r.success ? { ok: true, errors: [], roadmap: r.data } : { ok: false, errors: issues(r.error), roadmap: null };
}

/** Validate any JSON section file by type. */
export function validateJsonSection(type, json, ctx = {}) {
  if (type === "leaderboard") {
    const r = validateLeaderboard(json, ctx);
    return { ok: r.ok, errors: r.errors, data: r.leaderboard };
  }
  if (type === "q-and-a") {
    const result = QuestionsSchema.safeParse(json);
    const errors = ctx.bytes > MAX_ITEM_FILE_BYTES ? ["Q&A configuration is larger than 40 KB."] : [];
    if (!result.success) errors.push(...issues(result.error));
    return {ok: errors.length === 0, errors, data: errors.length ? null : result.data};
  }
  if (type === "about") {
    const result = AboutSchema.safeParse(json);
    const errors = ctx.bytes > MAX_ITEM_FILE_BYTES ? ["About is larger than 40 KB."] : [];
    if (!result.success) errors.push(...issues(result.error));
    return { ok: errors.length === 0, errors, data: errors.length ? null : result.data };
  }
  if (type === "roadmap") {
    const r = validateRoadmap(json);
    return { ok: r.ok, errors: r.errors, data: r.roadmap };
  }
  return { ok: false, errors: [`"${type}" is not a JSON section.`], data: null };
}

/**
 * Places 1, 2, 3... by score, highest first. Equal scores keep the order the rows are listed in, which the
 * Head sets in CMS Studio, so every person has exactly one place and the number, the podium step and the
 * colour always agree (owner decision 2026-12-13; before, ties shared a place and were ordered by name, which
 * showed two "1"s with one of them on the second step).
 */
export function rankEntries(entries) {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.score - a.entry.score || a.index - b.index)
    .map(({ entry }, i) => ({ ...entry, rank: i + 1 }));
}

/**
 * Where a section's files live. scope = a vertical slug or "club"; for people, `team` picks the sub-folder.
 * Returns a repo-relative path prefix (items) or file (json), or null if the type can't be used there.
 */
export function sectionPath(scope, type, team) {
  const def = SECTION_TYPES[type];
  if (!def) return null;
  const isClub = scope === "club";
  if (!def.scopes.includes(isClub ? "club" : "vertical")) return null;
  if (!isClub && !TRACK_VERTICALS.includes(scope)) return null;
  const base = isClub ? "content/club" : `content/verticals/${scope}`;
  if (def.kind === "json") return `${base}/${def.file}`;
  if (def.kind !== "items") return null;
  if (def.teamDirs) {
    if (!team || !PEOPLE_TEAMS.includes(team)) return null;
    return `${base}/${def.dir}/${team}/`;
  }
  return `${base}/${def.dir}/`;
}

/** Parse a repo path back into { scope, type, team?, slug? } for section content, or null. Derived from the registry. */
export function parseSectionPath(path) {
  let m = /^content\/(?:verticals\/([a-z0-9-]+)|(club))\/(.+)$/.exec(path);
  if (!m) return null;
  const scope = m[1] || "club";
  if (scope !== "club" && !TRACK_VERTICALS.includes(scope)) return null;
  const rest = m[3];
  const where = scope === "club" ? "club" : "vertical";
  for (const [type, def] of Object.entries(SECTION_TYPES)) {
    if (!def.scopes.includes(where)) continue;
    if (def.kind === "json") {
      if (rest === def.file) return { scope, type };
      continue;
    }
    if (def.teamDirs) {
      const t = new RegExp(`^${def.dir}/([a-z0-9-]+)/([a-z0-9-]+)\\.md$`).exec(rest);
      if (t && PEOPLE_TEAMS.includes(t[1])) return { scope, type, team: t[1], slug: t[2] };
      continue;
    }
    const i = new RegExp(`^${def.dir}/([a-z0-9-]+)\\.md$`).exec(rest);
    if (i) return { scope, type, slug: i[1] };
  }
  return null;
}
