import type { MetadataRoute } from "next";
import { templatePortalRobots } from "@coding-club/scrapbook-ui/portal-seo";

// The template shares the Full Stack portal's id, so it must never be indexed. A real portal copied from it uses portalRobots(portalId).
export default function robots(): MetadataRoute.Robots {
  return templatePortalRobots();
}
