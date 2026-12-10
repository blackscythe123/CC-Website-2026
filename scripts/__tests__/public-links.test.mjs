// Owner rule 2026-12-01: a club post lives on the main site at /blog/club/<slug>; a vertical's post lives on THAT
// vertical's portal at https://<portal domain>/posts/<slug>; vertical-owned pages live on the portal.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildRedirects } from "../../apps/main-portal/redirects.mjs";
import { sitemapEntries } from "../../apps/main-portal/src/lib/sitemap-entries.ts";

const root = path.resolve(import.meta.dirname, "..", "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const portals = JSON.parse(read("content/club/portals.json")).filter((p) => !p.isDefault);

function sources(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".next", ".turbo", "dist", "out"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sources(p, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(e.name) && !/\.(test|spec)\./.test(e.name) && !/\.d\.mts$/.test(e.name)) out.push(p);
  }
  return out;
}

// Known leftovers owned by another change; the test fails as soon as one is fixed so the entry gets removed.
const PENDING = new Set([]);

test("no_source_builds_a_vertical_blog_link_by_hand", () => {
  const files = [...sources(path.join(root, "apps")), ...sources(path.join(root, "packages"))];
  assert.ok(files.length > 50);
  const bad = [];
  const pendingHit = new Set();
  for (const f of files) {
    const rel = path.relative(root, f).replaceAll("\\", "/");
    // The one helper that builds the address, and the redirect table that maps old addresses to portals.
    if (rel === "packages/scrapbook-ui/src/portals.ts" || rel === "apps/main-portal/redirects.mjs") continue;
    read(rel).split("\n").forEach((line, i) => {
      if (/\/blog\/\$\{[^}]*vertical[^}]*\}/i.test(line) || /\/blog\/\$\{[^}]*\}\/\$\{[^}]*slug/i.test(line)) {
        if (PENDING.has(rel)) pendingHit.add(rel);
        else bad.push(`${rel}:${i + 1}`);
      }
    });
  }
  assert.deepEqual(bad, [], "build post links with postUrl(vertical, slug) from @coding-club/scrapbook-ui/portals");
  assert.deepEqual([...PENDING].filter((f) => !pendingHit.has(f)), [], "fixed already: remove it from PENDING");
});

test("vertical_posts_on_the_main_site_redirect_to_their_portal", () => {
  const r = buildRedirects();
  assert.equal(portals.length, 8);
  for (const p of portals) {
    const post = r.find((x) => x.source === `/blog/${p.vertical}/:slug`);
    assert.deepEqual(post && [post.destination, post.permanent], [`https://${p.domain}/posts/:slug`, true], p.vertical);
    const root_ = r.find((x) => x.source === `/blog/${p.vertical}`);
    assert.deepEqual(root_ && [root_.destination, root_.permanent], [`https://${p.domain}`, true], p.vertical);
  }
  assert.equal(r.some((x) => x.source === "/blog/club/:slug"), false, "club posts stay on the main site");
  assert.equal(r.some((x) => x.source === "/blog/:vertical"), false, "no blanket rule that could swallow /blog/club");
  const page = read("apps/main-portal/src/app/blog/[vertical]/[slug]/page.tsx");
  assert.match(page, /permanentRedirect\(target\)/);
  assert.match(page, /\.filter\(\(post\) => post\.vertical === "club"\)/, "only club posts are generated on the main site");
  assert.match(page, /alternates: \{ canonical:/);
});

test("old_vertical_hub_pages_on_the_main_site_redirect_to_the_portal_home", () => {
  const r = buildRedirects();
  for (const p of portals) {
    const hub = r.find((x) => x.source === `/verticals/${p.vertical}`);
    assert.deepEqual(hub && [hub.destination, hub.permanent], [`https://${p.domain}`, true], p.vertical);
  }
  assert.match(read("apps/main-portal/src/app/verticals/[slug]/page.tsx"), /permanentRedirect\(origin\)/);
  assert.match(read("apps/main-portal/src/app/verticals/page.tsx"), /redirect\('\/#section-verticals'\)/);
});

test("the_plural_blogs_address_redirects_to_blog_with_its_path", () => {
  const r = buildRedirects();
  assert.deepEqual(r.find((x) => x.source === "/blogs/:path*"), { source: "/blogs/:path*", destination: "/blog/:path*", permanent: true });
  assert.deepEqual(r.find((x) => x.source === "/blogs"), { source: "/blogs", destination: "/blog", permanent: true });
  assert.match(read("apps/main-portal/next.config.ts"), /buildRedirects\(/);
});

test("the_main_sitemap_lists_club_posts_only", () => {
  const posts = [
    { vertical: "club", slug: "welcome", date: "2026-01-01" },
    { vertical: "cybersecurity", slug: "getting-started-with-ctfs", date: "2026-02-01" },
    { vertical: "ai-ml", slug: "x", date: "" },
  ];
  const urls = sitemapEntries("https://main.example", posts, []).map((e) => e.url);
  assert.ok(urls.includes("https://main.example/blog/club/welcome"));
  assert.ok(!urls.some((u) => /cybersecurity|ai-ml|\/verticals/.test(u)), urls.join());
  assert.match(read("apps/main-portal/src/app/sitemap.ts"), /sitemapEntries\(/);
  assert.doesNotMatch(read("apps/main-portal/src/app/sitemap.ts"), /getAllVerticalSlugs/);
});

test("portal_post_tag_chips_stay_on_the_portal", () => {
  for (const p of portals) {
    const src = read(`apps/${p.appDir.split("/").pop()}/src/app/posts/[slug]/page.tsx`);
    assert.match(src, /tagHref=\{portalTagHref\}/, p.id);
    assert.doesNotMatch(src, /mainPortalUrl/, p.id);
  }
  assert.match(read("apps/vertical-portal-template/src/app/posts/[slug]/page.tsx"), /tagHref=\{portalTagHref\}/);
});

test("main_site_post_links_all_use_the_shared_helper", () => {
  for (const f of ["apps/main-portal/src/app/page.tsx", "apps/main-portal/src/components/BlogFeed.tsx", "apps/main-portal/src/app/blog/[vertical]/[slug]/page.tsx"]) {
    assert.match(read(f), /postUrl\(/, f);
  }
});

test('About links resolve to the homepage letter and the sitemap never advertises a missing About page',()=>{
 const redirect=buildRedirects().find(r=>r.source==='/about');
 assert.deepEqual(redirect,{source:'/about',destination:'/#section-about',permanent:true});
 const urls=sitemapEntries('https://main.example',[],['about','events','roadmap','people','resources']).map(e=>e.url);
 assert.ok(urls.includes('https://main.example/'));
 assert.ok(!urls.includes('https://main.example/about'));
 assert.ok(!urls.includes('https://main.example/roadmap'));
 assert.ok(urls.includes('https://main.example/events'));
 assert.ok(urls.includes('https://main.example/resources'));
});
