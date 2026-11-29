import type { MetadataRoute } from "next";
import { portalRobots } from "@coding-club/scrapbook-ui/portal-seo";
import portalConfig from "../../portal.config.json";

export default function robots(): MetadataRoute.Robots {
  return portalRobots(portalConfig.portalId);
}
