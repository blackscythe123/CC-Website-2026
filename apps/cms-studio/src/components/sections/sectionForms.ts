import type { SectionType } from "@coding-club/content-schema/sections";
import { friendlyDateRange, friendlyTime, siteName } from "@/lib/friendly";

export type FieldKind = "text" | "textarea" | "date" | "time" | "select" | "url" | "list" | "image" | "number" | "boolean";

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  max?: number;
  min?: number;
  step?: number | "any";
  options?: { value: string; label: string }[];
  hint?: string;
  placeholder?: string;
  /** Image fields the Studio can upload a file for (the API accepts Event posters, People photos and Hall of Fame portraits). */
  upload?: "poster" | "photo";
  /** Kept in the form data (so an existing value survives editing) but not shown as an input. */
  hidden?: boolean;
  /** Value a new (or older, unset) item starts with. */
  defaultValue?: string;
}

export interface TypeForm {
  fields: FieldDef[];
  /** Label for the long-text body, or null when the type has none. */
  bodyLabel: string | null;
  /** The field used as a display title in lists. */
  titleKey: string;
  /** Hall of fame has a repeatable list of people. */
  people?: boolean;
  noun: string;
}

const opts = (...values: string[]) => values.map((v) => ({ value: v, label: v.charAt(0).toUpperCase() + v.slice(1) }));

