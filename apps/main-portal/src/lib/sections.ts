// Main-site data from CMS-managed files. The Club's own switches (content/club/sections.json) decide which club
// sections exist: people (content/club/people/<team>/*.md), events (club + every vertical that switched events on),
// projects (every vertical's, plus the Club's while it has projects on), the club roadmap and every other club section.
import { loadAllEvents, loadAllProjects, loadClubSections, loadPeople, loadPinnedPosts, loadVerticalTaglines } from "@coding-club/content-render/sections";
import { toEvents, toProjects } from "@coding-club/scrapbook-ui/sections-view";
import { verticalCategories, type VerticalSlug } from "@coding-club/scrapbook-ui";
import type { ClubEvent, Project } from "@coding-club/scrapbook-ui/types";
import type { Roadmap } from "@coding-club/content-schema/sections";
import type { PortalSectionsData } from "@coding-club/scrapbook-ui/sections-view";
import type { HomeAvailability } from "./home-pages";
import { resolveContentDir } from "./posts";

import type { Team } from "@coding-club/scrapbook-ui/People";
import { peopleTeams } from "@coding-club/scrapbook-ui/people-teams";
export type { Team, Member } from "@coding-club/scrapbook-ui/People";


/** The Club's own sections, as switched on in content/club/sections.json (cached per build/request tree). */
export function getClubSections() {
  return loadClubSections(resolveContentDir());
}

/** Section types the Club has switched on, in the Club's order. */
/** Blogs pinned first on the main page, chosen in the CMS (Sections, Coding Club). */
export function getPinnedPosts(): string[] {
  return loadPinnedPosts(resolveContentDir());
}

export function getClubSectionTypes(): string[] {
  return getClubSections().sections.map((s) => s.type);
}

/** Whether the Club has a section switched on (its page and nav entry exist only then). */
export function isClubSectionOn(type: string): boolean {
  return getClubSectionTypes().includes(type);
}

/** Teams that have at least one person, in the usual order. Empty while the Club has People off. */
export function getPeopleTeams(): Team[] {
  if (!isClubSectionOn("people")) return [];
  const root = resolveContentDir();
  const taglines = loadVerticalTaglines(root);
  return peopleTeams(taglines, (team) => loadPeople(root, team));
}

const label = (scope: string) => (scope === "club" ? "Coding Club" : verticalCategories[scope as VerticalSlug] || scope);

export function getAllEvents(): ClubEvent[] {
  return loadAllEvents(resolveContentDir()).flatMap((e) => toEvents([e], label(e.scope), e.scope));
}

/** Every vertical's projects plus the Club's own (labelled "Coding Club") while the Club has projects on. */
export function getAllProjects(): Project[] {
  return loadAllProjects(resolveContentDir()).flatMap((p) => toProjects([p], label(p.scope), p.scope));
}

/** Which club sections are on (drives the home page, the site nav and the terminal commands). */
export function getHomeAvailability(): HomeAvailability {
  return { clubSections: getClubSectionTypes() };
}

/** The club roadmap (content/club/roadmap.json), or null when it is off or there is none. */
export function getClubRoadmap(): Roadmap | null {
  return getClubSections().roadmap;
}

/** Each vertical's tagline for the sticky notes and the card that opens its site. */
export function getVerticalTaglines(): Record<string, string> {
  return loadVerticalTaglines(resolveContentDir());
}

/** The Club's section data in the shape the shared home components take. */
export function getClubData(): PortalSectionsData {
  return getClubSections();
}
