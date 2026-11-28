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
  return ALL.filter(([, , opt]) => !opt || available[opt]).map(([id, label]) => [id, label]);
}
