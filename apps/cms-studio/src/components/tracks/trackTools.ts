// Bulk helpers for the track editor: paste many links, CSV in and out, move many resources at once,
// duplicate a topic. Pure (no React), tested in trackTools.test.ts. Every function returns a new value and
// never edits the one it was given.
import { isYouTubeUrl } from "@coding-club/content-schema/tracks";
import { csvCell, moveEntry, splitCsv } from "@/components/sections/leaderboardTools";
import { emptyItem, newKey, type EditItem, type EditSubtopic, type EditTopic, type EditTrack } from "@/lib/trackEditor";

export const TITLE_MAX = 120;
export const URL_MAX = 500;
export const SECTION_ITEMS_MAX = 100;

export interface BadLine {
  line: number;
  text: string;
  reason: string;
}

const URL_RE = /https?:\/\/\S+/i;

function trimLead(s: string): string {
  return s.replace(/^[\s|\-–—:,]+|[\s|\-–—:,]+$/g, "").trim();
}

/** A readable title made from a link when none was given: "youtube.com video dQw4w9WgXcQ", "leetcode.com two-sum". */
export function titleFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m)\./, "");
    if (isYouTubeUrl(url)) return u.pathname === "/playlist" ? "YouTube playlist" : "YouTube video";
    const last = u.pathname.split("/").filter(Boolean).pop() ?? "";
    const words = decodeURIComponent(last).replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[-_+]+/g, " ").trim();
    return words ? `${host}: ${words}` : host;
  } catch {
    return url;
  }
}

export interface ParsedLinks {
  items: EditItem[];
  bad: BadLine[];
  /** How many titles were made from the link because the line had none. */
  autoTitled: number;
}

/**
 * One resource per line: `Title | URL`, `Title - URL` or a bare URL. YouTube video and playlist links become
 * videos, everything else a link. Lines that can not be used are listed with the reason, never dropped.
 * `existingUrls` are links already in the track (a repeat is listed as skipped).
 */
export function parseResourceLines(text: string, existingUrls: Iterable<string> = []): ParsedLinks {
  const seen = new Set<string>([...existingUrls].map((u) => u.trim()));
  const items: EditItem[] = [];
  const bad: BadLine[] = [];
  let autoTitled = 0;
  text.split(/\r?\n/).forEach((raw, n) => {
    const line = raw.trim();
    if (!line) return;
    const fail = (reason: string) => void bad.push({ line: n + 1, text: line.slice(0, 80), reason });
    const m = URL_RE.exec(line);
    if (!m) return fail("no link found");
    const url = m[0].replace(/[),.;]+$/, "");
    const title = trimLead(line.slice(0, m.index) + " " + line.slice(m.index + m[0].length));
    if (!/^https:\/\//i.test(url)) return fail("the link must start with https://");
    if (url.length > URL_MAX) return fail("the link is too long");
    try {
      const u = new URL(url);
      if (u.username || u.password) return fail("the link can't contain a user name or password");
    } catch {
      return fail("the link isn't valid");
    }
    if (title.length > TITLE_MAX) return fail(`the title is ${title.length - TITLE_MAX} characters too long`);
    if (seen.has(url)) return fail("this link is already in the track or earlier in the list");
    seen.add(url);
    const type: EditItem["type"] = isYouTubeUrl(url) ? "video" : "link";
    const item = emptyItem(type);
    item.url = url;
    item.title = title || titleFromUrl(url);
    if (!title) autoTitled++;
    items.push(item);
  });
  return { items, bad, autoTitled };
}

/** The sentence under the paste box. */
export function linksSummary(r: ParsedLinks): string {
  if (!r.items.length && !r.bad.length) return "Nothing pasted yet.";
  const videos = r.items.filter((i) => i.type === "video").length;
  const parts = [`${r.items.length} resource${r.items.length === 1 ? "" : "s"} ready (${videos} video${videos === 1 ? "" : "s"}, ${r.items.length - videos} link${r.items.length - videos === 1 ? "" : "s"})`];
  if (r.autoTitled) parts.push(`${r.autoTitled} got a title made from the link, which you can edit`);
  if (r.bad.length) parts.push(`${r.bad.length} line${r.bad.length === 1 ? "" : "s"} can't be used`);
  return `${parts.join("; ")}.`;
}

