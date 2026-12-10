// The main site's sitemap, as a pure function. Owner rule 2026-12-01: only club posts and the main site's own pages
// are listed; each vertical's portal publishes its own sitemap for its posts and pages.
export type SitemapPost = { vertical: string; slug: string; date?: string };

/** Pages that always exist on the main site. */
const FIXED_PAGES = ["blog", "projects", "join"];
/** Club sections that are a page of their own (the roadmap only lives on the home page). */
const SECTION_PAGE: Record<string, string | null> = { about: null, roadmap: null };

export function sitemapEntries(base: string, posts: SitemapPost[], clubSections: string[]): { url: string; lastModified?: string }[] {
  const sectionPages = clubSections.map((t) => (t in SECTION_PAGE ? SECTION_PAGE[t] : t)).filter((p): p is string => !!p);
  return [
    { url: `${base}/` },
    ...[...new Set([...FIXED_PAGES, ...sectionPages])].map((s) => ({ url: `${base}/${s}` })),
    ...posts
      .filter((p) => p.vertical === "club")
      .map((p) => ({ url: `${base}/blog/club/${p.slug}`, ...(p.date ? { lastModified: p.date } : {}) })),
  ];
}
