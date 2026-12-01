import Link from "next/link";
import { Suspense } from "react";
import BlogFeed, { BlogFeedView } from "@/components/BlogFeed";
import { getAllPosts } from "@/lib/posts";
import { getAllVerticals } from "@/lib/verticals";
import { CMS_ADMIN_URL } from "@/lib/cms-url";
import { portalUrl } from "@coding-club/scrapbook-ui/portals";

export const metadata = {
  title: "Blog",
  description: "Browse articles, tutorials, and research notes across every engineering vertical.",
};

export default function BlogIndexPage() {
  const posts = getAllPosts();
  const verticals = getAllVerticals();
  const feedPosts = posts.map(({ slug, vertical, title, date, tags, author, summary }) => ({ slug, vertical, title, date, tags: tags.map(String), author, summary }));

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-12 space-y-10">
      {/* Top Banner Card */}
      <div className="rounded-3xl border border-[#E5E0D5] bg-[#FFFDF8] p-6 sm:p-10 shadow-lg relative overflow-hidden">
        {/* Scotch Tape on top */}
        <div className="absolute -top-3 left-16 w-16 h-5 bg-white/80 border border-stone-400/20 shadow-2xs backdrop-blur-2xs rounded-xs pointer-events-none rotate-[-2deg]" />

        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6 pb-8 border-b border-[#E8E1D2]">
          <div>
            <div className="font-mono text-xs sm:text-sm text-stone-600 flex items-center gap-1.5">
              <span>ssn@codingclub:~$</span>
              <span className="text-[#F43F5E] font-semibold">blogs</span>
            </div>
            <h1 className="mt-2 text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-stone-900">
              // CLUB ENGINEERING FEED
            </h1>
            <div className="mt-1 font-handwriting text-xl sm:text-2xl text-stone-600 font-bold">
              Cross-vertical tutorials, project deep-dives &amp; research.
            </div>
          </div>

          <div className="text-left md:text-right font-mono text-xs space-y-2">
            <a
              href={CMS_ADMIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 font-bold text-white shadow-sm hover:bg-stone-800 transition"
            >
              <span>Write a Post</span>
              <span className="opacity-70 text-stone-300">(/admin) ↗</span>
            </a>
            <div className="text-stone-500">{posts.length} published {posts.length === 1 ? "article" : "articles"}</div>
          </div>
        </div>

        {/* Vertical Filter Pills (Sticky Notes style) */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-bold text-stone-500 mr-1">Browse by vertical:</span>
          {verticals.map((v) => (
            <a
              key={v.slug}
              href={portalUrl(v.slug) ?? "/blog"}
              className="rounded-lg border border-stone-300/80 bg-white px-3 py-1 font-mono text-xs font-medium text-stone-700 hover:border-stone-900 hover:text-stone-900 hover:bg-stone-50 transition shadow-2xs"
            >
              #{v.name}
            </a>
          ))}
        </div>
      </div>

      {/* The fallback is the full, unfiltered list, so crawlers and no-JS readers get every post in the HTML. */}
      <Suspense fallback={<BlogFeedView posts={feedPosts} urlFilter={{ q: "", tag: "" }} />}>
        <BlogFeed posts={feedPosts} />
      </Suspense>
    </div>
  );
}
