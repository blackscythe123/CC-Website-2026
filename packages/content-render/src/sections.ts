// Server-only loaders for CMS-managed portal sections (design docs/designs/vertical-sections.md).
//   import { loadPortalSections } from "@coding-club/content-render/sections";
// Invalid files are skipped with a warning so one bad file never breaks a site build; CI blocks them anyway.
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import {loadCommentsConfig} from "@coding-club/content-render/comments-config";
import {commentsOn, type CommentsConfig} from "@coding-club/content-render";
import { safeMatter } from "@coding-club/content-schema/frontmatter";
import {
  ITEM_SLUG_RE,
  SECTION_TYPES,
  validateItem,
  showsOnMainSite,
  validateJsonSection,
  validateSectionsConfig,
  type QuestionsConfig, type AboutConfig,
  type EventItem,
  type HackathonItem,
  type SeniorTapeItem,
  type FindPeopleItem,
  type ConfigSectionType,
  type HallOfFameItem,
  type Leaderboard,
  type PersonItem,
  type ProjectItem,
  type ResourceItem,
  type Roadmap,
  type SectionType,
  type SectionsConfig,
  validateCustomSections,
} from "@coding-club/content-schema/sections";


function scopeDir(contentRoot: string, scope: string): string {
  return scope === "club" ? path.join(contentRoot, "club") : path.join(contentRoot, "verticals", scope);
}

/** Enabled sections of a vertical, in order. Missing or invalid file = none (blogs only). */
export function loadSectionsConfig(contentRoot: string, vertical: string): SectionsConfig["sections"] {
  const file = path.join(scopeDir(contentRoot, vertical), "sections.json");
  if (!fs.existsSync(/* turbopackIgnore: true */ file)) return [];
  try {
    const r = validateSectionsConfig(JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ file, "utf8")), vertical === "club" ? "club" : undefined);
    if (!r.ok || !r.config) {
      console.warn(`[sections] ${vertical}/sections.json is invalid; showing blogs only: ${r.errors.join("; ")}`);
      return [];
    }
    return r.config.sections;
  } catch {
    console.warn(`[sections] ${vertical}/sections.json is not valid JSON; showing blogs only.`);
    return [];
  }
}

/** All valid item files of one type (and people team) in a scope. */
export function loadItems<T = Record<string, unknown>>(contentRoot: string, scope: string, type: SectionType, team?: string): T[] {
  const def = SECTION_TYPES[type];
  if (!def || def.kind !== "items" || !def.dir) return [];
  const dir = path.join(scopeDir(contentRoot, scope), def.dir, ...(def.teamDirs ? [team || ""] : []));
  if (!fs.existsSync(/* turbopackIgnore: true */ dir)) return [];
  const out: T[] = [];
  for (const f of fs.readdirSync(/* turbopackIgnore: true */ dir)) {
    if (!f.endsWith(".md")) continue;
    const slug = f.slice(0, -3);
    if (!ITEM_SLUG_RE.test(slug)) continue;
    const raw = fs.readFileSync(/* turbopackIgnore: true */ path.join(dir, f), "utf8");
    let parsed: matter.GrayMatterFile<string>;
    try {
      parsed = safeMatter(raw);
    } catch {
      console.warn(`[sections] ${scope}/${def.dir}/${f} has broken frontmatter; skipped.`);
      continue;
    }
    const r = validateItem(type, slug, parsed.data, parsed.content, { bytes: Buffer.byteLength(raw) });
    if (!r.ok || !r.item) {
      console.warn(`[sections] ${scope}/${def.dir}/${f} is invalid; skipped: ${r.errors.join("; ")}`);
      continue;
    }
    out.push(r.item as T);
  }
  return out;
}

/** A JSON section file (leaderboard, roadmap) or null. */
export function loadJsonSection<T>(contentRoot: string, scope: string, type: SectionType): T | null {
  const def = SECTION_TYPES[type];
  if (!def || def.kind !== "json" || !def.file) return null;
  const file = path.join(scopeDir(contentRoot, scope), def.file);
  if (!fs.existsSync(/* turbopackIgnore: true */ file)) return null;
  const raw = fs.readFileSync(/* turbopackIgnore: true */ file, "utf8");
  try {
    const r = validateJsonSection(type, JSON.parse(raw), { bytes: Buffer.byteLength(raw) });
    if (!r.ok) console.warn(`[sections] ${scope}/${def.file} is invalid; skipped: ${r.errors.join("; ")}`);
    return r.ok ? (r.data as T) : null;
  } catch {
    console.warn(`[sections] ${scope}/${def.file} is not valid JSON; skipped.`);
    return null;
  }
}

const byDate = <T extends { date: string }>(a: T, b: T) => a.date.localeCompare(b.date);

export interface PortalSections {
  /** Enabled sections in order (type + optional custom title). */
  sections: { type: ConfigSectionType; title?: string; heading?: string }[];
  events: EventItem[];
  projects: ProjectItem[];
  hallOfFame: HallOfFameItem[];
  resources: ResourceItem[];
  hackathons: HackathonItem[];
  seniorTapes: SeniorTapeItem[];
  findPeople: FindPeopleItem[];
  leaderboard: Leaderboard | null;
  roadmap: Roadmap | null;
  questions: QuestionsConfig | null;
  about: AboutConfig | null;
  questionsComments: CommentsConfig | null;
}

