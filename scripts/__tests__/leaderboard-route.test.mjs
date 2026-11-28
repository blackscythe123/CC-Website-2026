// Regression (EGM scan 2026-11-28): the live leaderboard route failed silently (bad file, GitHub errors), so a
// broken leaderboard just kept showing the old copy with no trace. Every portal's copy must log and stay identical.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const routes = fs.readdirSync(path.join(root, "apps"))
  .map((a) => path.join(root, "apps", a, "src/app/api/leaderboard/route.ts"))
  .filter((p) => fs.existsSync(p));

test("every vertical portal has the same leaderboard route, and it logs every fallback", () => {
  assert.ok(routes.length >= 9, `expected 8 portals + template, found ${routes.length}`);
  const first = fs.readFileSync(routes[0], "utf8");
  for (const r of routes) assert.equal(fs.readFileSync(r, "utf8"), first, `${r} differs`);
  assert.equal((first.match(/console\.warn\(/g) || []).length, 3, "invalid file, GitHub error and network error must each be logged");
  assert.match(first, /export const revalidate = 300/);
});
