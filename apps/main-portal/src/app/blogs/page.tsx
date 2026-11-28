import { postsToBlogs } from "@coding-club/scrapbook-ui";
import BlogsIsolated from "../../components/BlogsIsolated";
import { getAllPosts } from "../../lib/posts";
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Blogs', description: 'Articles, tutorials and research notes from every SSN Coding Club vertical.' };
export default function Page() {
  return <BlogsIsolated items={postsToBlogs(getAllPosts(), (post) => `/blog/${post.vertical}/${post.slug}`)} />;
}
