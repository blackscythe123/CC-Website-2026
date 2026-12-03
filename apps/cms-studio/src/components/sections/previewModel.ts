// Studio live preview (owner rule 2026-12-03): every section edit shows how it will look on the site before saving.
// The frame at /preview/section draws these models with the sites' own components from @coding-club/scrapbook-ui.
import { portalTabs, tabLabel } from "@coding-club/scrapbook-ui/sections-view";
import { homePages } from "@coding-club/scrapbook-ui/home-pages";
import { portalSectionsFrom, type PortalSections, type SectionItems } from "@coding-club/content-render/sections-data";
import { SECTION_TYPES, validateItem, validateJsonSection, type AboutConfig, type SectionType } from "@coding-club/content-schema/sections";
import { TYPE_FORMS, buildFrontmatter, type FormState } from "./sectionForms";

export const PREVIEW_PATH = "/preview/section";
export const PREVIEW_MESSAGE = "cc-section-preview";

export interface PreviewPerson {
  slug: string;
  name: string;
  role: string;
  photo?: string;
  github?: string;
}

export type PreviewModel =
  | { kind: "about"; scope: string; about: AboutConfig; aboutOn: boolean; title?: string }
  | { kind: "menu"; scope: string; items: string[] }
  | { kind: "section"; scope: string; type: SectionType; data: PortalSections; people?: PreviewPerson[]; team?: string; notes: string[] };

const KINDS = new Set(["about", "menu", "section"]);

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
  if (!d || d.type !== PREVIEW_MESSAGE || !d.model || !KINDS.has(d.model.kind)) return null;
  return d.model;
}

export interface PreviewItem {
  slug: string;
  frontmatter: Record<string, unknown>;
  body: string;
}

const PENDING_PICTURE = (scope: string) => `/uploads/sections/${scope}/pending.png`;

/**
 * The item being written, ready to preview: every required field still empty gets a visible stand-in ("[Title]",
 * today's date) so the item shows from the first keystroke, and `missing` names those fields for the note.
 */
export function draftForPreview(type: SectionType, form: FormState, slug: string, today: string): { item: PreviewItem; missing: string[] } {
  const def = TYPE_FORMS[type];
  const values = { ...form.values };
  const missing: string[] = [];
  const candidates = (kind: string, label: string, options?: { value: string }[]): string[] =>
    kind === "date" ? [today] : kind === "url" || kind === "image" ? ["https://example.org"] : kind === "number" ? ["1"] : kind === "select" ? [options?.[0]?.value ?? ""] : [`[${label}]`, today.slice(0, 4)];
  const errorsFor = (key: string, v: Record<string, string>) => {
    const r = validateItem(type, "preview", buildFrontmatter(type, { ...form, values: v, people: people() }), form.body);
    return r.ok ? [] : r.errors.filter((e) => e.startsWith(`${key} `));
  };
  const people = () => form.people.map((p, i) => ({ ...p, name: p.name.trim() || `[Person ${i + 1}]` }));
  for (const f of def?.fields ?? []) {
    if (!f.required || (values[f.key] ?? "").trim()) continue;
    missing.push(f.label);
    const options = candidates(f.kind, f.label, f.options);
    values[f.key] = options.find((c) => errorsFor(f.key, { ...values, [f.key]: c }).length === 0) ?? options[0];
  }
  if (def?.people && form.people.some((p) => !p.name.trim())) missing.push("Names");
  const fm = buildFrontmatter(type, { ...form, values, people: def?.people ? people() : form.people });
  return { item: { slug: slug || "new-item", frontmatter: fm, body: form.body }, missing };
}

