import { notFound } from "next/navigation";
import type { Metadata } from "next";
import ClubSection from "@coding-club/scrapbook-ui/ClubSection";
import { postsToBlogs } from "@coding-club/scrapbook-ui";
import { postUrl } from "@coding-club/scrapbook-ui/portals";
import { SECTION_TYPES } from "@coding-club/content-schema/sections";
import { getAllPosts } from "@/lib/posts";
import { extraClubSections } from "@/lib/home-pages";
import { getClubData, getClubSectionTypes } from "@/lib/sections";

// A club section the Club switched on in content/club/sections.json that has no page of its own (Hall of Fame,
// Resources, Leaderboard, Hackathon Calendar, Senior Tapes, Find Your People, Q&A). Anything else is a 404.
const extra = () => extraClubSections({ clubSections: getClubSectionTypes() });

export function generateStaticParams() {
  return extra().map((section) => ({ section }));
}

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const { section } = await params;
  const title = getClubData().sections.find((s) => s.type === section)?.title ?? (SECTION_TYPES as Record<string, { label: string }>)[section]?.label;
  return title && extra().includes(section) ? { title } : { title: "Not found" };
}

export default async function ClubSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!extra().includes(section)) notFound();
  const clubBlogs = postsToBlogs(getAllPosts().filter((p) => p.vertical === "club"), (p) => postUrl(p.vertical, p.slug));
  return (
    <div className="ssn-scroll-site vertical-portal" data-vertical="club">
      <ClubSection type={section} data={getClubData()} blogs={clubBlogs} liveLeaderboardUrl="/api/leaderboard" />
    </div>
  );
}
