"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Hourglass } from "lucide-react";
import { useToast } from "@/components/toast/ToastProvider";
import { readApiJson } from "@/lib/hooks/apiClient";
import { POLL_MS, chipHref, chipText, isSignedOutStatus, newlyReady, readyMessage, shouldPoll, shouldRefetchOnFocus, shouldTick, snapshot, waitingItems, type WatchItem } from "./checkWatch";

/**
 * A small chip "N requests waiting for site checks" and a toast when one turns ready to publish.
 * Reads GET /api/posts/checks about once a minute while the tab is visible, and again when you come back to it.
 */
export default function ChecksChip() {
  const toast = useToast();
  const [items, setItems] = useState<WatchItem[]>([]);
  const previous = useRef<Map<string, WatchItem["ci"]> | null>(null);
  const lastAt = useRef<number | null>(null);
  const inFlight = useRef(false);
  /** The server said 401: no more timer reads until the tab is focused again (or the person signs in). */
  const signedOut = useRef(false);

  const read = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch("/api/posts/checks");
      if (isSignedOutStatus(res.status)) {
        signedOut.current = true;
        previous.current = null;
        setItems([]);
        return;
      }
      signedOut.current = false;
      const { ok, data } = await readApiJson(res);
      if (!ok || !Array.isArray(data.items)) return;
      const next = data.items as WatchItem[];
      lastAt.current = Date.now();
      const ready = newlyReady(previous.current, next);
      previous.current = snapshot(next);
      setItems(next);
      if (ready.length) toast.success(readyMessage(ready));
    } catch {
      // a missed read is fine; the next one tries again
    } finally {
      inFlight.current = false;
    }
  }, [toast]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const start = () => {
      stop();
      timer = setInterval(() => {
        if (shouldTick(document.visibilityState, signedOut.current)) void read();
      }, POLL_MS);
    };
    const onVisible = () => {
      if (!shouldPoll(document.visibilityState)) return stop();
      // Coming back to the tab is the chance to find out whether the person has signed in again.
      if (signedOut.current || shouldRefetchOnFocus(lastAt.current, Date.now())) void read();
      start();
    };
    if (shouldPoll(document.visibilityState)) {
      void read();
      start();
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [read]);

  const waiting = waitingItems(items);
  if (!waiting.length) return null;
  return (
    <div className="px-4 pt-3 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link
          href={chipHref(items)}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-text"
          title="They can be published once the site checks pass (about 2 minutes)"
        >
          <Hourglass className="h-3.5 w-3.5" aria-hidden />
          {chipText(waiting.length)}
        </Link>
      </div>
    </div>
  );
}
