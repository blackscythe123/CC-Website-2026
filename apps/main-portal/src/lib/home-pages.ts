// The main site's sections, in order. Navigation, terminal commands and the home page share this list, and it follows
// the Club's own configuration (content/club/sections.json): a club section that is switched off disappears from the
// nav, the terminal and the home page. Blogs, About, Verticals, Projects and Join are always there.
export type HomeAvailability = {
  /** Section types the Club has switched on, in the Club's order. */
  clubSections: string[];
};

/** [id, label, club section type that gates it (if any)] for the pages the main site has always had, in their order. */
const BASE: [id: string, label: string, gate?: string][] = [
  ["home", "home"],
  ["about", "about"],
  ["verticals", "verticals"],
  ["projects", "projects"],
  ["events", "events", "events"],
  ["blogs", "blogs"],
  ["people", "people", "people"],
  ["roadmap", "roadmap", "roadmap"],
];
const BASE_TYPES = new Set(BASE.flatMap(([, , gate]) => (gate ? [gate] : [])).concat("projects"));
const labelFor = (type: string) => type.replaceAll("-", " ");

/** Club sections other than the five the main site always laid out itself; each is a home section and a page. */
export function extraClubSections(available: HomeAvailability): string[] {
  return available.clubSections.filter((t) => !BASE_TYPES.has(t));
}

export function homePages(available: HomeAvailability): [id: string, label: string][] {
  const on = new Set(available.clubSections);
  return [
    ...BASE.filter(([, , gate]) => !gate || on.has(gate)).map(([id, label]): [string, string] => [id, label]),
    ...extraClubSections(available).map((t): [string, string] => [t, labelFor(t)]),
    ["join", "join us"],
  ];
}

// Terminal commands offered by the landing page.
const COMMANDS: [command: string, description: string, color: string, gate?: string][] = [
  ["about", "know more about us", "#74468b"],
  ["verticals", "explore our verticals", "#ef2d86"],
  ["projects", "check out our projects", "#13866d"],
  ["events", "view upcoming events", "#f07939", "events"],
  ["blogs", "read our latest blogs", "#d1a22e"],
  ["people", "meet the team", "#5847bd", "people"],
  ["roadmap", "our club journey", "#8877a0", "roadmap"],
];
const EXTRA_DESCRIPTION: Record<string, string> = {
  "hall-of-fame": "celebrate our winners",
  resources: "browse our resource room",
  leaderboard: "see the club standings",
  "hackathon-calendar": "find upcoming hackathons",
  "senior-tapes": "learn from our seniors",
  "find-people": "find your teammates",
  "q-and-a": "ask the community",
  "ar-studio": "launch the 3d & ar studio",
};
const EXTRA_COLORS = ["#c0392b", "#2e7d9a", "#8a6d1f", "#6b4fa0"];

export function landingCommands(available: HomeAvailability): [command: string, description: string, color: string][] {
  const on = new Set(available.clubSections);
  return [
    ...COMMANDS.filter(([, , , gate]) => !gate || on.has(gate)).map(([c, d, col]): [string, string, string] => [c, d, col]),
    ...extraClubSections(available).map((t, i): [string, string, string] => [t, EXTRA_DESCRIPTION[t] ?? labelFor(t), EXTRA_COLORS[i % EXTRA_COLORS.length]]),
    ["join", "find your people", "#13866d"],
  ];
}

// Commands that are also real pages; everything else only exists as a section of the home page.
const REAL_ROUTES = new Set(["events", "projects", "people", "blogs", "verticals", "join", "hall-of-fame", "resources", "leaderboard", "hackathon-calendar", "senior-tapes", "find-people", "q-and-a", "ar-studio"]);

/** Where to go when a home section is not on the page: the real route if there is one, else the top of home. */
export function fallbackRoute(route: string): string {
  const id = route.replace(/^\//, "").replace(/^section-/, "");
  return REAL_ROUTES.has(id) ? (id === "blogs" ? "/blog" : "/" + id) : "/#section-home";
}