/** Published collections are independent and loaded only when their section is enabled. */
export function loadPortalSections(contentRoot: string, vertical: string): PortalSections {
  const sections = loadSectionsConfig(contentRoot, vertical);
  const on = new Set(sections.map((s) => s.type));
  const comments = on.has("q-and-a") ? loadCommentsConfig(contentRoot) : null;
  return {
    sections,
    questions: on.has("q-and-a") ? loadJsonSection<QuestionsConfig>(contentRoot,vertical,"q-and-a") : null,
    // Always read: the tagline is used on the arrival card even while the About section itself is off.
    about: loadJsonSection<AboutConfig>(contentRoot, vertical, "about"),
    questionsComments: commentsOn(comments,vertical) ? comments : null,
    events: on.has("events") ? loadItems<EventItem>(contentRoot, vertical, "events").sort(byDate) : [],
    projects: on.has("projects") ? loadItems<ProjectItem>(contentRoot, vertical, "projects").sort((a, b) => a.title.localeCompare(b.title)) : [],
    hallOfFame: on.has("hall-of-fame")
      ? loadItems<HallOfFameItem>(contentRoot, vertical, "hall-of-fame").filter(a => a.featured).sort((a, b) => a.order - b.order || b.year.localeCompare(a.year) || (a.team || a.people[0].name).localeCompare(b.team || b.people[0].name) || a.slug.localeCompare(b.slug))
      : [],
    resources: on.has("resources") ? loadItems<ResourceItem>(contentRoot, vertical, "resources").sort((a, b) => a.title.localeCompare(b.title)) : [],
    hackathons:on.has("hackathon-calendar")?loadItems<HackathonItem>(contentRoot,vertical,"hackathon-calendar").sort(byDate):[],
    seniorTapes:on.has("senior-tapes")?loadItems<SeniorTapeItem>(contentRoot,vertical,"senior-tapes").sort((a,b)=>a.order-b.order||a.title.localeCompare(b.title)):[],
    findPeople:on.has("find-people")?loadItems<FindPeopleItem>(contentRoot,vertical,"find-people").sort((a,b)=>a.order-b.order||a.title.localeCompare(b.title)):[],
    leaderboard: on.has("leaderboard") ? loadJsonSection<Leaderboard>(contentRoot, vertical, "leaderboard") : null,
    roadmap: on.has("roadmap") ? loadJsonSection<Roadmap>(contentRoot, vertical, "roadmap") : null,
  };
}

export const ALL_VERTICALS = [
  "ai-ml",
  "ar-vr-game-dev",
  "competitive-programming",
  "cybersecurity",
  "ssnhacks",
  "design-ui-ux",
  "full-stack",
  "open-source",
];

/** The Club's own sections (main site), from content/club/sections.json. Same shape as a vertical's. */
/** The main page's pinned blogs ("<scope>/<slug>", in order) from content/club/sections.json; [] when none or invalid. */
export function loadPinnedPosts(contentRoot: string): string[] {
  const file = path.join(scopeDir(contentRoot, "club"), "sections.json");
  try {
    const r = validateSectionsConfig(JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ file, "utf8")), "club");
    return r.ok && r.config ? r.config.pinnedPosts ?? [] : [];
  } catch {
    return [];
  }
}

export function loadClubSections(contentRoot: string): PortalSections {
  return loadPortalSections(contentRoot, "club");
}

const clubHas = (contentRoot: string, type: ConfigSectionType) => loadSectionsConfig(contentRoot, "club").some((s) => s.type === type);

/** Main site: events from every vertical that has events switched on, plus club events while the Club has events on. */
export function loadAllEvents(contentRoot: string): (EventItem & { scope: string })[] {
  const out: (EventItem & { scope: string })[] = clubHas(contentRoot, "events") ? loadItems<EventItem>(contentRoot, "club", "events").map((e) => ({ ...e, scope: "club" })) : [];
  for (const v of ALL_VERTICALS) {
    if (!loadSectionsConfig(contentRoot, v).some((s) => s.type === "events")) continue;
    out.push(...loadItems<EventItem>(contentRoot, v, "events").map((e) => ({ ...e, scope: v })));
  }
  return out.sort(byDate);
}

/** Main site: projects from every vertical that has projects switched on, with the Club's own while it has projects on. */
export function loadAllProjects(contentRoot: string): (ProjectItem & { scope: string })[] {
  const out: (ProjectItem & { scope: string })[] = clubHas(contentRoot, "projects") ? loadItems<ProjectItem>(contentRoot, "club", "projects").map((p) => ({ ...p, scope: "club" })) : [];
  for (const v of ALL_VERTICALS) {
    if (!loadSectionsConfig(contentRoot, v).some((s) => s.type === "projects")) continue;
    out.push(...loadItems<ProjectItem>(contentRoot, v, "projects").map((p) => ({ ...p, scope: v })).filter(showsOnMainSite));
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * The portal's own blocks (custom-sections.json beside the app's package.json; the build runs in the app folder).
 * [] when the portal has none or the file is invalid, so the nav and home never show a custom tab without its code.
 */
export function loadPortalCustomTypes(appRoot: string = process.cwd()): string[] {
  const file = path.join(appRoot, "custom-sections.json");
  if (!fs.existsSync(/* turbopackIgnore: true */ file)) return [];
  try {
    return validateCustomSections(JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ file, "utf8"))).sections.map((s) => s.type);
  } catch {
    return [];
  }
}

/** Each vertical's short tagline (content/verticals/<v>/about.json), edited in CMS Studio → Sections → About. */
export function loadVerticalTaglines(contentRoot: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const v of ALL_VERTICALS) {
    const tagline = loadJsonSection<AboutConfig>(contentRoot, v, "about")?.tagline;
    if (tagline) out[v] = tagline;
  }
  return out;
}

/** Main site People: entries per team folder (office-bearers, pr, each vertical), sorted by order then name. */
export function loadPeople(contentRoot: string, team: string): PersonItem[] {
  return loadItems<PersonItem>(contentRoot, "club", "people", team).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}
