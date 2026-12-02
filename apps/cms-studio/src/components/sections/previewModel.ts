// Studio live preview (owner request 2026-12-03): show how a section edit looks on the site before saving.
// The frame at /preview/section draws these models with the sites' own components from @coding-club/scrapbook-ui.
import { portalTabs, tabLabel } from "@coding-club/scrapbook-ui/sections-view";
import { homePages } from "@coding-club/scrapbook-ui/home-pages";
import type { AboutConfig } from "@coding-club/content-schema/sections";

export const PREVIEW_PATH = "/preview/section";
export const PREVIEW_MESSAGE = "cc-section-preview";

export type PreviewModel =
  | { kind: "about"; scope: string; about: AboutConfig; aboutOn: boolean; title?: string }
  | { kind: "menu"; scope: string; items: string[] };

/** About: the card tagline (always shown on a vertical) and the About block (only while switched on). */
export function aboutPreview(scope: string, about: AboutConfig, sections?: { type: string; title?: string }[]): PreviewModel {
  const row = sections?.find((s) => s.type === "about");
  return { kind: "about", scope, about, aboutOn: !!row, ...(row?.title ? { title: row.title } : {}) };
}

/** The site's menu in order, named exactly as the site names it (the portal's own tab rules). */
export function menuPreview(scope: string, sections: { type: string; title?: string }[], customTypes: string[] = []): PreviewModel {
  // The main site keeps its own fixed menu; the Club's switches only hide or add entries (the site's own rule).
  if (scope === "club") return { kind: "menu", scope, items: homePages({ clubSections: sections.map((s) => s.type) }).map(([, label]) => label) };
  return { kind: "menu", scope, items: portalTabs(scope, sections, customTypes).map((t) => tabLabel(t, sections)) };
}

/** Only accept a model from the Studio page itself (same origin), never from anything else that can post to the frame. */
export function readPreviewMessage(e: { origin: string; data: unknown }, ownOrigin: string): PreviewModel | null {
  if (e.origin !== ownOrigin) return null;
  const d = e.data as { type?: string; model?: PreviewModel } | null;
  if (!d || d.type !== PREVIEW_MESSAGE || !d.model || (d.model.kind !== "about" && d.model.kind !== "menu")) return null;
  return d.model;
}