// ---------- sections by key ----------

export interface SectionRef {
  key: string;
  label: string;
  topicIndex: number;
  /** -1 for a topic itself. */
  subIndex: number;
}

/** Every topic and subtopic, in reading order, with a plain label ("Arrays › Sliding window"). */
export function listSections(edit: EditTrack): SectionRef[] {
  return edit.topics.flatMap((t, ti) => [
    { key: t.key, label: t.title.trim() || `Topic ${ti + 1}`, topicIndex: ti, subIndex: -1 },
    ...t.subtopics.map((s, si) => ({ key: s.key, label: `${t.title.trim() || `Topic ${ti + 1}`} › ${s.title.trim() || `Subtopic ${si + 1}`}`, topicIndex: ti, subIndex: si })),
  ]);
}

function mapSection(edit: EditTrack, key: string, fn: (s: EditSubtopic) => EditSubtopic): EditTrack {
  return {
    ...edit,
    topics: edit.topics.map((t) => (t.key === key ? { ...t, ...fn(t) } : { ...t, subtopics: t.subtopics.map((s) => (s.key === key ? { ...s, ...fn(s) } : s)) })),
  };
}

/** Add resources to the end of a topic or subtopic. */
export function appendItems(edit: EditTrack, sectionKey: string, items: EditItem[]): EditTrack {
  return items.length ? mapSection(edit, sectionKey, (s) => ({ ...s, items: [...s.items, ...items] })) : edit;
}

/** All resources of the track with the key of the section they sit in. */
export function allItems(edit: EditTrack): { item: EditItem; sectionKey: string }[] {
  return edit.topics.flatMap((t) => [
    ...t.items.map((item) => ({ item, sectionKey: t.key })),
    ...t.subtopics.flatMap((s) => s.items.map((item) => ({ item, sectionKey: s.key }))),
  ]);
}

/**
 * Move the selected resources (by their row keys) into one topic or subtopic. They keep their ids (readers'
 * ticks survive) and their order in the track. `at` is the 0-based place among the target's resources once the
 * moved ones are out of it; leave it out to add them at the end.
 */
export function moveItemsTo(edit: EditTrack, itemKeys: string[], targetKey: string, at?: number): EditTrack {
  const picked = new Set(itemKeys);
  if (!picked.size || !listSections(edit).some((s) => s.key === targetKey)) return edit;
  const moving = allItems(edit)
    .filter((x) => picked.has(x.item.key))
    .map((x) => x.item);
  if (!moving.length) return edit;
  const without = (items: EditItem[]) => items.filter((i) => !picked.has(i.key));
  const stripped: EditTrack = {
    ...edit,
    topics: edit.topics.map((t) => ({ ...t, items: without(t.items), subtopics: t.subtopics.map((s) => ({ ...s, items: without(s.items) })) })),
  };
  return mapSection(stripped, targetKey, (s) => {
    const place = at === undefined ? s.items.length : Math.max(0, Math.min(s.items.length, at));
    return { ...s, items: [...s.items.slice(0, place), ...moving, ...s.items.slice(place)] };
  });
}

/** Move one resource of a list to a place in the same list (0-based, clamped). */
export function moveItemToPosition(items: EditItem[], from: number, to: number): EditItem[] {
  return moveEntry(items, from, to);
}

/** Toggle one key in a selection (a new list). */
export function toggleKey(keys: string[], key: string, on: boolean): string[] {
  const rest = keys.filter((k) => k !== key);
  return on ? [...rest, key] : rest;
}

/** Selected keys that still exist in the track (rows can be removed after they were ticked). */
export function pruneKeys(edit: EditTrack, keys: string[]): string[] {
  const live = new Set(allItems(edit).map((x) => x.item.key));
  return keys.filter((k) => live.has(k));
}

