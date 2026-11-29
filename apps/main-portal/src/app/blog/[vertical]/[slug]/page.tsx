import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllPosts, getPost, resolveContentDir } from "@/lib/posts";
import Article from "@coding-club/scrapbook-ui/Article";
import { postNeighbors, relatedPosts, readingMinutes } from "@coding-club/scrapbook-ui/article";
import Comments from "@coding-club/content-render/comments";
import { commentTerm, commentsOn } from "@coding-club/content-render";
import { loadCommentsConfig } from "@coding-club/content-render/server";
import { getVerticalBySlug } from "@/lib/verticals";
import type { Metadata } from "next";

export async function generateStaticParams() {
  const posts = getAllPosts();
  return posts.map((post) => ({
    vertical: post.vertical,
    slug: post.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ vertical: string; slug: string }>;
}): Promise<Metadata> {
  const { vertical, slug } = await params;
  const post = await getPost(vertical, slug);
  if (!post) return { title: "Article Not Found" };

  return {
    title: post.title,
    description: post.summary,
    openGraph: {
      type: "article",
      title: post.title,
      description: post.summary,
      ...(post.date ? { publishedTime: post.date } : {}),
      authors: [post.author],
      ...(post.coverImage ? { images: [post.coverImage] } : {}),
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ vertical: string; slug: string }>;
}) {
  const { vertical: verticalSlug, slug } = await params;
  const post = await getPost(verticalSlug, slug);

  if (!post) {
    notFound();
  }

  const vertical = getVerticalBySlug(verticalSlug);
  const label = verticalSlug === "club" ? "Coding Club Announcement" : vertical ? vertical.name : verticalSlug;
  const posts = getAllPosts();
  const { previous, next } = postNeighbors(posts, post);
  const link = (p: { vertical: string; slug: string; title: string }) => ({ title: p.title, href: `/blog/${p.vertical}/${p.slug}` });

  return (
    <Article
      post={{ ...post, readMinutes: readingMinutes(post.contentHtml) }}
      kicker={label}
      previous={previous && link(previous)}
      next={next && link(next)}
      related={relatedPosts(posts, post).map(link)}
      before={
        <nav className="flex items-center gap-2 font-mono text-xs" aria-label="Breadcrumb">
          <Link href="/">home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/blog">blog</Link>
          <span aria-hidden="true">/</span>
          {verticalSlug === "club" ? <span>Club Announcements</span> : <Link href={`/verticals/${verticalSlug}`}>{label}</Link>}
        </nav>
      }
    >
      {(() => {
        const config = loadCommentsConfig(resolveContentDir());
        return <Comments config={commentsOn(config, verticalSlug) ? config : null} term={commentTerm("post", verticalSlug, post.slug)} />;
      })()}
    </Article>
  );
}
