"use client";
import {ArticleReadingLink} from "@coding-club/scrapbook-ui/ArticleBackLink";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { postUrl, portalUrl } from "@coding-club/scrapbook-ui/portals";
import { allTags, blogFilterQuery, filterPosts, parseBlogFilter, syncFilterFromUrl, type BlogFilter, type PostRef } from "@coding-club/scrapbook-ui/article";

export type FeedPost = PostRef & { author: string; summary: string };

/** The /blog list with a search box and tag chips. The filter lives in the address (?q=, ?tag=) so it can be shared.
 *  `urlFilter` is the address as the server or router sees it; the typed text is never overwritten by our own address updates. */
export function BlogFeedView({ posts, urlFilter }: { posts: FeedPost[]; urlFilter: BlogFilter }) {
  const [q, setQ] = useState(urlFilter.q);
  const [tag, setTag] = useState(urlFilter.tag);
  const latest = useRef({ q, tag });
  latest.current = { q, tag };
  useEffect(() => {
    const next = syncFilterFromUrl(urlFilter, latest.current);
    if (next) { setQ(next.q); setTag(next.tag); }
  }, [urlFilter.q, urlFilter.tag]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = (next: { q: string; tag: string }) => {
    setQ(next.q); setTag(next.tag);
    window.history.replaceState(null, "", `${window.location.pathname}${blogFilterQuery(next)}`);
  };
  const tags = useMemo(() => allTags(posts), [posts]);
  const shown = useMemo(() => filterPosts(posts, { q, tag }), [posts, q, tag]);

  return (
    <section aria-label="Articles" className="space-y-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
        <label htmlFor="blog-search" className="font-mono text-xs font-bold text-stone-700">Search by title, tag or author</label>
        <input
          id="blog-search"
          type="search"
          value={q}
          onChange={(e) => update({ q: e.target.value, tag })}
          placeholder="Try react, security, or a name"
          className="w-full rounded-lg border border-stone-400 px-3 py-2 text-sm text-stone-900"
        />
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by tag">
            {tags.slice(0, 24).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tag.toLowerCase() === t.toLowerCase()}
                onClick={() => update({ q, tag: tag.toLowerCase() === t.toLowerCase() ? "" : t })}
                className={`rounded-full border px-3 py-1 font-mono text-xs ${tag.toLowerCase() === t.toLowerCase() ? "bg-stone-900 text-white border-stone-900" : "bg-stone-50 text-stone-800 border-stone-300"}`}
              >
                #{t}
              </button>
            ))}
          </div>
        )}
        <p className="font-mono text-xs text-stone-600" role="status">
          {shown.length} {shown.length === 1 ? "article" : "articles"}
          {(q || tag) && (
            <> · <button type="button" className="underline" onClick={() => update({ q: "", tag: "" })}>clear filters</button></>
          )}
        </p>
      </div>

      {shown.length === 0 && (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center font-mono text-sm text-stone-600" role="status">
          {posts.length === 0 ? "No articles have been published yet. Check back soon." : "No articles match. Try a different word or clear the filters."}
        </div>
      )}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {shown.map((post) => (
          <article key={`${post.vertical}-${post.slug}`} className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-sm hover:shadow-md transition-shadow">
            <div>
              <div className="flex items-center justify-between font-mono text-xs">
                {post.vertical === "club" ? (
                  <span className="rounded bg-amber-50 px-2 py-0.5 font-bold text-amber-900 border border-amber-200">Club Announcement</span>
                ) : (
                  <a href={portalUrl(post.vertical) ?? "/blog"} className="rounded bg-rose-50 px-2 py-0.5 font-bold text-rose-800 border border-rose-100">{post.vertical}</a>
                )}
                <span className="text-stone-600">{post.date}</span>
              </div>
              <h2 className="mt-3.5 text-lg font-bold text-stone-900 leading-snug">
                <ArticleReadingLink href={postUrl(post.vertical, post.slug)}>{post.title}</ArticleReadingLink>
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-stone-700 line-clamp-3">{post.summary}</p>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-stone-100 pt-4 font-mono text-xs">
              <span className="text-stone-600">By {post.author}</span>
              <ArticleReadingLink href={postUrl(post.vertical, post.slug)} className="font-bold text-rose-800 hover:underline">Read &rarr;</ArticleReadingLink>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/** Reads the address and hands it to the view. Shown inside Suspense; the fallback is the same view unfiltered, so the HTML lists every post. */
export default function BlogFeed({ posts }: { posts: FeedPost[] }) {
  const params = useSearchParams();
  const urlFilter = useMemo(() => parseBlogFilter(params), [params]);
  return <BlogFeedView posts={posts} urlFilter={urlFilter} />;
}
