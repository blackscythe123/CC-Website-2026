"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPeopleDirectory, shownName, type BatchResult, type PersonInfo } from "@/lib/peopleDirectory";
import { readApiJson } from "@/lib/hooks/apiClient";

async function fetchBatch(logins: string[]): Promise<BatchResult> {
  const { ok, data } = await readApiJson(
    await fetch("/api/people-lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ logins }) })
  );
  if (!ok) throw new Error(data.error || "Couldn't look up names");
  return (data.people || {}) as BatchResult;
}

/** The one directory for the whole Studio session: every screen shares its cache and its batching. */
export const peopleDirectory = createPeopleDirectory(fetchBatch);

/** Name and avatar for a login (undefined until known). Asking is free: lookups are batched and cached. */
export function usePerson(login: string): { name?: string; avatarUrl?: string } {
  const info = useSyncExternalStore<PersonInfo | null | undefined>(
    peopleDirectory.subscribe,
    () => peopleDirectory.get(login),
    () => undefined
  );
  useEffect(() => {
    peopleDirectory.request(login);
  }, [login]);
  return { name: shownName(login, info), avatarUrl: info?.avatarUrl };
}

/** Tell the directory names a screen already has (applicants, known contributors) so they need no lookup. */
export function seedPeople(people: { login: string; name?: string; avatar_url?: string }[]) {
  for (const p of people) peopleDirectory.seed(p.login, { name: p.name, avatarUrl: p.avatar_url });
}

/** Real names for many logins at once (lower-case login to name), for places that can only show text, like a dropdown. */
export function usePeopleNames(logins: string[]): Record<string, string> {
  const joined = logins.join("\n");
  const snapshot = useSyncExternalStore(
    peopleDirectory.subscribe,
    () => logins.map((l) => shownName(l, peopleDirectory.get(l)) ?? "").join("\n"),
    () => ""
  );
  useEffect(() => {
    joined.split("\n").forEach((l) => l && peopleDirectory.request(l));
  }, [joined]);
  const out: Record<string, string> = {};
  snapshot.split("\n").forEach((n, i) => {
    if (n && logins[i]) out[logins[i].toLowerCase()] = n;
  });
  return out;
}
