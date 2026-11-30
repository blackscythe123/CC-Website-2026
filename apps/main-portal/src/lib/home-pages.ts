// The main site keeps its intended sections visible, using coming-soon designs until content is published.
// Navigation, terminal commands and the home page share this order.
export type HomeAvailability = { projects: boolean; events: boolean; people: boolean; roadmap: boolean };

const ALL: [id: string, label: string, optional?: keyof HomeAvailability][] = [
  ["home", "home"],
  ["about", "about"],
  ["verticals", "verticals"],
  ["projects", "projects", "projects"],
  ["events", "events", "events"],
  ["blogs", "blogs"],
  ["people", "people", "people"],
  ["roadmap", "roadmap", "roadmap"],
  ["join", "join us"],
];

export function homePages(_available: HomeAvailability): [id: string, label: string][] {
  return ALL.map(([id, label]) => [id, label]);
}

// Terminal commands offered by the landing page. Empty sections retain their commands.
const COMMANDS: [command: string, description: string, color: string, optional?: keyof HomeAvailability][] = [
  ["about", "know more about us", "#74468b"],
  ["verticals", "explore our verticals", "#ef2d86"],
  ["projects", "check out our projects", "#13866d", "projects"],
  ["events", "view upcoming events", "#f07939", "events"],
  ["blogs", "read our latest blogs", "#d1a22e"],
  ["people", "meet the team", "#5847bd", "people"],
  ["roadmap", "our club journey", "#8877a0", "roadmap"],
  ["join", "find your people", "#13866d"],
];

export function landingCommands(_available: HomeAvailability): [command: string, description: string, color: string][] {
  return COMMANDS.map(([c, d, col]) => [c, d, col]);
}

// Commands that are also real pages; everything else only exists as a section of the home page.
const REAL_ROUTES = new Set(["events", "projects", "people", "blogs", "verticals", "join"]);

/** Where to go when a home section is not on the page: the real route if there is one, else the top of home. */
export function fallbackRoute(route: string): string {
  const id = route.replace(/^\//, "").replace(/^section-/, "");
  return REAL_ROUTES.has(id) ? (id === "blogs" ? "/blog" : "/" + id) : "/#section-home";
}
