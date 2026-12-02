"use client";

import { useEffect, useRef, useState } from "react";
import type { CommentsConfig } from "../index";
import { giscusFrameUpdate } from "../giscus-messages";
import { findDiscussionNumber } from "../discussion-lookup";
import "../../styles/comments.css";

// Reader comments stored in this repo's GitHub Discussions, through the giscus widget iframe.
// We embed the iframe ourselves instead of giscus' client.js, so no third-party script runs on the
// portal origin and several widgets (one per topic) can live on one page. This mirrors what client.js
// does: carry the sign-in session from the ?giscus= return parameter into localStorage, build the
// widget URL, and resize the iframe from its postMessage events.

const GISCUS_ORIGIN = "https://giscus.app";
const SESSION_KEY = "giscus-session";
const OPEN_EVENT = "cc-comments:open";
/** How long the first lookup may hold the box before giscus opens with its own search. */
const LOOKUP_WAIT_MS = 2500;
/** After a reader acts in the box on a page with no discussion yet, look again this long after. */
const RECHECK_AFTER_MS = [3000, 8000];

// One look at the repository's discussion list per page view, shared by every box on the page.
const lookups = new Map<string, Promise<number | null>>();
function lookupDiscussion(config: CommentsConfig, term: string, fresh = false): Promise<number | null> {
  const key = `${config.repo}|${config.categoryId}|${term}`;
  if (fresh || !lookups.has(key)) lookups.set(key, findDiscussionNumber(config, term, (url, init) => fetch(url, init)));
  return lookups.get(key)!;
}
function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}

function readSession(): string {
  try {
    const url = new URL(window.location.href);
    const fresh = url.searchParams.get("giscus");
    if (fresh) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(fresh));
      url.searchParams.delete("giscus");
      window.history.replaceState(window.history.state, document.title, url.toString());
      return fresh;
    }
    const saved = localStorage.getItem(SESSION_KEY);
    return saved ? String(JSON.parse(saved)) : "";
  } catch {
    return "";
  }
}

/** Widget URL for a term. Exported for tests. */
export function giscusWidgetUrl(config: CommentsConfig, term: string, pageUrl: string, session: string, returnAnchor?: string, number?: number | null): string {
  const page = new URL(pageUrl);
  page.searchParams.delete("giscus");
  page.hash = returnAnchor && /^section-[a-z0-9-]+$/.test(returnAnchor) ? returnAnchor : "";
  const params = new URLSearchParams({
    origin: page.toString(),
    session,
    theme: new URL("/api/comments-theme?v=margin-notes-1", page.origin).toString(),
    reactionsEnabled: "1",
    emitMetadata: "0",
    inputPosition: "bottom",
    repo: config.repo,
    repoId: config.repoId,
    category: config.category,
    categoryId: config.categoryId,
    strict: "1",
    description: "",
    backLink: page.toString(),
    term,
  });
  // A known discussion opens by number, so giscus never depends on GitHub search to find it.
  if (number && Number.isInteger(number) && number > 0) params.set("number", String(number));
  return `${GISCUS_ORIGIN}/en/widget?${params.toString()}`;
}

/** Keep the fallback scoped to the same thread instead of sending readers to unrelated blog discussions. */
export function discussionSearchUrl(config: CommentsConfig, term: string): string {
  const url = new URL(`https://github.com/${config.repo}/discussions`);
  url.searchParams.set("discussions_q", `"${term}" in:title`);
  return url.toString();
}

