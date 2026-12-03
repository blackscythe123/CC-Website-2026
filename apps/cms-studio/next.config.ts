import type { NextConfig } from "next";
import site from "../../content/club/site.json";
import portals from "../../content/club/portals.json";

const nextConfig: NextConfig = {
  transpilePackages: ["@coding-club/content-render", "@coding-club/scrapbook-ui"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    // The section preview draws the sites' own components, which use the main site's default artwork.
    const sitePublic = `https://${portals.find((p) => p.isDefault)?.domain}`;
    return [
      ...["event-posters", "posters", "textures", "images"].map((dir) => ({ source: `/${dir}/:path*`, destination: `${sitePublic}/${dir}/:path*` })),
      {
        source: "/uploads/:path*",
        destination:
          `https://raw.githubusercontent.com/${site.repo.owner}/${site.repo.name}/${site.repo.branch}/apps/main-portal/public/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