/** Keys of every topic that has something to fold (for "Collapse all"). */
export function allTopicKeys(edit: EditTrack): string[] {
  return edit.topics.map((t) => t.key);
}

// ---------- duplicate ----------

function copyItems(items: EditItem[]): EditItem[] {
  // No id: a new one is made when the track is saved, so a copy never shares ticks or comments with the original.
  return items.map((i) => ({ ...i, key: newKey(), id: undefined }));
}
function copyTitle(title: string): string {
  const base = title.trim() || "Untitled";
  const out = `${base} (copy)`;
  return out.length > TITLE_MAX ? `${base.slice(0, TITLE_MAX - 7)} (copy)` : out;
}

/** A copy of a topic (and its subtopics and resources) with new ids, right after the original. */
export function duplicateTopic(edit: EditTrack, topicKey: string): { edit: EditTrack; newKey: string } | null {
  const at = edit.topics.findIndex((t) => t.key === topicKey);
  if (at < 0) return null;
  const t = edit.topics[at];
  const copy: EditTopic = {
    ...t,
    key: newKey(),
    id: undefined,
    title: copyTitle(t.title),
    items: copyItems(t.items),
    subtopics: t.subtopics.map((s) => ({ ...s, key: newKey(), id: undefined, items: copyItems(s.items) })),
  };
  return { edit: { ...edit, topics: [...edit.topics.slice(0, at + 1), copy, ...edit.topics.slice(at + 1)] }, newKey: copy.key };
}

/** A copy of a subtopic (with its resources) with a new id, right after the original. */
export function duplicateSubtopic(edit: EditTrack, topicKey: string, subKey: string): { edit: EditTrack; newKey: string } | null {
  const ti = edit.topics.findIndex((t) => t.key === topicKey);
  if (ti < 0) return null;
  const si = edit.topics[ti].subtopics.findIndex((s) => s.key === subKey);
  if (si < 0) return null;
  const s = edit.topics[ti].subtopics[si];
  const copy: EditSubtopic = { ...s, key: newKey(), id: undefined, title: copyTitle(s.title), items: copyItems(s.items) };
  const subtopics = [...edit.topics[ti].subtopics.slice(0, si + 1), copy, ...edit.topics[ti].subtopics.slice(si + 1)];
  return { edit: { ...edit, topics: edit.topics.map((t, i) => (i === ti ? { ...t, subtopics } : t)) }, newKey: copy.key };
}

// ---------- CSV ----------

export const TRACK_CSV_HEADER = "topic,subtopic,type,title,url,difficulty,description";
export const TRACK_CSV_TEMPLATE = `${TRACK_CSV_HEADER}\nArrays,,link,Two Sum,https://leetcode.com/problems/two-sum/,easy,Start here\nArrays,Sliding window,video,Sliding window in 10 minutes,https://www.youtube.com/watch?v=dQw4w9WgXcQ,,\n`;

const oneLine = (s: string) => s.replace(/\s*[\r\n]+\s*/g, " ").trim();

/** Every resource of the track as CSV (topic and subtopic by title). Line breaks in descriptions become spaces. */
export function trackToCsv(edit: EditTrack): string {
  const row = (t: EditTopic, s: EditSubtopic | null, i: EditItem) =>
    [t.title, s?.title ?? "", i.type, i.title, i.url, i.type === "link" ? i.difficulty : "", i.description].map((c) => csvCell(oneLine(c))).join(",");
  const lines = edit.topics.flatMap((t) => [...t.items.map((i) => row(t, null, i)), ...t.subtopics.flatMap((s) => s.items.map((i) => row(t, s, i)))]);
  return `${[TRACK_CSV_HEADER, ...lines].join("\n")}\n`;
}

export interface CsvImport {
  edit: EditTrack;
  added: number;
  /** Topics or subtopics that did not exist and were created by name. */
  created: string[];
  bad: BadLine[];
}

