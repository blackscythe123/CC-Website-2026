export type SectionType = "events" | "projects" | "hall-of-fame" | "resources" | "leaderboard" | "roadmap" | "people" | "hackathon-calendar" | "senior-tapes" | "find-people" | "q-and-a" | "about";

export interface EventItem {
  slug: string;
  title: string;
  date: string;
  endDate?: string;
  time?: string;
  venue: string;
  kind: "workshop" | "talk" | "design" | "hackathon" | "competition" | "community";
  summary: string;
  registrationUrl?: string;
  poster?: string;
  body: string;
}
export interface ProjectItem {
  slug: string;
  title: string;
  tagline: string;
  summary: string;
  features: string[];
  stack: string[];
  note?: string;
  url?: string;
  status: "active" | "completed";
  /** Also show this vertical's project on the main site (absent = yes). */
  mainSite?: boolean;
  body: string;
}
export interface HallOfFameItem {
  slug: string;
  team?: string;
  people: { name: string; photo?: string }[];
  featured: boolean;
  order: number;
  result: string;
  event: string;
  year: string;
  summary: string;
  body: string;
}
export interface ResourceItem {
  slug: string;
  title: string;
  url: string;
  thumbnail?: string;
  description: string;
  type: "article" | "video";
  level?: "beginner" | "intermediate" | "advanced";
  source: string;
  body: string;
}
export interface HackathonItem {slug:string;title:string;date:string;endDate?:string;registrationStartDate?:string;registrationDeadline?:string;duration?:number;durationUnit?:"hours"|"days";organiser:string;url:string;description?:string;body:string}
export interface SeniorTapeItem {slug:string;title:string;url:string;thumbnail?:string;description:string;source:string;type:"article"|"video";order:number;body:string}
export interface FindPeopleItem {slug:string;title:string;description:string;url:string;buttonLabel:string;order:number;body:string}
/** A portal app's own block, declared in apps/<portal>/custom-sections.json (see CUSTOM_SECTION_RE). */
export type CustomSectionType = `custom-${string}`;
export type ConfigSectionType = SectionType | "blogs" | CustomSectionType;
export interface PersonItem {
  slug: string;
  name: string;
  role: string;
  github?: string;
  photo?: string;
  order: number;
  body: string;
}
export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  github?: string;
  note?: string;
}
export interface LeaderboardBoard {
  id: string;
  title: string;
  period: string;
  unit: string;
  status: "active" | "archived";
  entries: LeaderboardEntry[];
}
export interface Leaderboard {
  version: 1;
  boards: LeaderboardBoard[];
}
export interface RoadmapStop {
  trackSlug?: string;
  resourceSlugs?: string[];
  title: string;
  summary: string;
  practice: string;
  prerequisites: string;
}
export interface Roadmap {
  guideResource?: string;
  version: 1;
  mode: "road" | "sea" | "rail";
  name: string;
  stops: RoadmapStop[];
}
export interface SectionsConfig {
  version: 1;
  sections: { type: ConfigSectionType; title?: string; heading?: string }[];
  /** Club only: "<scope>/<slug>" of posts shown first on the main page, in order. */
  pinnedPosts?: string[];
}
export declare const MAX_PINNED_POSTS: number;
/** Pinned posts first in their pinned order, then the rest in their given order. */
export declare function orderPinned<T extends { vertical: string; slug: string }>(posts: T[], pinned: string[] | undefined): T[];
export interface SectionTypeDef {
  kind: "items" | "json";
  dir?: string;
  file?: string;
  label: string;
  scopes: ("vertical" | "club")[];
  body?: string | null;
  live?: boolean;
  teamDirs?: boolean;
}

export declare const ITEM_SLUG_RE: RegExp;
export declare const ITEM_SLUG_MAX: number;
export declare const ENTRY_ID_RE: RegExp;
export declare const MAX_ITEM_FILE_BYTES: number;
export declare const MAX_LEADERBOARD_BYTES: number;
export declare const CLUB_TEAMS: string[];
export declare const PEOPLE_TEAMS: string[];
export declare const SECTION_TYPES: Record<SectionType, SectionTypeDef>;
export declare const CONFIG_SECTION_TYPES: ConfigSectionType[];
export declare const VERTICAL_SECTION_TYPES: Exclude<SectionType, "people">[];
/** scope "club": the Club config (club section types, no blogs). */
export declare const CUSTOM_SECTION_RE: RegExp;
export declare const MAX_CUSTOM_SECTIONS: number;
export declare function isCustomSectionType(type: unknown): type is CustomSectionType;
export declare function customSectionsPath(appDir: string): string;
export declare function validateCustomSections(json: unknown): { ok: boolean; errors: string[]; sections: { type: CustomSectionType; title: string }[] };
export declare function validateSectionsConfig(json: unknown, scope?: "club" | string): { ok: boolean; errors: string[]; config: SectionsConfig | null };
/** Section types the Club can switch on (every type usable at club scope, including people). */
export declare const CLUB_SECTION_TYPES: SectionType[];
export declare const CLUB_CONFIG_PATH: "content/club/sections.json";
/** Whether a project appears on the main site's Projects (the club's always do; a vertical's unless mainSite is false). */
export declare function showsOnMainSite(p: { scope: string; mainSite?: boolean }): boolean;
export declare function validateItem(
  type: SectionType,
  slug: string,
  frontmatter: Record<string, unknown>,
  body?: string,
  ctx?: { bytes?: number }
): { ok: boolean; errors: string[]; item: (Record<string, unknown> & { slug: string; body: string }) | null };
export declare function validateLeaderboard(json: unknown, ctx?: { bytes?: number }): { ok: boolean; errors: string[]; leaderboard: Leaderboard | null };
export declare const ROADMAP_STOPS: number;
export declare function validateRoadmap(json: unknown): { ok: boolean; errors: string[]; roadmap: Roadmap | null };
export declare function validateJsonSection(type: SectionType, json: unknown, ctx?: { bytes?: number }): { ok: boolean; errors: string[]; data: unknown };
export declare function rankEntries<T extends { score: number; name: string }>(entries: T[]): (T & { rank: number })[];
export declare function sectionPath(scope: string, type: SectionType, team?: string): string | null;
export declare function parseSectionPath(path: string): { scope: string; type: SectionType; team?: string; slug?: string } | null;

export const MAX_FEATURED_PEOPLE: number;
export function validateHallOfFameCollection(items: readonly Pick<HallOfFameItem,"featured"|"people">[], scope?: string): {ok:boolean;errors:string[];featuredPeople:number};

export interface QuestionsConfig {version:1;introduction:string;guidance?:string}
/** content/verticals/<v>/about.json (club: content/club/about.json). */
export interface AboutConfig {version:1;tagline?:string;heading?:string;intro?:string}
