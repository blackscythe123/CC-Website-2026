import { notFound } from "next/navigation";
import type { Metadata } from "next";
import TrackView from "@coding-club/content-render/track-view";
import Comments from "@coding-club/content-render/comments";
import { commentTerm } from "@coding-club/content-render";
import portalConfig from "../../../../portal.config.json";
import { getCommentsConfig, getPlacedPosts, getTrack, getTracks } from "@/lib/tracks";

export const dynamicParams = false;

export function generateStaticParams() {
  return getTracks().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const loaded = getTrack(slug);
  if (!loaded) return { title: "Track not found" };
  return { title: loaded.track.title, description: loaded.track.summary };
}

export default async function TrackPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loaded = getTrack(slug);
  if (!loaded) notFound();
  const { track } = loaded;
  return (
    <article className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-10">
      <TrackView
        track={track}
        vertical={portalConfig.verticalSlug}
        slug={slug}
        placed={getPlacedPosts(loaded)}
        comments={getCommentsConfig()}
        heading={{ eyebrow: `${portalConfig.name} · Learning track`, backHref: "/tracks", backLabel: "All tracks", command: `open tracks/${slug}` }}
      />
      <Comments config={getCommentsConfig()} term={commentTerm("track", portalConfig.verticalSlug, slug)} label="Discuss this track" />
    </article>
  );
}
