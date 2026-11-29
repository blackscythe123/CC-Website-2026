import type { MetadataRoute } from "next";
import { portalSitemap } from "@coding-club/scrapbook-ui/portal-seo";
import portalConfig from "../../portal.config.json";
import { getPortalPosts } from "@/lib/posts";
import { getTracks } from "@/lib/tracks";

export default function sitemap(): MetadataRoute.Sitemap {
  return portalSitemap(portalConfig.portalId, getPortalPosts(), getTracks().map((t) => t.slug));
}
