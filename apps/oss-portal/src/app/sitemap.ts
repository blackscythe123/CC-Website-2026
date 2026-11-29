
import type { MetadataRoute } from "next";
import { portalSitemap } from "@coding-club/scrapbook-ui/portal-seo";
import portalConfig from "../../portal.config.json";
import { getPortalPosts } from "@/lib/posts";
import { getTracks } from "@/lib/tracks";

export default function sitemap(): MetadataRoute.Sitemap {
  const existingPages = portalSitemap(
    portalConfig.portalId,
    getPortalPosts(),
    getTracks().map((track) => track.slug)
  );

  const newPages = ["about", "events", "resources"].map(
    (page) => ({
      url: `https://${portalConfig.domain}/${page}`,
    })
  );

  return [...existingPages, ...newPages];
}
