import type { MetadataRoute } from "next";
import { getAllPosts } from "@/lib/posts";
import { getClubSectionTypes } from "@/lib/sections";
import { sitemapEntries } from "@/lib/sitemap-entries";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries(siteUrl(), getAllPosts(), getClubSectionTypes());
}
