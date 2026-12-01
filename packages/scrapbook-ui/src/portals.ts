// The portal registry is the single source of truth for deployed portal domains.
import portals from '../../../content/club/portals.json';

type Portal = {id: string; domain: string; vertical?: string; isDefault?: boolean};
const registry = portals as Portal[];
const main = registry.find(portal => portal.isDefault) ?? registry.find(portal => portal.id === 'main-portal');

/** Origin of the main portal (the `isDefault` entry of content/club/portals.json). */
export const mainPortalUrl = main ? `https://${main.domain}` : '';
/** Where vertical portals send "back to all verticals". */
export const mainPortalVerticalsUrl = `${mainPortalUrl}/#section-verticals`;

/**
 * Public-link rule (owner, 2026-12-01): a club post lives on the main site, a vertical's post and pages live on
 * THAT vertical's portal. Every link to a post is built here; nothing builds `/blog/<vertical>/<slug>` by hand.
 */
/** Origin of a vertical's portal (the main origin for "club"); null when the vertical has no portal. */
export function portalUrl(vertical: string): string | null {
  if (vertical === 'club') return mainPortalUrl;
  const portal = registry.find(p => !p.isDefault && p.vertical === vertical);
  return portal ? `https://${portal.domain}` : null;
}

/** Address of one post: `/blog/club/<slug>` on the main site, `https://<portal>/posts/<slug>` for a vertical. */
export function postUrl(vertical: string, slug: string): string {
  if (vertical === 'club') return `/blog/club/${slug}`;
  const origin = portalUrl(vertical);
  return origin ? `${origin}/posts/${slug}` : '/blog';
}

/** Where a tag chip on a portal post goes: that portal's own Blogs section (the main /blog lists club posts only). */
export const portalTagHref = (_tag: string) => '/#section-blogs';
