import { loadPortalSections, type PortalSections } from "@coding-club/content-render/sections";
import portalConfig from "../../portal.config.json";
import { resolveContentDir } from "@/lib/posts";

/** This vertical's CMS-managed sections (content/verticals/<vertical>/sections.json + their files). */
export function getSections(): PortalSections {
  return loadPortalSections(resolveContentDir(), portalConfig.verticalSlug);
}
