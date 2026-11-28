// The main site's home sections, in order. Projects, events, people and roadmap only appear when they have
// real CMS content, and the nav and the home page both use this list (scripts/__tests__/main-nav.test.mjs).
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

export function homePages(available: HomeAvailability): [id: string, label: string][] {
  return ALL.filter(([, , opt]) => !opt || available[opt] || (process.env.NODE_ENV==='development'&&(opt==='projects'||opt==='events'))).map(([id, label]) => [id, label]);
}

// Terminal commands offered by the landing page. Optional ones only exist when their section does.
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

export function landingCommands(available: HomeAvailability): [command: string, description: string, color: string][] {
  return COMMANDS.filter(([, , , opt]) => !opt || available[opt] || (process.env.NODE_ENV==='development'&&(opt==='projects'||opt==='events'))).map(([c, d, col]) => [c, d, col]);
}

// Commands that are also real pages; everything else only exists as a section of the home page.
const REAL_ROUTES = new Set(["events", "projects", "people", "blogs", "verticals", "join"]);

/** Where to go when a home section is not on the page: the real route if there is one, else the top of home. */
export function fallbackRoute(route: string): string {
  const id = route.replace(/^\//, "").replace(/^section-/, "");
  return REAL_ROUTES.has(id) ? (id === "blogs" ? "/blog" : "/" + id) : "/#section-home";
}
