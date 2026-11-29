// Pure helpers for the leaderboard screen: CSV in and out, "update scores by name", next period, sorting.
// No React, so they are tested directly (leaderboardTools.test.ts). Each rule here is an owner-visible promise.

export interface EntryRow {
  id: string;
  name: string;
  scoreText: string;
  github: string;
  note: string;
}
export interface BoardRow {
  id: string;
  title: string;
  period: string;
  unit: string;
  status: "active" | "archived";
  entries: EntryRow[];
}

export const MAX_BOARDS = 12;
export const MAX_ENTRIES = 200;

/** A kebab-case id that is not in `taken` (adds it to `taken`). */
export function uniqueId(base: string, taken: Set<string>): string {
  const root = base || "item";
  let id = root.slice(0, 40);
  let n = 2;
  while (taken.has(id)) id = `${root.slice(0, 36)}-${n++}`;
  taken.add(id);
  return id;
}

/** Split one CSV line, with simple "quoted, values" support ("" is a quote inside quotes). Tabs split too when there is no comma. */
export function splitCsv(rawLine: string): string[] {
  const line = rawLine.includes("\t") && !rawLine.includes(",") ? rawLine.replace(/\t/g, ",") : rawLine;
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

/** One CSV cell: quoted when it holds a comma, a quote or a line break. */
export function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export const CSV_HEADER = "name,score,github,note";

/** The board's rows as CSV text with a header line (ends with a line break). */
export function entriesToCsv(entries: EntryRow[]): string {
  const lines = entries.map((e) => [e.name, e.scoreText, e.github, e.note].map((c) => csvCell(c.trim())).join(","));
  return `${[CSV_HEADER, ...lines].join("\n")}\n`;
}

/** A starting file people can fill in. */
export const CSV_TEMPLATE = `${CSV_HEADER}\nAsha,120,asha-dev,Fastest solver\nRavi,95,,\n`;

/** A file name that is safe on every system, from a board title. */
export function csvFileName(title: string, suffix = ""): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "leaderboard"}${suffix}.csv`;
}

export interface ScoreLine {
  name: string;
  scoreText: string;
  github: string;
  note: string;
}
export interface BadLine {
  line: number;
  text: string;
  reason: string;
}

/** Lines of `name,score[,github][,note]`. A first line whose score is not a number is a header and is ignored. */
export function parseScoreLines(text: string): { rows: ScoreLine[]; bad: BadLine[] } {
  const rows: ScoreLine[] = [];
  const bad: BadLine[] = [];
  let seen = 0;
  text.split(/\r?\n/).forEach((raw, n) => {
    const line = raw.trim();
    if (!line) return;
    const first = seen++ === 0;
    const [name = "", score = "", github = "", note = ""] = splitCsv(line);
    const isNum = score !== "" && Number.isFinite(Number(score));
    if (!isNum && first) return; // header row
    if (!name) return void bad.push({ line: n + 1, text: line.slice(0, 80), reason: "no name" });
    if (!isNum) return void bad.push({ line: n + 1, text: line.slice(0, 80), reason: "the score isn't a number" });
    const gh = github.replace(/^@/, "");
    if (gh && !/^[A-Za-z0-9-]{1,39}$/.test(gh)) return void bad.push({ line: n + 1, text: line.slice(0, 80), reason: "the GitHub name isn't valid" });
    rows.push({ name, scoreText: String(Number(score)), github: gh, note });
  });
  return { rows, bad };
}

export interface MergeDiff {
  updated: { name: string; from: string; to: string }[];
  added: { name: string; score: string }[];
  unchanged: string[];
  /** Rows of the board the paste didn't mention (left as they are). */
  untouched: number;
  /** Rows that were not added because the board is full. */
  overflow: number;
}

const low = (s: string) => s.trim().toLowerCase();

/**
 * "Update scores by name": each pasted row updates the existing entry with the same GitHub name (any letter case),
 * else the same name, else it is added. Entries the paste does not mention stay exactly as they are.
 * The same person twice in one paste counts once (the later row wins).
 */
export function mergeScores(entries: EntryRow[], rows: ScoreLine[], max = MAX_ENTRIES): { entries: EntryRow[]; diff: MergeDiff } {
  const next = entries.map((e) => ({ ...e }));
  const mentioned = new Set<number>();
  const changedFrom = new Map<number, string>();
  const addedIdx = new Set<number>();
  let overflow = 0;

  for (const r of rows) {
    let at = -1;
    if (r.github) at = next.findIndex((e) => e.github && low(e.github) === low(r.github));
    if (at < 0) at = next.findIndex((e) => low(e.name) === low(r.name));
    if (at < 0) {
      if (next.length >= max) {
        overflow++;
        continue;
      }
      next.push({ id: "", name: r.name, scoreText: r.scoreText, github: r.github, note: r.note });
      addedIdx.add(next.length - 1);
      mentioned.add(next.length - 1);
      continue;
    }
    mentioned.add(at);
    const e = next[at];
    if (!changedFrom.has(at) && !addedIdx.has(at)) changedFrom.set(at, `${e.scoreText}|${e.github}|${e.note}`);
    e.scoreText = r.scoreText;
    if (r.github) e.github = r.github;
    if (r.note) e.note = r.note;
    if (addedIdx.has(at)) e.name = e.name || r.name;
  }

  const diff: MergeDiff = { updated: [], added: [], unchanged: [], untouched: 0, overflow };
  next.forEach((e, i) => {
    if (addedIdx.has(i)) return void diff.added.push({ name: e.name, score: e.scoreText });
    if (!mentioned.has(i)) return void diff.untouched++;
    const was = changedFrom.get(i) ?? "";
    const [oldScore = ""] = was.split("|");
    if (was === `${e.scoreText}|${e.github}|${e.note}`) return void diff.unchanged.push(e.name);
    diff.updated.push({ name: e.name, from: oldScore, to: e.scoreText });
  });
  return { entries: next, diff };
}

/** One plain sentence for the preview: "2 updated, 1 added, 3 unchanged". */
export function diffSummary(d: MergeDiff): string {
  const parts = [
    d.updated.length ? `${d.updated.length} updated` : "",
    d.added.length ? `${d.added.length} added` : "",
    d.unchanged.length ? `${d.unchanged.length} unchanged` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "Nothing to change";
}

/** True when applying the merge would change the board. */
export function mergeChangesAnything(d: MergeDiff): boolean {
  return d.updated.length > 0 || d.added.length > 0;
}

/** "Fall 2026" becomes "Fall 2027"; anything without a year is left for the person to type. */
export function suggestNextPeriod(period: string): string {
  return /\b(19|20)\d{2}\b/.test(period) ? period.replace(/\b((?:19|20)\d{2})\b/, (y) => String(Number(y) + 1)) : "";
}

export interface NextPeriodOptions {
  title: string;
  period: string;
  keepScores: boolean;
}

/**
 * Start the next period from board number `index`: a copy with a new id, the new title and period and, unless
 * scores are kept, every score at 0; the old board is archived. Returns null when there is no room for one more board.
 */
export function startNextPeriod<B extends BoardRow>(boards: B[], index: number, opts: NextPeriodOptions): B[] | null {
  const old = boards[index];
  if (!old || boards.length >= MAX_BOARDS) return null;
  const taken = new Set(boards.map((b) => b.id).filter(Boolean));
  const title = opts.title.trim() || old.title.trim();
  const id = uniqueId(slugForBoard(`${title}-${opts.period}`), taken);
  const copy: B = {
    ...old,
    id,
    title,
    period: opts.period.trim(),
    status: "active",
    entries: old.entries.map((e) => ({ ...e, scoreText: opts.keepScores ? e.scoreText : "0" })),
  };
  return [...boards.slice(0, index), { ...old, status: "archived" }, copy, ...boards.slice(index + 1)];
}

function slugForBoard(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

/** Rows by score (highest first, ties by name) or by name. Returns a new list; ids stay with their rows. */
export function sortEntries(entries: EntryRow[], by: "score" | "name"): EntryRow[] {
  const score = (e: EntryRow) => (Number.isFinite(Number(e.scoreText)) && e.scoreText.trim() !== "" ? Number(e.scoreText) : Number.NEGATIVE_INFINITY);
  return [...entries].sort((a, b) => (by === "score" ? score(b) - score(a) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name) || score(b) - score(a)));
}

/** Move the row at `from` so it ends up at position `to` (both 0-based; `to` is clamped to the list). */
export function moveEntry<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length) return list;
  const target = Math.max(0, Math.min(list.length - 1, to));
  if (target === from) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}

/** Browser only: offer `text` as a file download. */
export function downloadText(filename: string, text: string, mime = "text/csv;charset=utf-8"): void {
  if (typeof document === "undefined") return;
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
