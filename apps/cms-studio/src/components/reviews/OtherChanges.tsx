"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import RequestsList, { type SectionRequest } from "@/components/sections/RequestsList";
import { readApiJson } from "@/lib/hooks/apiClient";
import type { CodeChange } from "@/lib/hooks/useReviewQueue";
import { PersonName, buttonClasses } from "@/components/ui";
import { timeAgo } from "./ReviewCard";
import { friendlyRequestTitle } from "@/lib/friendly";

/**
 * The Reviews page's other two lists:
 * - Sections changes: the Sections screen's own list, so Publish runs the full Sections checks.
 * - Code changes: read-only for everyone, reviewed and merged on GitHub.
 */
export function SectionsChanges() {
  const [requests, setRequests] = useState<SectionRequest[]>([]);
  const [closed, setClosed] = useState<number[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const { ok, data } = await readApiJson(await fetch("/api/sections"));
      if (ok && Array.isArray(data.requests)) setRequests(data.requests as SectionRequest[]);
    } catch {
      // The Sections screen shows load errors; here the list simply stays as it was.
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const open = requests.filter((r) => !closed.includes(r.pullNumber));
  if (open.length === 0) return null;
  return (
    <RequestsList
      title="Sections changes"
      requests={open}
      highlight={null}
      onChanged={(n) => {
        setClosed((c) => [...c, n]);
        void load();
      }}
      onRefresh={() => void load()}
      refreshing={refreshing}
    />
  );
}

export function CodeChanges({ items }: { items: CodeChange[] }) {
  if (items.length === 0) return null;
  return (
    <section className="mt-6 space-y-2" aria-labelledby="code-changes">
      <h2 id="code-changes" className="text-[13px] font-bold uppercase tracking-wide text-muted">
        Code changes
      </h2>
      <p className="flex flex-wrap items-center gap-1 text-[13px] text-muted">Changes to the website code, reviewed and merged on GitHub by the maintainer. Nothing to do here unless you work on the code.</p>
      {items.map((c) => (
        <article key={c.number} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-bg p-4 shadow-card">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold" title={c.title}>{friendlyRequestTitle(c.title)}</p>
            <p className="text-[13px] text-muted">
              <PersonName login={c.author} avatarUrl={c.authorAvatar} size={18} /> · {timeAgo(c.createdAt)}
            </p>
          </div>
          <a href={c.htmlUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "sm", variant: "secondary" })}>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Review on GitHub
          </a>
        </article>
      ))}
    </section>
  );
}