/** Picks the parts of the schema's item that the site reads (validateItem fills defaults like order and featured). */
function checked(type: SectionType, scope: string, item: PreviewItem, pictures: Record<string, string> = {}): { item: Record<string, unknown> | null; error?: string } {
  const fm: Record<string, unknown> = { ...item.frontmatter };
  // A picture picked from the computer has no web address yet: check it as an upload, then show it from memory.
  for (const key of Object.keys(pictures)) {
    const person = /^people\.(\d)\.photo$/.exec(key);
    if (person && Array.isArray(fm.people)) fm.people = fm.people.map((p: Record<string, unknown>, i: number) => (i === Number(person[1]) ? { ...p, photo: PENDING_PICTURE(scope) } : p));
    else if (!person) fm[key] = PENDING_PICTURE(scope);
  }
  const r = validateItem(type, item.slug, fm, item.body);
  if (!r.ok || !r.item) return { item: null, error: r.errors.find((e) => !e.startsWith("File name")) ?? r.errors[0] };
  const out = { ...(r.item as Record<string, unknown>) };
  for (const [key, url] of Object.entries(pictures)) {
    const person = /^people\.(\d)\.photo$/.exec(key);
    if (person && Array.isArray(out.people)) out.people = out.people.map((p: Record<string, unknown>, i: number) => (i === Number(person[1]) ? { ...p, photo: url } : p));
    else if (!person) out[key] = url;
  }
  return { item: out };
}

const ITEM_KEYS: Partial<Record<SectionType, keyof SectionItems>> = {
  events: "events",
  projects: "projects",
  "hall-of-fame": "hall-of-fame",
  resources: "resources",
  "hackathon-calendar": "hackathon-calendar",
  "senior-tapes": "senior-tapes",
  "find-people": "find-people",
};

/**
 * One section as the site would draw it: the published and staged items, with the item being edited in its place
 * (or added), ordered by the site's own rules (portalSectionsFrom). A section that is switched off is still drawn,
 * with a note saying the site does not show it yet.
 */
export function sectionPreview(opts: {
  scope: string;
  type: SectionType;
  sections?: { type: string; title?: string; heading?: string }[];
  items?: PreviewItem[];
  draft?: { item: PreviewItem; missing?: string[]; pictures?: Record<string, string> };
  json?: unknown;
  team?: string;
}): PreviewModel {
  const { scope, type } = opts;
  const notes: string[] = [];
  const row = opts.sections?.find((s) => s.type === type);
  if (opts.sections && !row) notes.push("This section is switched off, so the site does not show it yet.");
  const config = [{ type, ...(row?.title ? { title: row.title } : {}), ...(row && "heading" in row && row.heading ? { heading: row.heading } : {}) }] as PortalSections["sections"];
  if (SECTION_TYPES[type]?.kind !== "items") {
    const r = validateJsonSection(type, opts.json);
    if (!r.ok) notes.push(`It can't be shown yet: ${r.errors[0]}`);
    const json = r.ok ? r.data : null;
    const data = portalSectionsFrom(config, {}, {
      leaderboard: type === "leaderboard" ? (json as never) : null,
      roadmap: type === "roadmap" ? (json as never) : null,
      questions: type === "q-and-a" ? (json as never) : null,
      about: type === "about" ? (json as never) : null,
    });
    return { kind: "section", scope, type, data, notes };
  }
  const draftSlug = opts.draft?.item.slug;
  const list: Record<string, unknown>[] = [];
  for (const item of opts.items ?? []) {
    if (item.slug === draftSlug) continue;
    const c = checked(type, scope, item);
    if (c.item) list.push(c.item);
  }
  if (opts.draft) {
    if (opts.draft.missing?.length) notes.push(`Still to fill in: ${opts.draft.missing.join(", ")}. The preview shows a stand-in for now.`);
    const c = checked(type, scope, opts.draft.item, opts.draft.pictures);
    if (!c.item) notes.push(`Your item can't be shown yet: ${c.error}`);
    else {
      list.push(c.item);
      if (type === "hall-of-fame" && c.item.featured !== true) notes.push("This entry is not featured, so the hall does not show it. Tick “Feature in the hall” to show it.");
    }
  }
  if (type === "people") {
    const people = (list as unknown as PreviewPerson[]).sort((a, b) => ((a as never as { order: number }).order ?? 0) - ((b as never as { order: number }).order ?? 0) || a.name.localeCompare(b.name));
    return { kind: "section", scope, type, data: portalSectionsFrom([], {}), people, team: opts.team, notes };
  }
  const key = ITEM_KEYS[type];
  const data = portalSectionsFrom(config, key ? ({ [key]: list } as SectionItems) : {});
  return { kind: "section", scope, type, data, notes };
}
