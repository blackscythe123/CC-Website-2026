// The People page's teams (main site): labels and colours are presentation; the people come from the CMS
// (content/club/people/<team>/). Shared so the site and the CMS Studio's live preview build teams the same way.
import type { Team } from "./components/People";

/** Team labels and colours (presentation only). The people in them come from the CMS. */
// Vertical teams take their tagline from content/verticals/<v>/about.json (CMS → Sections → About); the two club teams keep theirs here.
export const PEOPLE_TEAMS: (Omit<Team, "members" | "tagline"> & { tagline?: string })[] = [
  { id: "office-bearers", name: "Office Bearers", tagline: "The people keeping the ideas moving.", color: "#f7df9f", icon: "crown" },
  { id: "full-stack", name: "Full Stack", color: "#addbf2", icon: "code" },
  { id: "ai-ml", name: "AI / ML", color: "#edb7db", icon: "brain" },
  { id: "cybersecurity", name: "Cybersecurity", color: "#bfe3bc", icon: "shield" },
  { id: "ar-vr-game-dev", name: "AR / VR", color: "#f8c19b", icon: "vr" },
  { id: "design-ui-ux", name: "Design", color: "#f4b5cc", icon: "palette" },
  { id: "pr", name: "PR", tagline: "Tell our stories.\nBuild our brand.", color: "#f8d98b", icon: "megaphone" },
  { id: "open-source", name: "Open Source", color: "#b4e5da", icon: "git" },
  { id: "competitive-programming", name: "CP", color: "#d6cdf5", icon: "trophy" },
  { id: "ssnhacks", name: "SSN Hacks", color: "#f7bcb0", icon: "rocket" },
];

/** Teams that have at least one person, in the usual order. A vertical team takes its tagline from its About. */
export function peopleTeams(
  taglines: Record<string, string>,
  peopleOf: (team: string) => { slug: string; name: string; role: string; photo?: string; github?: string }[],
): Team[] {
  return PEOPLE_TEAMS.map((t) => ({
    ...t,
    tagline: t.tagline ?? taglines[t.id] ?? "",
    members: peopleOf(t.id).map((p) => ({ id: `${t.id}-${p.slug}`, name: p.name, role: p.role, photo: p.photo, github: p.github })),
  })).filter((t) => t.members.length > 0);
}
