// Owner decision 2026-12-02: the sites move to the Vercel team ssncc1 and live on ssncc.in (DNS on Cloudflare):
// ssncc.in (main), the CMS (cms subdomain), and ai, arvr, cp, cybersecurity, hacks, design, web and oss.ssncc.in.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DEPLOYABLE_APPS } from "../lib/affected-apps.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const json = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const text = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("every_deployable_app_has_its_vercel_project", () => {
  const map = json(".github/vercel-projects.json");
  for (const app of DEPLOYABLE_APPS) assert.match(map[app] ?? "", /^ssncc-[a-z0-9-]+$/, `${app} has no ssncc-* project`);
  const names = DEPLOYABLE_APPS.map((a) => map[a]);
  assert.equal(new Set(names).size, names.length, "two apps deploy to the same project");
  assert.match(text(".github/workflows/content-ci.yml"), /\.github\/vercel-projects\.json/, "the deploy job reads the map");
  assert.doesNotMatch(text(".github/workflows/content-ci.yml"), /--project "cc-/, "no deploy to the old cc-* projects");
});

test("every_public_address_is_on_ssncc_in_and_agrees_everywhere", () => {
  const portals = json("content/club/portals.json");
  const origins = json("giscus.json").origins;
  for (const p of portals) {
    assert.match(p.domain, /^([a-z0-9-]+\.)?ssncc\.in$/, `${p.id}: ${p.domain}`);
    assert.ok(origins.includes(`https://${p.domain}`), `${p.domain} may not embed comments (giscus.json)`);
    if (p.appDir && fs.existsSync(path.join(ROOT, p.appDir, "portal.config.json")) && p.id !== "main-portal") {
      assert.equal(json(`${p.appDir}/portal.config.json`).portal?.domain ?? json(`${p.appDir}/portal.config.json`).domain, p.domain, `${p.appDir}/portal.config.json`);
    }
  }
  // Owner 2026-12-03: the old cc-*.vercel.app sites are retired, so nothing may still allow or link to them.
  for (const o of origins) assert.match(o, /^https:\/\/([a-z0-9-]+\.)?ssncc\.in$/, `giscus.json still allows ${o}`);
  assert.match(json("content/club/site.json").cmsUrl, /^https:\/\/[a-z0-9-]+\.ssncc\.in$/, "the CMS lives on ssncc.in");
});
