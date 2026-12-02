// Guards for the 2026-11-29 public-site friction pass: no internal jargon, icons, portal SEO, one article layout, redirects.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const portals = fs.readdirSync(path.join(root, "apps")).filter((d) => /-portal$|^vertical-portal-template$/.test(d) && d !== "main-portal");
const publicApps = ["main-portal", ...portals];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".next", "public"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|css)$/.test(e.name)) out.push(p);
  }
  return out;
}

test("public app sources never show internal CMS jargon to readers", () => {
  const banned = /Edit in CMS|Editorial Pipeline|Editorial Workflow/i;
  const files = [...publicApps.flatMap((a) => walk(path.join(root, "apps", a, "src"))), ...walk(path.join(root, "packages/scrapbook-ui/src"))];
  assert.ok(files.length > 50);
  for (const f of files) assert.doesNotMatch(fs.readFileSync(f, "utf8"), banned, path.relative(root, f));
});

test("every public app has an app icon and an apple icon (no browser tab without a favicon)", () => {
  assert.equal(publicApps.length, 10);
  for (const a of publicApps) {
    const dir = path.join(root, "apps", a, "src/app");
    assert.ok(fs.existsSync(path.join(dir, "icon.png")) || fs.existsSync(path.join(dir, "icon.svg")), `${a} icon`);
    assert.ok(fs.existsSync(path.join(dir, "apple-icon.png")) || fs.existsSync(path.join(dir, "apple-icon.svg")), `${a} apple-icon`);
  }
});

test("every portal has sitemap, robots, metadataBase from the registry and a skip-to-content link", () => {
  const ref = (f) => read(`apps/ai-ml-portal/src/app/${f}`);
  for (const p of portals) {
    // the starter template has its own noindex robots and empty sitemap (guarded in scrapbook-ui tests/review-fixes.test.ts)
    const files = p === "vertical-portal-template" ? ["layout.tsx", "posts/[slug]/page.tsx"] : ["layout.tsx", "sitemap.ts", "robots.ts", "posts/[slug]/page.tsx"];
    for (const f of files) {
      const actual=read(`apps/${p}/src/app/${f}`);
      // CP deliberately embeds its published track index after the roadmap; all SEO and landmarks stay shared.
      if(p==='cp-portal'&&f==='layout.tsx'){
        assert.match(actual,/<VerticalNavbar inlineTracks name=/);
        assert.equal(actual.replace('<VerticalNavbar inlineTracks name=','<VerticalNavbar name='),ref(f),`${p}/${f}`);
      }else assert.equal(actual,ref(f),`${p}/${f}`);
    }
  }
  assert.match(ref("sitemap.ts"), /export default function sitemap/);
  assert.match(ref("sitemap.ts"), /getTracks\(\)/);
  assert.match(ref("robots.ts"), /export default function robots/);
  assert.match(ref("layout.tsx"), /portalMetadata\(/);
  assert.match(ref("layout.tsx"), /className="skip-link" href="#main-content"/);
  assert.match(ref("layout.tsx"), /<main id="main-content"/);
  assert.match(read("packages/scrapbook-ui/src/portal-seo.ts"), /metadataBase:new URL\(portalOrigin\(portalId\)\)/);
  assert.match(read("packages/scrapbook-ui/src/portal-seo.ts"), /template:`%s \| \$\{name\}`/);
  const registered = JSON.parse(read("content/club/portals.json")).map((p) => p.id);
  for (const p of portals) assert.ok(registered.includes(JSON.parse(read(`apps/${p}/portal.config.json`)).portalId), p);
});

test("portal titles do not repeat the portal name the template adds", () => {
  for (const f of ["posts/[slug]/page.tsx", "tracks/page.tsx", "tracks/[slug]/page.tsx"]) assert.doesNotMatch(read(`apps/ai-ml-portal/src/app/${f}`), /\| \$\{portalConfig\.name\}/, f);
});

test("main-site and portal posts render through the one shared Article component", () => {
  assert.match(read("apps/main-portal/src/app/blog/[vertical]/[slug]/page.tsx"), /from "@coding-club\/scrapbook-ui\/Article"/);
  assert.match(read("apps/ai-ml-portal/src/app/posts/[slug]/page.tsx"), /from "@coding-club\/scrapbook-ui\/Article"/);
  for (const f of ["apps/main-portal/src/app/blog/[vertical]/[slug]/page.tsx", "apps/ai-ml-portal/src/app/posts/[slug]/page.tsx"]) assert.doesNotMatch(read(f), /dangerouslySetInnerHTML|<article/, f);
  for (const a of publicApps) assert.match(read(`apps/${a}/src/app/layout.tsx`), /scrapbook-ui\/article\.css/, a);
  const article = read("packages/scrapbook-ui/src/components/Article.tsx");
  for (const feature of ["CopyLinkButton", "previous", "related", "tagHref", "readMinutes", 'loading="lazy"']) assert.ok(article.includes(feature), feature);
  assert.match(read("packages/scrapbook-ui/src/components/ArticleClient.tsx"), /ccp-copy-code/);
});

function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("article text colours meet WCAG AA (4.5:1) on their backgrounds", () => {
  const css = read("packages/scrapbook-ui/styles/article.css");
  const v = (name) => new RegExp(`--ccp-${name}:(#[0-9a-fA-F]{6})`).exec(css)[1];
  const paper = v("paper");
  for (const fg of ["ink", "muted", "link"]) assert.ok(ratio(v(fg), paper) >= 4.5, `${fg} on paper = ${ratio(v(fg), paper).toFixed(2)}`);
  assert.ok(ratio(v("link"), v("chip-bg")) >= 4.5, "link on chip");
  assert.ok(ratio(v("ink"), v("chip-bg")) >= 4.5, "ink on chip");
  assert.ok(ratio(v("code-ink"), v("code-bg")) >= 4.5, "code");
});

test("/blogs permanently redirects to /blog and nothing links to it", () => {
  const cfg = read("apps/main-portal/redirects.mjs");
  assert.match(cfg, /source: "\/blogs",\s+destination: "\/blog",\s+permanent: true/);
  assert.ok(!fs.existsSync(path.join(root, "apps/main-portal/src/app/blogs/page.tsx")));
  assert.doesNotMatch(read("apps/main-portal/src/lib/sitemap-entries.ts"), /"blogs"/);
  assert.match(read("apps/main-portal/src/lib/sitemap-entries.ts"), /"join"/);
  assert.match(read("packages/scrapbook-ui/src/home-pages.ts"), /"\/blog"/);
  assert.match(read("apps/main-portal/src/components/SiteNavbar.tsx"), /id==='blogs'\?'\/blog'/);
});

test("/join is a real page with metadata, not a redirect", () => {
  const j = read("apps/main-portal/src/app/join/page.tsx");
  assert.match(j, /export const metadata/);
  assert.match(j, /<JoinUs\/>/);
  assert.doesNotMatch(j, /redirect\(/);
});

test("/blog filters in the browser and keeps the query in the address", () => {
  const feed = read("apps/main-portal/src/components/BlogFeed.tsx");
  assert.match(feed, /useSearchParams/);
  assert.match(feed, /history\.replaceState/);
  assert.match(feed, /filterPosts/);
  assert.match(read("apps/main-portal/src/app/blog/page.tsx"), /<BlogFeed/);
});

test("the main sitemap lists /join and /join has its own canonical URL", () => {
  assert.match(read("apps/main-portal/src/lib/sitemap-entries.ts"), /"join"/);
  assert.match(read("apps/main-portal/src/app/join/page.tsx"), /canonical: '\/join'/);
});
