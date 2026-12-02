import type { NextConfig } from "next";
import site from "../../content/club/site.json";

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
