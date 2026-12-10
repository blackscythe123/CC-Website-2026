// Main-site redirects, built from the portal registry (content/club/portals.json) so a domain change needs no code edit.
// Rule (owner, 2026-12-01): a club post lives on the main site; a vertical's posts and pages live on its portal.
import fs from "node:fs";
import path from "node:path";

const portals = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../../content/club/portals.json"), "utf8"));

// No redirect ever points at the CMS: the public sites never mention or link to it (owner rule, 2026-12-03).
export function buildRedirects() {
  const verticals = portals.filter((p) => !p.isDefault && p.vertical && p.vertical !== "all");
  return [
    // About is the animated homepage letter, not a separate page.
    { source: "/about", destination: "/#section-about", permanent: true },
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
