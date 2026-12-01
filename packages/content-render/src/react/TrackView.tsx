"use client";

import { useEffect, useMemo, useState } from "react";
import type { Track, TrackItem } from "@coding-club/content-schema/tracks";
import Comments from "./Comments";
import {
  commentTerm,
  countDone,
  parseTrackProgress,
  parseYouTubeUrl,
  placedPostProgressId,
  sectionKey,
  serializeTrackProgress,
  trackProgressKey,
  youTubeEmbedSrc,
  type CommentsConfig,
  type PlacedPost,
} from "../index";
import { nextUndone, trackStats } from "../track-stats";

export type { PlacedPost };

const DIFFICULTY_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

type Row = { kind: "item"; item: TrackItem } | { kind: "post"; post: PlacedPost };

function rowId(row: Row): string {
  return row.kind === "item" ? row.item.id : placedPostProgressId(row.post.slug);
}
function rowTitle(row: Row): string {
  return row.kind === "item" ? row.item.title : row.post.title;
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null; // e.g. storage disabled
  }
}

const pad = (n: number) => String(n).padStart(2, "0");

function TypeIcon({ kind }: { kind: "link" | "video" | "post" }) {
  if (kind === "video")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2.5" y="5" width="19" height="14" rx="3" />
        <path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor" stroke="none" />
      </svg>
    );
  if (kind === "post")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 3.5h9l3 3V20.5H6z" />
        <path d="M9 10h6M9 13.5h6M9 17h4" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </svg>
  );
}

/**
 * A learning track: an overview (progress, "Continue" to the next unticked item, track facts), a syllabus of
 * topics, then each topic as a card with its subtopics and resources (links, videos, placed blogs).
 * Ticks are kept in this browser only; renders unticked on the server and loads progress after mount.
 */
