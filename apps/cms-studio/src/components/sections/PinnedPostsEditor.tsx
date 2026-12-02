"use client";
// Owner decision 2026-12-03: the Club chooses which blogs lead the main page, and in what order.
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { MAX_PINNED_POSTS } from "@coding-club/content-schema/sections";
import { Button, IconButton, Select } from "@/components/ui";
import { readApiJson } from "@/lib/hooks/apiClient";
import { addPin, movePin, pinKey, removePin } from "./pinnedPosts";

type Post = { vertical: string; slug: string; title: string };

/** Ordered list of pinned blogs ("<scope>/<slug>"); the main page shows them first, then the rest newest first. */
export default function PinnedPostsEditor({ pins, onChange }: { pins: string[]; onChange: (next: string[]) => void }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [choice, setChoice] = useState("");
  useEffect(() => {
    let live = true;
    void (async () => {
      const { ok, data } = await readApiJson(await fetch("/api/posts/manage"));
      if (live) setPosts(ok && Array.isArray(data.posts) ? (data.posts as Post[]) : []);
    })();
    return () => {
      live = false;
    };
  }, []);
  const titleOf = (key: string) => posts?.find((p) => pinKey(p) === key)?.title ?? key;
  const free = (posts ?? []).filter((p) => !pins.includes(pinKey(p)));
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <div>
        <h4 className="text-sm font-bold">Pinned blogs on the main page</h4>
        <p className="mt-0.5 text-sm text-muted">
          These blogs show first in the main site&apos;s Blogs, in this order. Every other blog follows, newest first. Up to {MAX_PINNED_POSTS}.
        </p>
      </div>
      {pins.length ? (
        <ol className="space-y-1.5">
          {pins.map((key, i) => (
            <li key={key} className="flex items-center gap-2 rounded-lg border border-border bg-bg px-3 py-1.5 text-sm">
              <span className="w-5 text-muted">{i + 1}.</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{titleOf(key)}</span>
              <IconButton icon={ArrowUp} size="sm" label={`Move ${titleOf(key)} up`} disabled={i === 0} onClick={() => onChange(movePin(pins, i, -1))} />
              <IconButton icon={ArrowDown} size="sm" label={`Move ${titleOf(key)} down`} disabled={i === pins.length - 1} onClick={() => onChange(movePin(pins, i, 1))} />
              <IconButton icon={X} size="sm" label={`Unpin ${titleOf(key)}`} onClick={() => onChange(removePin(pins, key))} />
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">Nothing pinned: the main page shows the newest blogs first.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Blog to pin" className="min-w-0 flex-1" value={choice} disabled={!posts || pins.length >= MAX_PINNED_POSTS} onChange={(e) => setChoice(e.target.value)}>
          <option value="">{posts ? "Choose a published blog" : "Loading blogs…"}</option>
          {free.map((p) => (
            <option key={pinKey(p)} value={pinKey(p)}>
              {p.title}
            </option>
          ))}
        </Select>
        <Button
          variant="secondary"
          disabled={!choice}
          onClick={() => {
            onChange(addPin(pins, choice));
            setChoice("");
          }}
        >
          Pin
        </Button>
      </div>
    </div>
  );
}
