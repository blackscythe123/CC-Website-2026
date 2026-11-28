import type { NextConfig } from "next";
import site from "../../content/club/site.json";

const nextConfig: NextConfig = {
  transpilePackages: ["@coding-club/scrapbook-ui", "@coding-club/content-schema", "@coding-club/content-render"],
  // CMS Studio commits images to apps/main-portal/public/uploads and writes
  // root-relative /uploads/... links, which this portal does not host itself.
  async rewrites() {
    return [
      {
        source: "/uploads/:path*",
        destination:
          `https://raw.githubusercontent.com/${site.repo.owner}/${site.repo.name}/${site.repo.branch}/apps/main-portal/public/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
