import type { MetadataRoute } from "next";
import { templatePortalSitemap } from "@coding-club/scrapbook-ui/portal-seo";

// Empty on purpose: see robots.ts. A real portal copied from this template uses portalSitemap(portalId, posts, trackSlugs).
export default function sitemap(): MetadataRoute.Sitemap {
  return templatePortalSitemap();
}