export default function TrackView({
  track,
  vertical,
  slug,
  placed,
  readOnly = false,
  comments = null,
  heading,
}: {
  track: Track;
  vertical: string;
  slug: string;
  /** Blogs placed in this track, keyed by sectionKey(topicId[, subtopicId]). */
  placed: Record<string, PlacedPost[]>;
  /** Preview mode (e.g. in CMS review): no ticks, nothing stored, no overview. */
  readOnly?: boolean;
  /** Reader comments config; adds a "Discuss" toggle to every topic and subtopic. */
  comments?: CommentsConfig | null;
  /** The page header (the portal's track page passes it; the CMS preview doesn't). */
  heading?: { eyebrow: string; backHref: string; backLabel: string; command: string };
}) {
  const sections = useMemo(
    () =>
      track.topics.map((topic, ti) => {
        const own: Row[] = [
          ...(topic.items || []).map((item): Row => ({ kind: "item", item })),
          ...(placed[sectionKey(topic.id)] || []).map((post): Row => ({ kind: "post", post })),
        ];
        const subs = (topic.subtopics || []).map((sub) => ({
          sub,
          rows: [
            ...(sub.items || []).map((item): Row => ({ kind: "item", item })),
            ...(placed[sectionKey(topic.id, sub.id)] || []).map((post): Row => ({ kind: "post", post })),
          ],
        }));
        const ids = [...own, ...subs.flatMap((s) => s.rows)].map(rowId);
        const order = [
          ...own.map((r) => ({ id: rowId(r), title: rowTitle(r), anchor: `r-${rowId(r).replace(":", "-")}` })),
          ...subs.flatMap((s) => s.rows.map((r) => ({ id: rowId(r), title: rowTitle(r), anchor: `r-${rowId(r).replace(":", "-")}` }))),
        ];
        return { topic, number: pad(ti + 1), own, subs, ids, order };
      }),
    [track, placed]
  );
  const allIds = useMemo(() => sections.flatMap((s) => s.ids), [sections]);
  const order = useMemo(() => sections.flatMap((s) => s.order), [sections]);
  const stats = useMemo(() => trackStats(track, placed), [track, placed]);
  const key = trackProgressKey(vertical, slug);
  const [done, setDone] = useState<Set<string>>(() => new Set());
  const [loaded, setLoaded] = useState(false);
  const [storageOk, setStorageOk] = useState(true);
  const [openVideo, setOpenVideo] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(sections[0]?.topic.id ?? null);

  useEffect(() => {
    if (readOnly) return;
    const s = storage();
    if (!s) {
      setStorageOk(false);
      setLoaded(true);
      return;
    }
    const load = () => setDone(parseTrackProgress(s.getItem(key)));
    load();
    setLoaded(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, readOnly]);

  // Highlight the topic being read in the syllabus (no animation, just aria-current).
  useEffect(() => {
    if (readOnly || typeof IntersectionObserver === "undefined") return;
    const els = sections.map((s) => document.getElementById(`t-${s.topic.id}`)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setCurrent(visible.target.id.slice(2));
      },
      { rootMargin: "-20% 0px -70% 0px" }
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [sections, readOnly]);

  const toggle = (id: string) => {
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        storage()?.setItem(key, serializeTrackProgress(next));
      } catch {
        setStorageOk(false);
      }
      return next;
    });
  };

  const total = allIds.length;
  const doneCount = countDone(allIds, done);
  const percent = total ? Math.round((doneCount / total) * 100) : 0;
  const next = loaded ? nextUndone(order, done) : order[0] ?? null;

  const renderRow = (row: Row) => {
    const id = rowId(row);
    const checked = done.has(id);
    const plainTitle = rowTitle(row);
    let kind: "link" | "video" | "post";
    let description: string | undefined;
    let difficulty: "easy" | "medium" | "hard" | undefined;
    let action: React.ReactNode = null;
    let video: React.ReactNode = null;
    if (row.kind === "post") {
      kind = "post";
      description = row.post.summary || undefined;
      action = (
        <a className="cc-track__action" href={row.post.href}>
          Read
        </a>
      );
    } else if (row.item.type === "link") {
      const item = row.item;
      kind = "link";
      description = item.description;
      difficulty = item.difficulty;
      action = (
        <a className="cc-track__action" href={item.url} target="_blank" rel="noopener noreferrer nofollow">
          Open <span aria-hidden="true">↗</span>
          <span className="cc-track__sr"> {item.title} (opens in a new tab)</span>
        </a>
      );
    } else {
      const item = row.item;
      kind = "video";
      description = item.description;
      const embed = parseYouTubeUrl(item.url);
      const src = embed ? youTubeEmbedSrc(embed) : "";
      const open = openVideo === id;
      if (src) {
        action = (
          <button type="button" className="cc-track__action" aria-expanded={open} aria-controls={`v-${id}`} onClick={() => setOpenVideo(open ? null : id)}>
            {open ? "Hide" : "Watch"} <span aria-hidden="true">{open ? "▴" : "▶"}</span>
            <span className="cc-track__sr"> {item.title}</span>
          </button>
        );
        video = open ? (
          <div id={`v-${id}`} className="cc-embed cc-track__video">
            <iframe
              src={src}
              title={item.title}
              loading="lazy"
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        ) : null;
      }
    }
    const inputId = `cc-track-${slug}-${id.replace(":", "-")}`;
    return (
      <li key={id} id={`r-${id.replace(":", "-")}`} className={`cc-track__item${checked ? " is-done" : ""}`}>
        {readOnly ? null : (
          <label className="cc-track__tick" htmlFor={inputId}>
            <input id={inputId} type="checkbox" checked={checked} onChange={() => toggle(id)} aria-label={`Done: ${plainTitle}`} />
            <span className="cc-track__box" aria-hidden="true">
              <svg viewBox="0 0 16 16">
                <path d="M3.5 8.5l3 3 6-7" />
              </svg>
            </span>
          </label>
        )}
        <span className={`cc-track__type cc-track__type--${kind}`} title={kind === "post" ? "Article" : kind === "video" ? "Video" : "Link"}>
          <TypeIcon kind={kind} />
          <span className="cc-track__sr">{kind === "post" ? "Article" : kind === "video" ? "Video" : "Link"}: </span>
        </span>
        <div className="cc-track__body">
          <p className="cc-track__title">{plainTitle}</p>
          {description ? <p className="cc-track__desc">{description}</p> : null}
        </div>
        <div className="cc-track__meta">
          {difficulty ? <span className={`cc-track__level cc-track__level--${difficulty}`}>{DIFFICULTY_LABEL[difficulty]}</span> : null}
          {action}
        </div>
        {video}
      </li>
    );
  };

  return (
    <div className={`cc-track${readOnly ? " is-preview" : ""}`}>
      {heading ? (
        <header className="cc-track__head">
          <a className="cc-track__back" href={heading.backHref}>
            <span aria-hidden="true">←</span> {heading.backLabel}
          </a>
          <p className="cc-track__command">
            ssn@codingclub:~$ <b>{heading.command}</b>
          </p>
          <p className="cc-track__eyebrow">{heading.eyebrow}</p>
          <h1 className="cc-track__h1">{track.title}</h1>
          {track.summary ? <p className="cc-track__lead">{track.summary}</p> : null}
          <ul className="cc-track__facts" aria-label="About this track">
            <li>
              <b>{stats.topics}</b> {stats.topics === 1 ? "topic" : "topics"}
            </li>
            <li>
              <b>{stats.resources}</b> {stats.resources === 1 ? "resource" : "resources"}
            </li>
            {stats.videos ? (
              <li>
                <b>{stats.videos}</b> {stats.videos === 1 ? "video" : "videos"}
              </li>
            ) : null}
            {(["easy", "medium", "hard"] as const).map((d) =>
              stats.difficulty[d] ? (
                <li key={d} className={`cc-track__fact--${d}`}>
                  <b>{stats.difficulty[d]}</b> {DIFFICULTY_LABEL[d].toLowerCase()}
                </li>
              ) : null
            )}
          </ul>
        </header>
      ) : null}

      {readOnly || !total ? null : (
        <section className="cc-track__overview" aria-label="Your progress">
          <div className="cc-track__percent" aria-live="polite">
            <b>{percent}%</b>
            <span>
              {doneCount} of {total} done
            </span>
          </div>
          <div className="cc-track__bar" aria-hidden="true">
            {sections.map(({ topic, ids }) => {
              const d = countDone(ids, done);
              return (
                <span key={topic.id} style={{ flexGrow: Math.max(ids.length, 1) }}>
                  <i style={{ width: ids.length ? `${(d / ids.length) * 100}%` : "0%" }} />
                </span>
              );
            })}
          </div>
          <div className="cc-track__continue">
            {next ? (
              <a href={`#${next.anchor}`} className="cc-track__cta">
                {doneCount ? "Continue" : "Start"}: <span>{next.title}</span> <span aria-hidden="true">→</span>
              </a>
            ) : (
              <p className="cc-track__finished">Every resource is ticked. Well done.</p>
            )}
            <p className="cc-track__note">{storageOk ? "Ticks are saved in this browser." : "Ticks can't be saved in this browser."}</p>
          </div>
        </section>
      )}

      <div className="cc-track__layout">
        {readOnly || sections.length < 2 ? null : (
          <nav className="cc-track__syllabus" aria-label="Topics in this track">
            <p className="cc-track__syllabus-label">Syllabus</p>
            <ol>
              {sections.map(({ topic, number, ids }) => (
                <li key={topic.id}>
                  <a href={`#t-${topic.id}`} aria-current={current === topic.id ? "true" : undefined}>
                    <span className="cc-track__num">{number}</span>
                    <span className="cc-track__syllabus-title">{topic.title}</span>
                    <span className="cc-track__count">
                      {countDone(ids, done)}/{ids.length}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}

        <div className="cc-track__topics">
          {sections.map(({ topic, number, own, subs, ids }) => {
            const d = countDone(ids, done);
            return (
              <section key={topic.id} id={`t-${topic.id}`} className="cc-track__topic" aria-labelledby={`th-${topic.id}`}>
                <header className="cc-track__topic-head">
                  <span className="cc-track__topic-num" aria-hidden="true">
                    {number}
                  </span>
                  <div className="cc-track__topic-text">
                    <h2 id={`th-${topic.id}`}>{topic.title}</h2>
                    {topic.description ? <p className="cc-track__desc cc-track__desc--section">{topic.description}</p> : null}
                  </div>
                  {readOnly ? null : (
                    <div className="cc-track__topic-side">
                      <span className="cc-track__count" aria-label={`${d} of ${ids.length} done`}>
                        {d}/{ids.length}
                      </span>
                      <span className="cc-track__minibar" aria-hidden="true">
                        <i style={{ width: ids.length ? `${(d / ids.length) * 100}%` : "0%" }} />
                      </span>
                    </div>
                  )}
                </header>
                {readOnly ? null : (
                  <div className="cc-track__discuss">
                    <Comments config={comments} term={commentTerm("topic", vertical, slug, topic.id)} mode="button" label={`Discussion: ${topic.title}`} />
                  </div>
                )}
                {own.length ? <ul className="cc-track__list">{own.map(renderRow)}</ul> : null}
                {subs.map(({ sub, rows }) => (
                  <div key={sub.id} id={`t-${sub.id}`} className="cc-track__sub">
                    <div className="cc-track__sub-head">
                      <h3>{sub.title}</h3>
                      {readOnly ? null : (
                        <div className="cc-track__discuss cc-track__discuss--sub">
                          <Comments config={comments} term={commentTerm("topic", vertical, slug, sub.id)} mode="button" label={`Discussion: ${sub.title}`} />
                        </div>
                      )}
                    </div>
                    {sub.description ? <p className="cc-track__desc cc-track__desc--section">{sub.description}</p> : null}
                    {rows.length ? <ul className="cc-track__list">{rows.map(renderRow)}</ul> : <p className="cc-track__empty">Nothing here yet.</p>}
                  </div>
                ))}
                {!own.length && !subs.length ? <p className="cc-track__empty">Nothing here yet.</p> : null}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
