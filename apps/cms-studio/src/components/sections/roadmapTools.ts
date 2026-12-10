// Roadmap helpers: paste 5 stops from lines, and turn another vertical's roadmap.json into editor stops.
// Pure; see roadmapTools.test.ts.
import { ROADMAP_STOPS, validateJsonSection, type Roadmap, type RoadmapStop } from "@coding-club/content-schema/sections";

export const STOP_LIMITS = { title: 60, summary: 300, practice: 300, prerequisites: 160 } as const;

export const blankStop = (): RoadmapStop => ({ title: "", summary: "", practice: "", prerequisites: "" });

export interface StopLinesResult {
  /** Always exactly 5 stops: the lines that were found, then blanks. */
  stops: RoadmapStop[];
  found: number;
  /** Non-empty lines after the fifth (not used). */
  extra: number;
  problems: { line: number; reason: string }[];
}

const FIELD_NAMES: { key: keyof typeof STOP_LIMITS; label: string }[] = [
  { key: "title", label: "title" },
  { key: "summary", label: "what you learn" },
  { key: "practice", label: "what to practise" },
  { key: "prerequisites", label: "needs first" },
];

/**
 * One stop per line: `Title | What you learn | What to practise | Needs first` (the last three are optional;
 * a tab works like the bar). Fields that are too long are listed, not cut. Never silently drops a line:
 * lines past the fifth are counted in `extra`.
 */
export function parseStopLines(text: string): StopLinesResult {
  const lines = text
    .split(/\r?\n/)
    .map((raw, i) => ({ raw: raw.trim(), n: i + 1 }))
    .filter((l) => l.raw);
  const problems: StopLinesResult["problems"] = [];
  const stops: RoadmapStop[] = [];
  for (const { raw, n } of lines.slice(0, ROADMAP_STOPS)) {
    const parts = raw.split(raw.includes("|") ? "|" : "\t").map((p) => p.trim());
    const stop: RoadmapStop = { ...blankStop(), title: parts[0] ?? "", summary: parts[1] ?? "", practice: parts[2] ?? "", prerequisites: parts[3] ?? "" };
    if (!stop.title) problems.push({ line: n, reason: "no title" });
    for (const f of FIELD_NAMES) {
      const len = stop[f.key].length;
      if (len > STOP_LIMITS[f.key as keyof typeof STOP_LIMITS]) problems.push({ line: n, reason: `${f.label} is ${len - STOP_LIMITS[f.key as keyof typeof STOP_LIMITS]} characters too long` });
    }
    stops.push(stop);
  }
  const found = stops.length;
  while (stops.length < ROADMAP_STOPS) stops.push(blankStop());
  return { stops, found, extra: Math.max(0, lines.length - ROADMAP_STOPS), problems };
}

/** The sentence under the paste box. */
export function stopLinesSummary(r: StopLinesResult): string {
  if (r.found === 0) return "Nothing to import yet.";
  const parts = [`Found ${r.found} stop${r.found === 1 ? "" : "s"}`];
  if (r.found < ROADMAP_STOPS) parts.push(`${ROADMAP_STOPS - r.found} will be left empty`);
  if (r.extra) parts.push(`${r.extra} extra line${r.extra === 1 ? "" : "s"} past stop ${ROADMAP_STOPS} will not be used`);
  return `${parts.join("; ")}.`;
}

export interface CopiedRoadmap {
  mode: Roadmap["mode"];
  name: string;
  stops: RoadmapStop[];
}

/** Another vertical's published roadmap as editor values, or a plain reason it can not be used. */
export function roadmapToCopy(data: unknown): { ok: true; roadmap: CopiedRoadmap } | { ok: false; reason: string } {
  if (!data) return { ok: false, reason: "That vertical has no published roadmap yet." };
  const r = validateJsonSection("roadmap", data);
  if (!r.ok || !r.data) return { ok: false, reason: "That vertical's roadmap isn't valid, so it can't be copied." };
  const d = r.data as Roadmap;
  return { ok: true, roadmap: { mode: d.mode, name: d.name, stops: d.stops.map((s) => ({ ...blankStop(), ...s })) } };
}
