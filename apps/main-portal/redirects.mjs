// Main-site redirects, built from the portal registry (content/club/portals.json) so a domain change needs no code edit.
// Rule (owner, 2026-12-01): a club post lives on the main site; a vertical's posts and pages live on its portal.
import fs from "node:fs";
import path from "node:path";

const portals = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../../content/club/portals.json"), "utf8"));

export function buildRedirects(cmsUrl) {
  const verticals = portals.filter((p) => !p.isDefault && p.vertical && p.vertical !== "all");
  return [
    { source: "/admin", destination: `${cmsUrl}/admin`, permanent: false },
    { source: "/admin/:path*", destination: `${cmsUrl}/admin/:path*`, permanent: false },
    // Old plural address, with or without a path.
    { source: "/blogs", destination: "/blog", permanent: true },
    { source: "/blogs/:path*", destination: "/blog/:path*", permanent: true },
    { source: "/blog/club", destination: "/blog", permanent: false },
    ...verticals.flatMap((p) => [
      // /blog/<vertical> and its posts, and the old main-site vertical hub, all live on the portal now.
      { source: `/blog/${p.vertical}`, destination: `https://${p.domain}`, permanent: true },
      { source: `/blog/${p.vertical}/:slug`, destination: `https://${p.domain}/posts/:slug`, permanent: true },
      { source: `/verticals/${p.vertical}`, destination: `https://${p.domain}`, permanent: true },
    ]),
  ];
}