export const TYPE_FORMS: Partial<Record<SectionType, TypeForm>> = {
  events: {
    noun: "event",
    titleKey: "title",
    bodyLabel: "Full description",
    fields: [
      { key: "title", label: "Title", kind: "text", required: true, max: 120 },
      { key: "date", label: "Date", kind: "date", required: true },
      { key: "endDate", label: "End date", kind: "date", hint: "Only for events that run over several days." },
      { key: "time", label: "Start time", kind: "time", hint: "24-hour time, like 17:30." },
      { key: "venue", label: "Venue", kind: "text", required: true, max: 120 },
      { key: "kind", label: "Kind of event", kind: "select", required: true, options: opts("workshop", "talk", "design", "hackathon", "competition", "community") },
      { key: "summary", label: "Short summary", kind: "textarea", required: true, max: 240 },
      { key: "registrationUrl", label: "Registration link", kind: "url", placeholder: "https://" },
      { key: "poster", label: "Poster", kind: "image", upload: "poster", hint: "Upload a JPG, PNG, WebP or GIF up to 3 MB, or paste an https link to one." },
    ],
  },
  projects: {
    noun: "project",
    titleKey: "title",
    bodyLabel: "More details",
    fields: [
      { key: "title", label: "Title", kind: "text", required: true, max: 80 },
      { key: "tagline", label: "Tagline", kind: "text", required: true, max: 90 },
      { key: "summary", label: "Summary", kind: "textarea", required: true, max: 300 },
      { key: "features", label: "Features", kind: "list", max: 90, hint: "One per line, up to 8." },
      { key: "stack", label: "Tech used", kind: "list", max: 40, hint: "One per line, up to 12." },
      { key: "note", label: "Small note", kind: "text", max: 60 },
      { key: "url", label: "Project link", kind: "url", placeholder: "https://" },
      { key: "status", label: "Status", kind: "select", required: true, options: opts("active", "completed") },
      { key: "mainSite", label: "Also show on the main site (ssncc.in)", kind: "boolean", defaultValue: "true", hint: "Untick to show this project only on your own site. The Club’s own projects always show on the main site." },
    ],
  },
  "hall-of-fame": {
    noun: "achievement",
    titleKey: "team",
    people: true,
    bodyLabel: "Achievement story",
    fields: [
      { key: "team", label: "Team name (leave blank for an individual)", kind: "text", max: 80 },
      { key: "result", label: "Achievement / result", kind: "text", required: true, max: 40 },
      { key: "event", label: "Hackathon / event", kind: "text", required: true, max: 80 },
      { key: "year", label: "Year", kind: "text", required: true, placeholder: "2026" },
      { key: "summary", label: "Short achievement summary", kind: "textarea", required: true, max: 300 },
      { key: "featured", label: "Feature in the hall", kind: "boolean", hint: "OSS features one person; other portals feature at most three people across the collection. A team uses one place per person. Unfeatured entries remain in the archive." },
      { key: "order", label: "Order on the page", kind: "number", hidden: true },
    ],
  },
  "hackathon-calendar": {noun:"hackathon",titleKey:"title",bodyLabel:null,fields:[
   {key:"title",label:"Hackathon name",kind:"text",required:true,max:120},
   {key:"date",label:"Hackathon start date",kind:"date",required:true,hint:"The day the hackathon takes place, not its registration deadline."},
   {key:"endDate",label:"Hackathon end date (optional)",kind:"date",hint:"Leave blank for a one-day event. Multi-day hackathons appear on every day from start to end."},
   {key:"registrationStartDate",label:"Registration opens (optional)",kind:"date"},
   {key:"registrationDeadline",label:"Registration deadline (optional)",kind:"date",hint:"Shown separately from the actual hackathon dates."},
   {key:"duration",label:"Hackathon duration (optional)",kind:"number",min:0,step:"any",placeholder:"24",hint:"Enter a positive number and choose hours or days. Leave both fields blank if unknown."},
   {key:"durationUnit",label:"Duration unit (optional)",kind:"select",options:opts("hours","days")},
   {key:"organiser",label:"Organiser / platform",kind:"text",required:true,max:100},
   {key:"url",label:"Registration / organiser link",kind:"url",required:true},
   {key:"description",label:"Short description (optional)",kind:"textarea",max:300},
  ]},
  "senior-tapes": {noun:"tape",titleKey:"title",bodyLabel:null,fields:[
   {key:"title",label:"Title",kind:"text",required:true,max:100},
   {key:"description",label:"Description",kind:"textarea",required:true,max:240},
   {key:"url",label:"Interview / preparation link",kind:"url",required:true},
   {key:"source",label:"Speaker / source",kind:"text",required:true,max:60},
   {key:"thumbnail",label:"Thumbnail",kind:"image",hint:"Paste an https link to a picture."},
   {key:"type",label:"Format",kind:"select",required:true,options:opts("video","article")},
   { key: "order", label: "Order on the page", kind: "number", hidden: true },
  ]},
  "find-people": {noun:"teammate link",titleKey:"title",bodyLabel:null,fields:[
   {key:"title",label:"Invitation headline",kind:"text",required:true,max:120},
   {key:"description",label:"Invitation text",kind:"textarea",required:true,max:300},
   {key:"url",label:"Find teammates website",kind:"url",required:true},
   {key:"buttonLabel",label:"Button label",kind:"text",required:true,max:60},
   { key: "order", label: "Order on the page", kind: "number", hidden: true },
  ]},
  resources: {
    noun: "resource",
    titleKey: "title",
    bodyLabel: null,
    fields: [
      { key: "title", label: "Title", kind: "text", required: true, max: 100 },
      { key: "url", label: "Link", kind: "url", required: true, placeholder: "https://" },
      { key: "thumbnail", label: "Thumbnail", kind: "image", hint: "Paste an https link to a picture." },
      { key: "description", label: "Description", kind: "textarea", required: true, max: 240 },
      { key: "type", label: "Type", kind: "select", required: true, options: opts("article", "video") },
      { key: "level", label: "Level", kind: "select", options: opts("beginner", "intermediate", "advanced") },
      { key: "source", label: "Where it is from", kind: "text", required: true, max: 60, placeholder: "MDN, YouTube..." },
    ],
  },
  people: {
    noun: "person",
    titleKey: "name",
    bodyLabel: null,
    fields: [
      { key: "name", label: "Name", kind: "text", required: true, max: 60 },
      { key: "role", label: "Role", kind: "text", required: true, max: 60 },
      { key: "github", label: "GitHub username", kind: "text" },
      { key: "photo", label: "Photo", kind: "image", upload: "photo", hint: "Upload a JPG, PNG, WebP or GIF up to 3 MB, or paste an https link to one." },
      { key: "order", label: "Order on the page", kind: "number", hidden: true },
    ],
  },
};

export const SCOPE_NAMES: Record<string, string> = {
  club: "Club",
  "ai-ml": "AI / ML",
  "ar-vr-game-dev": "AR / VR",
  "competitive-programming": "CP",
  cybersecurity: "Cybersecurity",
  ssnhacks: "SSN Hacks",
  "design-ui-ux": "Design",
  "full-stack": "Full Stack",
  "open-source": "Open Source",
};
export const scopeName = (s: string) => SCOPE_NAMES[s] ?? s;

export const TEAM_NAMES: Record<string, string> = { "office-bearers": "Office Bearers", pr: "PR" };
export const teamName = (t: string) => TEAM_NAMES[t] ?? scopeName(t);

