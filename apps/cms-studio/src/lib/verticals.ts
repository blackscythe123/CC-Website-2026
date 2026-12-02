import portals from "../../../../content/club/portals.json";

export type VerticalIconKey =
  | "brain"
  | "gamepad"
  | "trophy"
  | "shield"
  | "zap"
  | "palette"
  | "globe"
  | "git-branch"
  | "megaphone";

export interface VerticalOption {
  slug: string;
  name: string;
  /** Portal domain, read directly from content/club/portals.json */
  domain: string;
  icon: VerticalIconKey;
}

const VERTICAL_DETAILS = [
  { slug: "ai-ml", name: "AI / ML", icon: "brain" },
  { slug: "ar-vr-game-dev", name: "AR, VR & Game Dev", icon: "gamepad" },
  { slug: "competitive-programming", name: "Competitive Programming", icon: "trophy" },
  { slug: "cybersecurity", name: "Cyber Security", icon: "shield" },
  { slug: "ssnhacks", name: "SSN Hacks", icon: "zap" },
  { slug: "design-ui-ux", name: "Design & UI/UX", icon: "palette" },
  { slug: "full-stack", name: "Full Stack", icon: "globe" },
  { slug: "open-source", name: "Open Source (OSS)", icon: "git-branch" },
];

function registeredDomain(vertical: string): string {
  const portal = portals.find(p => vertical === "club" ? p.isDefault : p.vertical === vertical);
  if (!portal?.domain) throw new Error(`No registered portal for ${vertical}`);
  return portal.domain;
}
export const ALL_VERTICALS: VerticalOption[] = VERTICAL_DETAILS.map(v => ({...v, icon:v.icon as VerticalIconKey, domain:registeredDomain(v.slug)}));

export const CLUB_VERTICAL: VerticalOption = {
  slug: "club",
  name: "Club Announcements",
  domain: registeredDomain("club"),
  icon: "megaphone",
};

/** The main site: serves club posts at /blog/club/[slug] (a vertical's posts live on that vertical's own portal). */
export const MAIN_PORTAL_URL = (
  // Fallback is the main portal's domain (kept in sync with content/club/portals.json), never a hand-typed URL.
  process.env.NEXT_PUBLIC_MAIN_PORTAL_URL || `https://${CLUB_VERTICAL.domain}`
).replace(/\/$/, "");

export function getVertical(slug: string): VerticalOption | undefined {
  if (slug === CLUB_VERTICAL.slug) return CLUB_VERTICAL;
  return ALL_VERTICALS.find((v) => v.slug === slug);
}

export function verticalLabel(slug: string): string {
  return getVertical(slug)?.name || slug;
}

/**
 * Where a published post is read (owner rule 2026-12-01): a vertical's post lives on that vertical's portal at
 * https://<portal domain>/posts/<slug>; a club post lives on the main site at <main>/blog/club/<slug>.
 */
export function publicPostUrl(vertical: string, slug: string): string {
  const v = vertical === CLUB_VERTICAL.slug ? undefined : getVertical(vertical);
  return v ? `https://${v.domain}/posts/${slug}` : `${MAIN_PORTAL_URL}/blog/club/${slug}`;
}
