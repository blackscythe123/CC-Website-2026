import ArticleBackLink from "@coding-club/scrapbook-ui/ArticleBackLink";
import Link from "next/link";
import { notFound } from "next/navigation";
import Article from "@coding-club/scrapbook-ui/Article";
import { postNeighbors, relatedPosts } from "@coding-club/scrapbook-ui/article";
import { portalTagHref } from "@coding-club/scrapbook-ui/portals";
import { postMetadata } from "@coding-club/scrapbook-ui/portal-seo";
import { getPortalPosts, getPortalPost } from "@/lib/posts";
import { getCommentsConfig, getPlacementCrumb } from "@/lib/tracks";
import Comments from "@coding-club/content-render/comments";
import { commentTerm } from "@coding-club/content-render";
import portalConfig from "../../../../portal.config.json";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";

export async function generateStaticParams() {
  const posts = getPortalPosts();
  return posts.map((p) => ({
    slug: p.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPortalPost(slug);
  if (!post) return { title: "Post Not Found" };
  return postMetadata(portalConfig.portalId, post);
}

export default async function PostDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPortalPost(slug);

  if (!post) {
    notFound();
  }

  const posts = getPortalPosts();
  const { previous, next } = postNeighbors(posts, post);
  const href = (p: { slug: string; title: string }) => ({ title: p.title, href: `/posts/${p.slug}` });
  const crumb = getPlacementCrumb(post.placement);

  return (
    <Article
      post={post}
      kicker={portalConfig.name}
      tagHref={portalTagHref}
      previous={previous && href(previous)}
      next={next && href(next)}
      related={relatedPosts(posts, post).map(href)}
      before={
        <>
          <ArticleBackLink
            className="font-mono text-xs uppercase tracking-wider inline-flex items-center gap-1.5 text-neutral-600 hover:text-black hover:underline transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to blogs</span>
          </ArticleBackLink>
          {crumb && (
            <p className="font-mono text-xs text-neutral-700 border border-black px-3 py-2 mt-4">
              Part of{" "}
              <Link href={crumb.href} className="font-bold text-black underline underline-offset-4">
                {crumb.label}
              </Link>
            </p>
          )}
        </>
      }
    >
      <Comments config={getCommentsConfig()} term={commentTerm("post", portalConfig.verticalSlug, post.slug)} />
    </Article>
  );
}