export function slugify(s: string, max = 60): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "");
}

export interface FormState {
  values: Record<string, string>;
  people: { name: string; photo: string }[];
  body: string;
}

export function emptyForm(type: SectionType): FormState {
  const form = TYPE_FORMS[type];
  const values: Record<string, string> = {};
  for (const f of form?.fields ?? []) values[f.key] = f.defaultValue ?? (f.kind === "select" && f.required ? f.options![0].value : "");
  return { values, people: form?.people ? [{ name: "", photo: "" }] : [], body: "" };
}

export function formFromItem(type: SectionType, fm: Record<string, unknown>, body: string): FormState {
  const base = emptyForm(type);
  for (const f of TYPE_FORMS[type]?.fields ?? []) {
    const v = fm[f.key];
    if (v === undefined || v === null) continue;
    base.values[f.key] = Array.isArray(v) ? v.join("\n") : f.kind === "date" ? String(v).slice(0, 10) : String(v);
  }
  if (Array.isArray(fm.people)) {
    base.people = (fm.people as { name?: string; photo?: string }[]).map((p) => ({ name: p.name ?? "", photo: p.photo ?? "" }));
  }
  base.body = body || "";
  return base;
}

/** Turns the form into frontmatter. Empty optional fields are left out. */
export function buildFrontmatter(type: SectionType, form: FormState): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const def = TYPE_FORMS[type];
  for (const f of def?.fields ?? []) {
    const raw = form.values[f.key] ?? "";
    if (f.kind === "list") {
      out[f.key] = raw
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
    } else if (f.kind === "boolean") {
      out[f.key] = raw === "true";
    } else if (f.kind === "number") {
      if (raw.trim() !== "") out[f.key] = Number(raw);
    } else if (raw.trim() !== "") {
      out[f.key] = raw.trim();
    }
  }
  if (def?.people) {
    out.people = form.people
      .map((p) => (p.photo.trim() ? { name: p.name.trim(), photo: p.photo.trim() } : { name: p.name.trim() }));
  }
  return out;
}

export function itemTitle(type: SectionType, fm: Record<string, unknown>, slug: string): string {
  const def = TYPE_FORMS[type];
  const main = type === "hall-of-fame" ? String(fm.team || (Array.isArray(fm.people) ? fm.people.map((p: {name?:string}) => p.name).filter(Boolean).join(" · ") : "") || slug) : String(fm[def?.titleKey ?? "title"] ?? slug);
  if (type === "hall-of-fame") return `${main}${fm.result ? ` (${String(fm.result)})` : ""}`;
  if (type === "people" && fm.role) return `${main}, ${String(fm.role)}`;
  return main;
}

/** A readable second line for every item in the Sections lists. Never a slug, ISO date or file path. */
export function itemSubtitle(type: SectionType, fm: Record<string, unknown>): string {
  const join = (parts: unknown[]) => parts.filter((p) => p !== undefined && p !== null && String(p).trim()).map(String).join(" · ");
  const kind = (t: unknown) => (t === "video" ? "Video" : t === "article" ? "Article" : "");
  if (type === "events") return join([friendlyDateRange(fm.date, fm.endDate), fm.time ? friendlyTime(fm.time) : "", fm.venue]);
  if (type === "hackathon-calendar") return join([friendlyDateRange(fm.date, fm.endDate), fm.organiser]);
  if (type === "projects") return String(fm.tagline ?? "");
  if (type === "hall-of-fame") return join([fm.event, fm.year, fm.featured === true ? "Featured" : ""]);
  if (type === "resources" || type === "senior-tapes") return join([fm.source, kind(fm.type)]);
  if (type === "find-people") return join([fm.buttonLabel, siteName(fm.url)]);
  if (type === "people") return fm.github ? `GitHub: @${String(fm.github)}` : "";
  return "";
}


/** Keep queued portraits attached to their people when a preceding row is removed. */
export function removePersonPortrait<T>(pending: Record<string,T>, index: number): Record<string,T> {
  return Object.fromEntries(Object.entries(pending).flatMap(([key,value])=>{
    const person = /^people\.([0-7])\.photo$/.exec(key);
    if(!person) return [[key,value]];
    const position = Number(person[1]);
    return position === index ? [] : [[`people.${position > index ? position-1 : position}.photo`,value]];
  }));
}
