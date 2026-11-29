import type { MetadataRoute } from "next";
import { getAllPosts } from "@/lib/posts";
import { getAllVerticalSlugs } from "@/lib/verticals";
import { siteUrl } from "@/lib/site";

const SECTIONS = ["blog", "events", "people", "projects", "join", "verticals"];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [
    { url: `${base}/` },
    ...SECTIONS.map((s) => ({ url: `${base}/${s}` })),
    ...getAllVerticalSlugs().map((slug) => ({ url: `${base}/verticals/${slug}` })),
    ...getAllPosts().map((p) => ({
      url: `${base}/blog/${p.vertical}/${p.slug}`,
      ...(p.date ? { lastModified: p.date } : {}),
    })),
  ];
}
