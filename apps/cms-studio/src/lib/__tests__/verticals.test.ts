import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ALL_VERTICALS, CLUB_VERTICAL, MAIN_PORTAL_URL, getVertical, publicPostUrl, verticalLabel } from "@/lib/verticals";
import { livePostUrl } from "@/lib/repurposer";

const portals: { vertical: string; domain: string }[] = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../../../content/club/portals.json"), "utf-8")
);

describe("verticals", () => {
  it("matches every domain in content/club/portals.json", () => {
    for (const p of portals.filter((p) => p.vertical !== "all")) {
      expect(getVertical(p.vertical)?.domain, p.vertical).toBe(p.domain);
    }
    expect(CLUB_VERTICAL.domain).toBe(portals.find((p) => p.vertical === "all")!.domain);
  });
  it("has no emoji in names", () => {
    for (const v of [...ALL_VERTICALS, CLUB_VERTICAL]) expect(v.name).toMatch(/^[\w &/().,-]+$/);
  });
  it("labels unknown slugs with the slug", () => expect(verticalLabel("nope")).toBe("nope"));
  // Owner rule 2026-12-01: a vertical's post lives on that vertical's portal, a club post on the main site.
  it("public_post_links_point_at_the_vertical_portal_and_club_posts_at_the_main_site", () => {
    for (const p of portals.filter((p) => p.vertical !== "all")) expect(publicPostUrl(p.vertical, "a-b")).toBe(`https://${p.domain}/posts/a-b`);
    expect(publicPostUrl("club", "a-b")).toBe(`${MAIN_PORTAL_URL}/blog/club/a-b`);
    expect(publicPostUrl("club", "a-b")).toMatch(/\/blog\/club\/a-b$/);
    for (const v of ALL_VERTICALS) expect(publicPostUrl(v.slug, "x")).not.toContain("/blog/");
    expect(livePostUrl("full-stack", "a-b")).toBe(publicPostUrl("full-stack", "a-b"));
    expect(livePostUrl("club", "a-b")).toBe(publicPostUrl("club", "a-b"));
  });
  it("repurposer_has_no_hand_typed_portal_domains", () => {
    const source = fs.readFileSync(path.resolve(__dirname, "../repurposer.ts"), "utf-8");
    expect(source).not.toMatch(/\.codingclub\.tech/);
  });
});

// CMS and public readers must share the canonical post-link builder.
it("CMS preview links delegate to the shared postUrl helper",()=>{
 const source=fs.readFileSync(path.resolve(__dirname,"../verticals.ts"),"utf8");
 expect(source).toContain('import {postUrl} from "@coding-club/scrapbook-ui/portals"');
 expect(source).toContain('postUrl(vertical, slug)');
 expect(publicPostUrl('unknown-vertical','x')).toBe(`${MAIN_PORTAL_URL}/blog`);
});
