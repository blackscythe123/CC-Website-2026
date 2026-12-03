// How a portal orders and filters its section items, with no file access, so the site loader and the CMS Studio's
// live preview (owner request 2026-12-03) always show the same order.
import type {
  AboutConfig,
  ConfigSectionType,
  EventItem,
  FindPeopleItem,
  HackathonItem,
  HallOfFameItem,
  Leaderboard,
  ProjectItem,
  QuestionsConfig,
  ResourceItem,
  Roadmap,
  SeniorTapeItem,
} from "@coding-club/content-schema/sections";
import type { CommentsConfig } from "./index";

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

/** Item collections by section type, already validated (validateItem). */
export interface SectionItems {
  events?: EventItem[];
  projects?: ProjectItem[];
  "hall-of-fame"?: HallOfFameItem[];
  resources?: ResourceItem[];
  "hackathon-calendar"?: HackathonItem[];
  "senior-tapes"?: SeniorTapeItem[];
  "find-people"?: FindPeopleItem[];
}

const byDate = <T extends { date: string }>(a: T, b: T) => a.date.localeCompare(b.date);
const byOrderThenTitle = <T extends { order: number; title: string }>(a: T, b: T) => a.order - b.order || a.title.localeCompare(b.title);

/** Hall of Fame shows only featured entries, by order, newest year, then name. */
export const sortHallOfFame = (list: HallOfFameItem[]) =>
  list
    .filter((a) => a.featured)
    .sort((a, b) => a.order - b.order || b.year.localeCompare(a.year) || (a.team || a.people[0].name).localeCompare(b.team || b.people[0].name) || a.slug.localeCompare(b.slug));

/** The portal's sections data from its config, item collections and JSON sections, ordered exactly like the site. */
export function portalSectionsFrom(
  sections: PortalSections["sections"],
  items: SectionItems,
  json: { about?: AboutConfig | null; questions?: QuestionsConfig | null; leaderboard?: Leaderboard | null; roadmap?: Roadmap | null; questionsComments?: CommentsConfig | null } = {},
): PortalSections {
  const on = new Set<string>(sections.map((s) => s.type));
  return {
    sections,
    questions: on.has("q-and-a") ? json.questions ?? null : null,
    // Always kept: the tagline is used on the arrival card even while the About section itself is off.
    about: json.about ?? null,
    questionsComments: on.has("q-and-a") ? json.questionsComments ?? null : null,
    events: on.has("events") ? [...(items.events ?? [])].sort(byDate) : [],
    projects: on.has("projects") ? [...(items.projects ?? [])].sort((a, b) => a.title.localeCompare(b.title)) : [],
    hallOfFame: on.has("hall-of-fame") ? sortHallOfFame([...(items["hall-of-fame"] ?? [])]) : [],
    resources: on.has("resources") ? [...(items.resources ?? [])].sort((a, b) => a.title.localeCompare(b.title)) : [],
    hackathons: on.has("hackathon-calendar") ? [...(items["hackathon-calendar"] ?? [])].sort(byDate) : [],
    seniorTapes: on.has("senior-tapes") ? [...(items["senior-tapes"] ?? [])].sort(byOrderThenTitle) : [],
    findPeople: on.has("find-people") ? [...(items["find-people"] ?? [])].sort(byOrderThenTitle) : [],
    leaderboard: on.has("leaderboard") ? json.leaderboard ?? null : null,
    roadmap: on.has("roadmap") ? json.roadmap ?? null : null,
  };
}