const low = (s: string) => s.trim().toLowerCase();

/**
 * Add the CSV's resources to the track: rows go to the topic (and subtopic) with that title, which is created
 * when it doesn't exist. Existing resources are never changed or removed. Bad rows are listed.
 */
export function importTrackCsv(edit: EditTrack, text: string): CsvImport {
  const bad: BadLine[] = [];
  const created: string[] = [];
  let next = edit;
  let added = 0;
  const seenUrls = new Set(allItems(edit).map((x) => x.item.url.trim()));
  let first = true;
  text.split(/\r?\n/).forEach((raw, n) => {
    const line = raw.trim();
    if (!line) return;
    const cells = splitCsv(line);
    if (first) {
      first = false;
      if (low(cells[0]) === "topic" && cells.some((c) => low(c) === "url")) return; // header row
    }
    const [topicName = "", subName = "", typeRaw = "", title = "", url = "", difficultyRaw = "", description = ""] = cells;
    const fail = (reason: string) => void bad.push({ line: n + 1, text: line.slice(0, 80), reason });
    if (!topicName) return fail("no topic");
    if (!title) return fail("no title");
    if (title.length > TITLE_MAX) return fail("the title is too long");
    if (description.length > 500) return fail("the description is longer than 500 characters");
    if (!/^https:\/\//i.test(url) || url.length > URL_MAX) return fail("the link must be a full https:// link");
    try {
      const u = new URL(url);
      if (u.username || u.password) return fail("the link can't contain a user name or password");
    } catch {
      return fail("the link isn't valid");
    }
    const type = low(typeRaw);
    if (type && type !== "link" && type !== "video") return fail('the type must be "link" or "video"');
    const kind: EditItem["type"] = type === "video" || (!type && isYouTubeUrl(url)) ? "video" : "link";
    if (kind === "video" && !isYouTubeUrl(url)) return fail("a video needs a YouTube video or playlist link");
    const diff = low(difficultyRaw);
    if (diff && !["easy", "medium", "hard"].includes(diff)) return fail("the difficulty must be easy, medium or hard");
    if (seenUrls.has(url)) return fail("this link is already in the track or earlier in the file");
    seenUrls.add(url);

    let topic = next.topics.find((t) => low(t.title) === low(topicName));
    if (!topic) {
      const fresh: EditTopic = { key: newKey(), title: topicName, description: "", items: [], subtopics: [] };
      next = { ...next, topics: [...next.topics, fresh] };
      created.push(topicName);
      topic = fresh;
    }
    let targetKey = topic.key;
    if (subName) {
      let sub = topic.subtopics.find((s) => low(s.title) === low(subName));
      if (!sub) {
        const fresh: EditSubtopic = { key: newKey(), title: subName, description: "", items: [] };
        const topicKey = topic.key;
        next = { ...next, topics: next.topics.map((t) => (t.key === topicKey ? { ...t, subtopics: [...t.subtopics, fresh] } : t)) };
        created.push(`${topicName} › ${subName}`);
        sub = fresh;
      }
      targetKey = sub.key;
    }
    const item = emptyItem(kind);
    item.title = title;
    item.url = url;
    item.description = description;
    if (kind === "link" && diff) item.difficulty = diff as EditItem["difficulty"];
    next = appendItems(next, targetKey, [item]);
    added++;
  });
  return { edit: next, added, created, bad };
}

export function csvImportSummary(r: Pick<CsvImport, "added" | "created" | "bad">): string {
  const parts = [`${r.added} resource${r.added === 1 ? "" : "s"} added`];
  if (r.created.length) parts.push(`${r.created.length} new section${r.created.length === 1 ? "" : "s"} created`);
  if (r.bad.length) parts.push(`${r.bad.length} row${r.bad.length === 1 ? "" : "s"} skipped`);
  return `${parts.join("; ")}.`;
}

/** A file name from a track title. */
export function trackCsvName(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "track"}-resources.csv`;
}
