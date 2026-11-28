// Regressions from the 2026-11-28 bug scan: portal post libs, TrackView ids and the vertical-portal template.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
// Line endings are normalised: Git on Windows may check files out with CRLF, which is not a real difference.
const read = (f) => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const portals = fs.readdirSync(path.join(root, "apps")).filter((d) => /-portal$|^vertical-portal-template$/.test(d) && d !== "main-portal");

test("every portal (and the template) has the identical, hardened posts lib", () => {
  assert.ok(portals.includes("vertical-portal-template") && portals.length >= 9);
  const ref = read("apps/ai-ml-portal/src/lib/posts.ts");
  for (const p of portals) assert.equal(read(`apps/${p}/src/lib/posts.ts`), ref, p);
  assert.match(ref, /try \{\s+parsed = safeMatter\(raw\);\s+\} catch/);   // malformed post is skipped, not fatal
  assert.match(ref, /data\.tags\.map\(String\)/);                          // numeric/bool tags can't crash .toLowerCase()
  assert.match(ref, /a\.slug\.localeCompare\(b\.slug\)/);                  // stable order for equal dates
  assert.match(ref, /SAFE_SLUG\.test\(file\.replace/);                     // only listable == openable slugs
});

test("a topic heading id can never equal a sub-topic id", () => {
  const tv = read("packages/content-render/src/react/TrackView.tsx");
  assert.doesNotMatch(tv, /`t-\$\{topic\.id\}-h`/);
  assert.match(tv, /aria-labelledby=\{`th-\$\{topic\.id\}`\}/);
  assert.match(tv, /<h2 id=\{`th-\$\{topic\.id\}`\}>/);
});

test("the template matches the real portals' structure and names a registered portal", () => {
  const t = (f) => read(`apps/vertical-portal-template/${f}`);
  for (const f of ["src/app/layout.tsx", "src/app/page.tsx", "src/app/globals.css", "next.config.ts"])
    assert.equal(t(f), read(`apps/ai-ml-portal/${f}`), f);
  assert.match(t("src/app/layout.tsx"), /VerticalNavbar/);
  assert.match(t("src/app/layout.tsx"), /scrapbook-ui\/scrapbook\.css/);
  assert.match(t("src/app/page.tsx"), /VerticalPortalHome/);
  assert.match(t("src/app/layout.tsx"), /getSections\(\)/);
  assert.doesNotMatch(t("src/app/layout.tsx"), /href="\/tracks"/);   // only linked when tracks exist
  assert.ok(JSON.parse(t("package.json")).dependencies["@coding-club/scrapbook-ui"]);
  const cfg = JSON.parse(t("portal.config.json"));
  const registered = JSON.parse(read("content/club/portals.json")).map((p) => p.id);
  assert.ok(registered.includes(cfg.portalId), `${cfg.portalId} is not in portals.json`);
  assert.ok(fs.existsSync(path.join(root, "content/verticals", cfg.verticalSlug)));
  assert.ok(fs.existsSync(path.join(root, "apps/vertical-portal-template/README.md")));
});
