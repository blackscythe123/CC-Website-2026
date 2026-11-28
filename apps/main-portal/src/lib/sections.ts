// Main-site data from CMS-managed files: people (content/club/people/<team>/*.md), events (club + every vertical
// that switched events on), projects (every vertical that switched projects on) and the club roadmap.
import { loadAllEvents, loadAllProjects, loadJsonSection, loadPeople } from "@coding-club/content-render/sections";
import { toEvents, toProjects } from "@coding-club/scrapbook-ui/sections-view";
import { verticalCategories, type VerticalSlug } from "@coding-club/scrapbook-ui";
import type { ClubEvent, Project } from "@coding-club/scrapbook-ui/types";
import type { Roadmap } from "@coding-club/content-schema/sections";
import { resolveContentDir } from "./posts";

export type Member = { id: string; name: string; role: string; photo?: string; github?: string };
export type Team = { id: string; name: string; tagline: string; color: string; icon: string; members: Member[] };

/** Team labels and colours (presentation only). The people in them come from the CMS. */
const TEAMS: Omit<Team, "members">[] = [
  { id: "office-bearers", name: "Office Bearers", tagline: "The people keeping the ideas moving.", color: "#f7df9f", icon: "crown" },
  { id: "full-stack", name: "Full Stack", tagline: "Build\nend-to-end\nexperiences.", color: "#addbf2", icon: "code" },
  { id: "ai-ml", name: "AI / ML", tagline: "Explore\nintelligence\nin everything.", color: "#edb7db", icon: "brain" },
  { id: "cybersecurity", name: "Cybersecurity", tagline: "Think like\nan attacker.\nBuild like\na defender.", color: "#bfe3bc", icon: "shield" },
  { id: "ar-vr-game-dev", name: "AR / VR", tagline: "Create\nimmersive\nrealities.", color: "#f8c19b", icon: "vr" },
  { id: "design-ui-ux", name: "Design", tagline: "Design for people.\nDesign for impact.", color: "#f4b5cc", icon: "palette" },
  { id: "pr", name: "PR", tagline: "Tell our stories.\nBuild our brand.", color: "#f8d98b", icon: "megaphone" },
  { id: "open-source", name: "Open Source", tagline: "Build together.\nGive back.", color: "#b4e5da", icon: "git" },
  { id: "competitive-programming", name: "CP", tagline: "Think sharper.\nSolve smarter.\nCode against the clock.", color: "#d6cdf5", icon: "trophy" },
  { id: "ssnhacks", name: "SSN Hacks", tagline: "Find your team.\nBuild an idea.\nMake it happen.", color: "#f7bcb0", icon: "rocket" },
];

/** Teams that have at least one person, in the usual order. */
export function getPeopleTeams(): Team[] {
  const root = resolveContentDir();
  return TEAMS.map((t) => ({
    ...t,
    members: loadPeople(root, t.id).map((p) => ({ id: `${t.id}-${p.slug}`, name: p.name, role: p.role, photo: p.photo, github: p.github })),
  })).filter((t) => t.members.length > 0);
}

const label = (scope: string) => (scope === "club" ? "Coding Club" : verticalCategories[scope as VerticalSlug] || scope);

export function getAllEvents(): ClubEvent[] {
  return loadAllEvents(resolveContentDir()).flatMap((e) => toEvents([e], label(e.scope), e.scope));
}

export function getAllProjects(): Project[] {
  return loadAllProjects(resolveContentDir()).flatMap((p) => toProjects([p], label(p.scope), p.scope));
}

/** Which optional home sections have content (drives the home page and the site nav). */
export function getHomeAvailability() {
  return { projects: getAllProjects().length > 0, events: getAllEvents().length > 0, people: getPeopleTeams().length > 0, roadmap: getClubRoadmap() !== null };
}

/** The club roadmap (content/club/roadmap.json), or null when there is none. */
export function getClubRoadmap(): Roadmap | null {
  return loadJsonSection<Roadmap>(resolveContentDir(), "club", "roadmap");
}
