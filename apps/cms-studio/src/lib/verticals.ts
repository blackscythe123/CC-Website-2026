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
  /** Portal domain, kept in sync with content/club/portals.json (see verticals.test.ts) */
  domain: string;
  icon: VerticalIconKey;
}

export const ALL_VERTICALS: VerticalOption[] = [
  { slug: "ai-ml", name: "AI / ML", domain: "cc-ai-ml-portal.vercel.app", icon: "brain" },
  { slug: "ar-vr-game-dev", name: "AR, VR & Game Dev", domain: "cc-ar-vr-portal.vercel.app", icon: "gamepad" },
  { slug: "competitive-programming", name: "Competitive Programming", domain: "cc-cp-portal.vercel.app", icon: "trophy" },
  { slug: "cybersecurity", name: "Cyber Security", domain: "cc-cybersecurity-portal.vercel.app", icon: "shield" },
  { slug: "ssnhacks", name: "SSN Hacks", domain: "cc-ssnhacks-portal.vercel.app", icon: "zap" },
  { slug: "design-ui-ux", name: "Design & UI/UX", domain: "cc-design-portal.vercel.app", icon: "palette" },
  { slug: "full-stack", name: "Full Stack", domain: "cc-full-stack-portal.vercel.app", icon: "globe" },
  { slug: "open-source", name: "Open Source (OSS)", domain: "cc-oss-portal.vercel.app", icon: "git-branch" },
];

export const CLUB_VERTICAL: VerticalOption = {
  slug: "club",
  name: "Club Announcements",
  domain: "cc-main-portal.vercel.app",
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
