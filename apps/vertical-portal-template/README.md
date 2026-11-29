# Vertical portal template

Starter for a new vertical's subdomain portal. It is a copy of the real portals' structure
(`VerticalPortalHome`, `VerticalNavbar`, `getSections`, `getTracks`, scrapbook CSS) and reads its content from
`content/verticals/<verticalSlug>/`.

`portal.config.json` ships with a **valid placeholder**: `verticalSlug: "full-stack"` and `portalId: "full-stack-portal"`,
because the home page needs a slug that exists in `@coding-club/scrapbook-ui` and in `content/verticals/`, and a
`portalId` that is listed in `content/club/portals.json`. When you copy this app for a new vertical, change
`verticalSlug`, `portalId`, `name`, `domain`, `tagline` and `description`, add the vertical to
`content/verticals/` and register the portal in `content/club/portals.json`.

Keep `src/lib/posts.ts` identical to the other portals (a test in `scripts/__tests__` checks this).

## Search engines

The template borrows the Full Stack portal's `portalId`, so its `robots.txt` disallows everything, its sitemap is
empty. This keeps it from duplicating the real Full Stack portal. When you copy the
template for a real vertical, switch `src/app/robots.ts` to `portalRobots(portalId)`, `src/app/sitemap.ts` to
`portalSitemap(portalId, posts, trackSlugs)`. Canonical origins come
from `content/club/portals.json`; update `domain` there when the portal goes live on its final subdomain.
