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
  return out.map(unprotectCell);
}

/** A cell that a spreadsheet would run as a formula starts with one of these. */
const FORMULA_START = /^[=+\-@\t\r]/;

/** Undo the single quote csvCell puts in front of a formula-looking cell. */
export function unprotectCell(cell: string): string {
  return /^'[=+\-@\t\r]/.test(cell) ? cell.slice(1) : cell;
}

/**
 * Split text into CSV records. A line break inside "quotes" stays inside its record, so a quoted multi-line cell
 * round-trips. `line` is the 1-based line the record starts on. Empty records are dropped.
 */
export function splitRecords(text: string): { text: string; line: number }[] {
  const out: { text: string; line: number }[] = [];
  let cur = "";
  let q = false;
  let line = 1;
  let startLine = 1;
  const flush = () => {
    if (cur.trim()) out.push({ text: cur, line: startLine });
    cur = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') q = !q;
    if (!q && (c === "\n" || c === "\r")) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      line++;
      flush();
      startLine = line;
      continue;
    }
    if (q && c === "\n") line++;
    cur += c;
  }
  flush();
  return out;
}

/**
 * One CSV cell: quoted when it holds a comma, a quote or a line break. A cell a spreadsheet would run as a formula
 * (starts with = + - @ tab or CR) gets a single quote in front, except a plain number when `numeric` is set.
 */
export function csvCell(value: string, numeric = false): string {
  const isNumber = numeric && value.trim() !== "" && Number.isFinite(Number(value));
  const safe = FORMULA_START.test(value) && !isNumber ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const CSV_HEADER = "name,score,github,note";

/** The board's rows as CSV text with a header line (ends with a line break). */
export function entriesToCsv(entries: EntryRow[]): string {
  const lines = entries.map((e) => [e.name, e.scoreText, e.github, e.note].map((c, i) => csvCell(c.trim(), i === 1)).join(","));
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
  /** True when the line had a note column (even an empty one): an empty note then clears the old note. */
  noteGiven?: boolean;
}
export interface BadLine {
  line: number;
  text: string;
  reason: string;
}

const HEADER_WORDS = /^(name|names|player|participant|score|scores|points|pts|total|marks|rank)$/i;

/** True when a first line is a header row: it has no score, or its cells are column titles, not data. */
export function isHeaderRow(cells: string[]): boolean {
  const [name = "", score = ""] = cells;
  if (score === "") return true;
  return HEADER_WORDS.test(score) || HEADER_WORDS.test(name);
}

/** Lines of `name,score[,github][,note]`. A first line that is a header (column titles) is ignored; one that looks like data but has a bad score is reported. */
export function parseScoreLines(text: string): { rows: ScoreLine[]; bad: BadLine[] } {
  const rows: ScoreLine[] = [];
  const bad: BadLine[] = [];
  let seen = 0;
  for (const rec of splitRecords(text)) {
    const line = rec.text.trim();
    const first = seen++ === 0;
    const cells = splitCsv(line);
    const [name = "", score = "", github = "", note = ""] = cells;
    const isNum = score !== "" && Number.isFinite(Number(score));
    if (!isNum && first && isHeaderRow(cells)) continue;
    const shown = line.replace(/\s+/g, " ").slice(0, 80);
    if (!name) {
      bad.push({ line: rec.line, text: shown, reason: "no name" });
      continue;
    }
    if (!isNum) {
      bad.push({ line: rec.line, text: shown, reason: "the score isn't a number" });
      continue;
    }
    const gh = github.replace(/^@/, "");
    if (gh && !/^[A-Za-z0-9-]{1,39}$/.test(gh)) {
      bad.push({ line: rec.line, text: shown, reason: "the GitHub name isn't valid" });
      continue;
    }
    rows.push({ name, scoreText: String(Number(score)), github: gh, note, noteGiven: cells.length >= 4 });
  }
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
    // A login that matched nobody is a new person, unless the same name has no login yet; never take over someone else's login.
    if (at < 0) at = next.findIndex((e) => low(e.name) === low(r.name) && (!r.github || !e.github));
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
    if (r.note || r.noteGiven) e.note = r.note;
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
  // By score, equal scores keep their current order: that order decides who places higher (rankEntries).
  return [...entries].sort((a, b) => (by === "score" ? score(b) - score(a) : a.name.localeCompare(b.name) || score(b) - score(a)));
}

/** Names of people who share a score (groups of 2+, highest score first), so the editor can say who is tied. */
export function tiedNames(entries: Pick<EntryRow, "name" | "scoreText">[]): string[][] {
  const groups = new Map<number, string[]>();
  for (const e of entries) {
    if (e.scoreText.trim() === "" || !Number.isFinite(Number(e.scoreText))) continue;
    const n = Number(e.scoreText);
    groups.set(n, [...(groups.get(n) ?? []), e.name.trim() || "(no name)"]);
  }
  return [...groups.entries()].filter(([, names]) => names.length > 1).sort((x, y) => y[0] - x[0]).map(([, names]) => names);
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
