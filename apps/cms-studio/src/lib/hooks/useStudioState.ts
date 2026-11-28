"use client";
// Shared building blocks for every Studio screen (owner, 2026-11-29: "things looked saved but weren't, and a
// refresh lost my place"). Use these instead of ad-hoc versions so every screen behaves the same way:
//  - useUnsavedGuard: the browser asks before leaving/refreshing while there are unsaved edits;
//  - useQueryState: a tab / vertical / filter / open item lives in the address, so a refresh keeps it;
//  - fingerprint / unchangedSince: disable Save/Submit when nothing changed (no empty requests);
//  - withConfirmed: show what a successful write returned while GitHub's reads still lag behind.
import { useCallback, useEffect, useRef, useState } from "react";

/** Ask before leaving the page while `dirty` is true. */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}

/** Read one query parameter, falling back when it's missing or not one of `allowed` (when given). */
export function readQueryParam(search: string, key: string, fallback: string, allowed?: readonly string[]): string {
  const v = new URLSearchParams(search).get(key);
  if (v === null || v === "") return fallback;
  if (allowed && !allowed.includes(v)) return fallback;
  return v;
}

/** The address with one parameter set (or removed when value is empty / equal to the default). */
export function withQueryParam(href: string, key: string, value: string, defaultValue = ""): string {
  const url = new URL(href);
  if (!value || value === defaultValue) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  return url.pathname + (url.search ? url.search : "") + url.hash;
}

/** After the address changed: the value to show now, or null when the state already matches it. */
export function rereadQuery(current: string, search: string, key: string, defaultValue: string, allowed?: readonly string[]): string | null {
  const next = readQueryParam(search, key, defaultValue, allowed);
  return next === current ? null : next;
}

const URL_CHANGE_EVENT = "studio:urlchange";
let historyPatched = false;
/** Next's <Link> navigates with pushState/replaceState, which fire no event; announce them once, app-wide. */
function announceHistoryChanges() {
  if (historyPatched || typeof window === "undefined") return;
  historyPatched = true;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method].bind(window.history);
    window.history[method] = (...args: Parameters<History["pushState"]>) => {
      original(...args);
      window.dispatchEvent(new Event(URL_CHANGE_EVENT));
    };
  }
}

/**
 * State kept in the address (?key=value) with replaceState, so a refresh or a shared link keeps it and the
 * back button isn't flooded. `allowed` limits the values (e.g. tab names). It follows the address when it changes
 * under it (back/forward, or a <Link> to the same page with another query). The third item is false until the
 * address has been read, so a screen can wait before it loads anything that depends on the value.
 */
export function useQueryState(key: string, defaultValue: string, allowed?: readonly string[]): [string, (v: string) => void, boolean] {
  const [value, setValue] = useState(defaultValue);
  const [ready, setReady] = useState(false);
  const allowedRef = useRef(allowed);
  allowedRef.current = allowed;
  useEffect(() => {
    announceHistoryChanges();
    const reread = () => setValue((cur) => rereadQuery(cur, window.location.search, key, defaultValue, allowedRef.current) ?? cur);
    reread();
    setReady(true);
    window.addEventListener("popstate", reread);
    window.addEventListener(URL_CHANGE_EVENT, reread);
    return () => {
      window.removeEventListener("popstate", reread);
      window.removeEventListener(URL_CHANGE_EVENT, reread);
    };
  }, [key, defaultValue]);
  const set = useCallback(
    (v: string) => {
      setValue(v);
      window.history.replaceState(window.history.state, "", withQueryParam(window.location.href, key, v, defaultValue));
    },
    [key, defaultValue]
  );
  return [value, set, ready];
}

/** A stable string for comparing "what was loaded" with "what is being saved". */
export function fingerprint(value: unknown): string {
  const sort = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.keys(v as object)
              .sort()
              .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
              .map((k) => [k, sort((v as Record<string, unknown>)[k])])
          )
        : typeof v === "string"
          ? v.trim()
          : v;
  return JSON.stringify(sort(value));
}

/** True when the current value is the same as what was loaded (so Save/Submit should be disabled). */
export function unchangedSince(loaded: unknown, current: unknown): boolean {
  return fingerprint(loaded) === fingerprint(current);
}

/** Prefer what a successful write returned until a (possibly stale) re-read agrees with it. */
export function withConfirmed<T>(fromServer: T, confirmed: T | null | undefined): T {
  if (confirmed === null || confirmed === undefined) return fromServer;
  return unchangedSince(fromServer, confirmed) ? fromServer : confirmed;
}

/** How long a write's answer is trusted over GitHub's (lagging) reads. */
export const CONFIRMED_TTL_MS = 30_000;

/**
 * Does the "just saved" overlay still apply? It ends as soon as the server's value matches it, and after
 * CONFIRMED_TTL_MS, so a later change by someone else is shown and never silently saved over.
 * Returns the overlay while it applies, else null.
 */
export function nextConfirmed<T>(
  confirmed: T | null | undefined,
  fromServer: T,
  savedAt: number,
  now: number,
  same: (a: T, b: T) => boolean = unchangedSince
): T | null {
  if (confirmed === null || confirmed === undefined) return null;
  if (now - savedAt >= CONFIRMED_TTL_MS) return null;
  if (same(fromServer, confirmed)) return null;
  return confirmed;
}

/**
 * The "what a write returned" overlay with its expiry built in. `scopeKey` (e.g. the vertical) drops it when it changes.
 * Returns [valueToShow, confirm(value)].
 */
export function useConfirmed<T>(
  fromServer: T,
  scopeKey = "",
  same: (a: T, b: T) => boolean = unchangedSince
): [T, (value: T) => void] {
  const [c, setC] = useState<{ value: T; savedAt: number; scopeKey: string } | null>(null);
  const active = c && c.scopeKey === scopeKey ? nextConfirmed(c.value, fromServer, c.savedAt, Date.now(), same) : null;
  if (c && active === null) setC(null);
  const savedAt = c?.savedAt;
  useEffect(() => {
    if (savedAt === undefined) return;
    const timer = setTimeout(() => setC(null), Math.max(0, CONFIRMED_TTL_MS - (Date.now() - savedAt)));
    return () => clearTimeout(timer);
  }, [savedAt]);
  const confirm = useCallback((value: T) => setC({ value, savedAt: Date.now(), scopeKey }), [scopeKey]);
  return [active === null ? fromServer : active, confirm];
}

/** Only the latest request may apply its answer: `begin()` per request, `isLatest(id)` before using the response. */
export function createLatestGuard() {
  let latest = 0;
  return {
    begin: () => ++latest,
    isLatest: (id: number) => id === latest,
  };
}

/** Open the request named in the address only when the list is read and this one hasn't been opened already. */
export function shouldOpenFromAddress(opened: string | null, param: string, loading: boolean): boolean {
  return !loading && !!param && opened !== param;
}
