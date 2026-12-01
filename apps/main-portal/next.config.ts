import type { NextConfig } from "next";
import path from "path";
import site from "../../content/club/site.json";
import { buildRedirects } from "./redirects.mjs";

const nextConfig: NextConfig = {
  transpilePackages: ["@coding-club/scrapbook-ui", "@coding-club/content-render", "@coding-club/content-schema"],
  turbopack: {
    rules: {
      "*.css": {
        // Preserve native CSS Module exports (JoinUs imports its scoped class map).
        condition: { not: { path: /\.module\.css$/ } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Tells Vercel and Next.js to trace content files from the root of the monorepo
  outputFileTracingRoot: path.join(__dirname, "../../"),
  // People and uploaded photos: browsers keep them for a day, then refresh in the background for a week.
  // Not "immutable": a photo can be replaced under the same name. The files themselves are never recompressed.
  async headers() {
    const photoCache = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
    return [
      { source: "/images/team-2026/:file*", headers: photoCache },
      { source: "/uploads/:path*", headers: photoCache },
    ];
  },
  async redirects() {
    return buildRedirects(site.cmsUrl);
  },
};

export default nextConfig;
