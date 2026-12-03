// Owner request 2026-12-03: visits are counted with Vercel Web Analytics (cookieless). Cloudflare can't count them:
// the DNS records are "DNS only", so visitors never pass through Cloudflare. Every deployed app must send page views,
// or its Vercel Analytics tab stays empty like Cloudflare's did.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const projects = JSON.parse(fs.readFileSync(path.join(root, ".github/vercel-projects.json"), "utf8"));

test("every_deployed_site_counts_visits_with_vercel_analytics", () => {
  const apps = Object.keys(projects).filter((k) => !k.startsWith("$"));
  assert.ok(apps.length >= 10);
  for (const app of apps) {
    const layout = fs.readFileSync(path.join(root, `apps/${app}/src/app/layout.tsx`), "utf8");
    assert.match(layout, /import \{ Analytics \} from "@vercel\/analytics\/next";/, `${app}: imports Analytics`);
    assert.match(layout, /<Analytics\s*\/><\/body>|<Analytics\s*\/>\s*<\/body>/, `${app}: renders <Analytics/> in the body`);
    const pkg = JSON.parse(fs.readFileSync(path.join(root, `apps/${app}/package.json`), "utf8"));
    assert.ok(pkg.dependencies?.["@vercel/analytics"], `${app}: depends on @vercel/analytics`);
  }
});
