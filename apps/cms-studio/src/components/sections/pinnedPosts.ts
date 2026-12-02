import { MAX_PINNED_POSTS } from "@coding-club/content-schema/sections";

/** "<scope>/<slug>", the form content/club/sections.json stores a pinned blog in. */
export const pinKey = (p: { vertical: string; slug: string }) => `${p.vertical}/${p.slug}`;

export function addPin(pins: string[], key: string): string[] {
  if (!key || pins.includes(key) || pins.length >= MAX_PINNED_POSTS) return pins;
  return [...pins, key];
}

export function removePin(pins: string[], key: string): string[] {
  return pins.filter((k) => k !== key);
}

export function movePin(pins: string[], i: number, d: -1 | 1): string[] {
  const j = i + d;
  if (j < 0 || j >= pins.length) return pins;
  const next = [...pins];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function pinsChanged(saved: string[] | undefined, next: string[] | undefined): boolean {
  return JSON.stringify(saved ?? []) !== JSON.stringify(next ?? []);
}
