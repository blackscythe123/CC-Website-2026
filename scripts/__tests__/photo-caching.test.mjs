// Owner decision 2026-12-01: People and uploaded photos are kept by browsers for a day instead of being
// re-checked on every visit (they were served with max-age=0). Photos are never recompressed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const config = fs.readFileSync(path.resolve(import.meta.dirname, "../../apps/main-portal/next.config.ts"), "utf8");

test("people_and_uploaded_photos_are_cached_by_browsers_for_a_day", () => {
  assert.match(config, /async headers\(\)/, "main-portal next.config.ts must define headers()");
  const value = /const photoCache = \[\{ key: "Cache-Control", value: "([^"]+)" \}\];/.exec(config)?.[1];
  assert.ok(value, "photoCache must set Cache-Control");
  assert.match(value, /^public, max-age=86400\b/);
  assert.doesNotMatch(value, /immutable/, "photos can be replaced under the same name, so never immutable");
  for (const source of ["/images/team-2026/:file*", "/uploads/:path*"]) {
    assert.ok(config.includes(`{ source: "${source}", headers: photoCache }`), `no cache rule for ${source}`);
  }
});
