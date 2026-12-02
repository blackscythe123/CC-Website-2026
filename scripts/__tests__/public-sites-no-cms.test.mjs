// Owner rule (2026-12-03): the public sites (main site and every vertical portal) never mention the CMS or
// link to it. The main site's /admin used to redirect to the CMS; it is gone and must not come back.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildRedirects } from "../../apps/main-portal/redirects.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const site = JSON.parse(fs.readFileSync(path.join(ROOT, "content/club/site.json"), "utf8"));
const cmsHost = new URL(site.cmsUrl).host;

const publicApps = fs.readdirSync(path.join(ROOT, "apps")).filter((a) => a !== "cms-studio" && fs.existsSync(path.join(ROOT, "apps", a, "package.json")));
const roots = [...publicApps.flatMap((a) => [`apps/${a}/src`, `apps/${a}/next.config.ts`, `apps/${a}/redirects.mjs`]), "packages/scrapbook-ui/src", "packages/content-render/src"];

function files(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return [];
  if (fs.statSync(abs).isFile()) return [rel];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules" || e.name === "__tests__" || e.name.startsWith(".")) return [];
    const child = `${rel}/${e.name}`;
    return e.isDirectory() ? files(child) : /\.(tsx?|mjs|js|css)$/.test(e.name) && !/\.test\./.test(e.name) ? [child] : [];
  });
}

/** Code without comments: what can reach a reader. */
const withoutComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

test("no_public_site_mentions_or_links_to_the_cms", () => {
  assert.ok(publicApps.includes("main-portal") && publicApps.length >= 10, "expected the main site and the portals");
  const bad = [];
  for (const file of roots.flatMap(files)) {
    const code = withoutComments(fs.readFileSync(path.join(ROOT, file), "utf8"));
    code.split("\n").forEach((line, i) => {
      if (/\bcms\b|cmsUrl/i.test(line) || line.includes(cmsHost)) bad.push(`${file}:${i + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(bad, [], "public sites must not mention or link to the CMS");
});

test("the_main_site_has_no_redirect_to_the_cms", () => {
  const redirects = buildRedirects();
  assert.equal(redirects.some((r) => r.source.startsWith("/admin")), false, "/admin must not lead to the CMS");
  assert.equal(redirects.some((r) => r.destination.includes(cmsHost)), false);
});

// Owner decision (2026-12-03): "Who can edit what" opens on the grid of people.
test("section_access_opens_on_the_grid_of_people", () => {
  const src = fs.readFileSync(path.join(ROOT, "apps/cms-studio/src/components/sections/ManagePanels.tsx"), "utf8");
  assert.match(src, /useState<"list" \| "grid">\("grid"\)/);
});
