/**
 * Human-readable forms of machine values, so editors never have to decode ISO dates,
 * slugs or role codes (owner decision 2026-12-01).
 */

/** "2026-03-14" → "Sat, 14 Mar 2026". Anything that isn't a real calendar date is returned unchanged. */
export function friendlyDate(iso: unknown): string {
  const s = String(iso ?? "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return s;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  if (d.getUTCMonth() !== Number(m[2]) - 1) return s;
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** "2026-03-14".."2026-03-16" → "Sat, 14 Mar 2026 to Mon, 16 Mar 2026"; a single day stays one date. */
export function friendlyDateRange(start: unknown, end: unknown): string {
  const a = friendlyDate(start);
  const b = end ? friendlyDate(end) : "";
  return b && b !== a ? `${a} to ${b}` : a;
}

/** "hack-night-2026" → "Hack night 2026". Slugs are made from titles, so this reads like the title. */
export function humanizeSlug(slug: string): string {
  const s = slug.replace(/\.(md|json)$/i, "").replace(/[-_]+/g, " ").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : slug;
}

/**
 * A pull request title as an editor should read it: "feat(ar-vr-game-dev): track Unity basics (#12)"
 * → "Track Unity basics". The vertical is shown separately as a badge, and the full title stays on GitHub.
 */
export function friendlyRequestTitle(title: string): string {
  const t = title.replace(/\s*\(#\d+\)\s*$/, "").replace(/^(?:feat|fix|chore|docs|refactor|style|test|perf)(?:\([^)]*\))?!?:\s*/i, "").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : title;
}

/** "17:30" → "5:30 PM". */
export function friendlyTime(t: unknown): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t ?? "").trim());
  if (!m) return String(t ?? "");
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

/** "https://www.collabicx.app/join?x=1" → "collabicx.app". */
export function siteName(url: unknown): string {
  try {
    return new URL(String(url)).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Relative time for lists ("3 hours ago"), with the full date kept for a tooltip. */
export function relativeTime(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const minutes = Math.round((now - t) / 60000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (Math.abs(minutes) < 60) return rtf.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(-hours, "hour");
  return rtf.format(-Math.round(hours / 24), "day");
}

export function fullDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) + " IST";
}