function Frame({ config, term, title, returnAnchor }: { config: CommentsConfig; term: string; title: string; returnAnchor?:string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [height, setHeight] = useState(180);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const number = useRef<number | null>(null);
  useEffect(() => {setReady(false);setUnavailable(false)}, [src]);
  useEffect(() => {if(ready||!src)return;const timer=setTimeout(()=>setUnavailable(true),12000);return()=>clearTimeout(timer)}, [src, ready]);

  useEffect(() => {
    let live = true;
    number.current = null;
    withTimeout(lookupDiscussion(config, term), LOOKUP_WAIT_MS, null).then((found) => {
      if (!live) return;
      number.current = found;
      setSrc(giscusWidgetUrl(config, term, window.location.href, readSession(), returnAnchor, found));
    });
    return () => {
      live = false;
    };
  }, [config, term, returnAnchor]);

  // A reader's first reaction or comment creates the discussion. Find it by number straight after, so the
  // box shows it and a second click can't start a duplicate while GitHub search catches up.
  useEffect(() => {
    let timers: ReturnType<typeof setTimeout>[] = [];
    // Called when the reader is working in the box: focus moves into it, or it reports a change (a reaction
    // picker opening, a posted comment) while focused. Each call restarts the short series of lookups.
    const recheck = () => {
      if (number.current || document.activeElement !== ref.current) return;
      timers.forEach(clearTimeout);
      timers = [];
      for (const ms of RECHECK_AFTER_MS) {
        timers.push(setTimeout(() => {
          if (number.current) return;
          lookupDiscussion(config, term, true).then((found) => {
            if (!found || number.current) return;
            number.current = found;
            ref.current?.contentWindow?.postMessage({ giscus: { setConfig: { number: found } } }, GISCUS_ORIGIN);
          });
        }, ms));
      }
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin === GISCUS_ORIGIN && event.source === ref.current?.contentWindow) recheck();
    };
    window.addEventListener("blur", recheck);
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("blur", recheck);
      window.removeEventListener("message", onMessage);
      timers.forEach(clearTimeout);
    };
  }, [config, term]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== GISCUS_ORIGIN || event.source !== ref.current?.contentWindow) return;
      const data = (event.data as { giscus?: Record<string, unknown> })?.giscus;
      if (!data || typeof data !== "object") return;
      // Any answer from giscus means it loaded, including "Discussion not found" on a page with no comments yet.
      const update = giscusFrameUpdate(data);
      if (update.ready) {if(update.height)setHeight(update.height);setReady(true);setUnavailable(false)}
      if (data.signOut) {
        try {
          localStorage.removeItem(SESSION_KEY);
        } catch {
          // storage unavailable
        }
        setSrc(giscusWidgetUrl(config, term, window.location.href, "", returnAnchor, number.current));
      }
      const error = typeof data.error === "string" ? data.error : "";
      if (/Bad credentials|Invalid state value|State has expired/.test(error)) {
        try {
          localStorage.removeItem(SESSION_KEY);
        } catch {
          // storage unavailable
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [config, term, returnAnchor]);

  if (!src) return null;
  return (
    <div className="cc-comments__embed">
    <iframe
      ref={ref}
      src={src}
      title={title}
      className="cc-comments__frame"
      // Never hidden: giscus only reports (and so only becomes "ready") once its frame is visible on screen.
      // Hiding it until it reported left the box empty for good (2026-12-03).
      style={{ height:ready?height:180 }}
      onError={()=>setUnavailable(true)}
      loading="lazy"
      allow="clipboard-write"
      referrerPolicy="strict-origin-when-cross-origin"
    />
    {unavailable&&!ready&&<div className="cc-comments__embed-status" role="status">The discussion couldn’t load here.<a href={discussionSearchUrl(config,term)} target="_blank" rel="noopener noreferrer">Find this conversation on GitHub ↗</a></div>}
    </div>
  );
}

/**
 * Comments for one page or section.
 * - mode "inline": loads when scrolled near (blog and track pages).
 * - mode "button": a "Discuss" toggle; opening one closes any other on the page (topic sections).
 * - mode "board": the inline paper without a duplicate heading, for a dedicated community section.
 * returnAnchor optionally preserves that section through the GitHub sign-in round trip.
 * Render nothing when `config` is null (comments off or not configured).
 */
export default function Comments({
  config,
  term,
  mode = "inline",
  label = "Questions & conversations",
  returnAnchor,
}: {
  config: CommentsConfig | null;
  term: string | null;
  mode?: "inline" | "button" | "board";
  label?: string;
  returnAnchor?:string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (mode === "button" || !config || !term) return;
    const node = box.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [mode, config, term]);

  useEffect(() => {
    if (mode !== "button") return;
    const onOther = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== term) setOpen(false);
    };
    window.addEventListener(OPEN_EVENT, onOther);
    return () => window.removeEventListener(OPEN_EVENT, onOther);
  }, [mode, term]);

  if (!config || !term) return null;

  if (mode === "button") {
    return (
      <div className="cc-comments cc-comments--section">
        <button
          type="button"
          className="cc-comments__toggle"
          aria-expanded={open}
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: term }));
          }}
        >
          <span aria-hidden="true">↳</span> {open ? "Close margin notes" : "Questions & replies"} <span aria-hidden="true">{open ? "−" : "+"}</span>
        </button>
        {open ? <div className="cc-comments__paper"><div className="cc-comments__paper-label">THE MARGIN NOTES <span aria-hidden="true">✧</span></div><p className="cc-comments__note">Ask a question, share an idea or leave a reply. Sign in with GitHub to participate.</p><Frame config={config} term={term} title={label} returnAnchor={returnAnchor} /></div> : null}
      </div>
    );
  }

  return (
    <section ref={box} className="cc-comments" aria-label={label}>
      {mode !== "board" && <header className="cc-comments__intro"><p className="cc-comments__terminal">ssn@codingclub:~$ <b>discussion_</b></p><h2 className="cc-comments__heading"><em>//</em> {label === "Comments" || label === "Discuss this track" ? "Questions & conversations" : label}</h2><p className="cc-comments__note">Ask a question, share an idea or leave a reply.</p></header>}
      <div className="cc-comments__paper"><div className="cc-comments__paper-label">THE MARGIN NOTES <span aria-hidden="true">✧</span></div><p className="cc-comments__note">Sign in with GitHub to join the conversation.</p>{visible ? <Frame config={config} term={term} title={label} returnAnchor={returnAnchor} /> : <div className="cc-comments__placeholder" role="status">Opening the discussion…</div>}</div>
    </section>
  );
}
